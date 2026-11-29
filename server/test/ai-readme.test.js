import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../src/app.js';
import { AI_MODEL_CATALOG, DEFAULT_AI_MODEL } from '../src/config/aiModels.js';
import { createGeminiClient } from '../src/config/gemini.js';
import {
  AI_LIMITS, buildSafeRepositoryContext, generateReadmeFromContext,
  sanitizeTechnicalText,
} from '../src/services/aiReadmeService.js';
import { discoverAiModels, toPublicAiModels } from '../src/services/aiModelService.js';
import { aiReadmeOptionsSchema } from '../src/validators/schemas.js';
import { buildReadmePreviewPayload } from '../../client/src/utils/aiReadme.js';

const options = { language: 'es', detail: 'standard', orientation: 'professional', model: DEFAULT_AI_MODEL, fallback: true };
const validResponse = {
  summary: 'El README necesita instrucciones verificables.',
  qualityAssessment: { level: 'basic', explanation: 'Solo contiene el título.' },
  suggestions: [{ section: 'Instalación', priority: 'high', reason: 'Faltan instrucciones.', evidence: 'package.json contiene scripts.' }],
  recommendedSections: [{ title: 'Instalación', reason: 'Existe un manifiesto npm.' }],
  missingInformation: ['No se pudo determinar el procedimiento de despliegue.'],
  readmeDraft: '# Demo\n\nREADME propuesto.\n',
};

function modelPager(models) {
  return { async *[Symbol.asyncIterator]() { for (const model of models) yield model; } };
}

function geminiMock(output = validResponse, models = [{ name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] }]) {
  const calls = [];
  const listCalls = [];
  return {
    calls,
    listCalls,
    client: { models: {
      list: async () => { listCalls.push(true); return modelPager(models); },
      generateContent: async (input) => {
        calls.push(input);
        const value = typeof output === 'function' ? await output(input, calls.length) : output;
        return { text: typeof value === 'string' ? value : JSON.stringify(value) };
      },
    } },
  };
}

function analysis({ readme = true, canWrite = false, paths } = {}) {
  const sample = paths || ['package.json', 'Dockerfile', '.env', 'credentials.json', 'src/App.jsx', 'tests/app.test.js'];
  return {
    access: { mode: canWrite ? 'write' : 'read-only', canWrite }, mode: canWrite ? 'write' : 'read-only',
    languages: { JavaScript: 1000 },
    files: { sample, dependencyFiles: ['package.json'], workflows: [] },
    readme: readme
      ? { exists: true, path: 'README.md', content: '# Demo\n', missingSections: ['instalación'] }
      : { exists: false, path: 'README.md', content: '', missingSections: [] },
  };
}

function repositoryData() {
  return {
    id: 1, name: 'demo', full_name: 'owner/demo', owner: { login: 'owner' },
    description: 'Proyecto de ejemplo', html_url: 'https://github.com/owner/demo',
    private: false, visibility: 'public', default_branch: 'main', topics: ['demo'],
    license: { spdx_id: 'MIT' }, updated_at: '2026-11-25T00:00:00Z',
    has_issues: true, has_projects: false, has_wiki: false, has_discussions: false,
  };
}

function octokitWithFiles(files, calls = []) {
  return { rest: { repos: { getContent: async ({ path }) => {
    calls.push(path);
    if (!Object.hasOwn(files, path)) throw Object.assign(new Error('Not Found'), { status: 404 });
    return { data: { type: 'file', path, content: Buffer.from(files[path]).toString('base64') } };
  } } } };
}

test('IA no configurada produce AI_NOT_CONFIGURED', () => {
  assert.throws(() => createGeminiClient(''), (error) => error.code === 'AI_NOT_CONFIGURED' && error.status === 503);
});

test('GET /api/ai/status nunca expone la API key', async () => {
  const response = await request(app).get('/api/ai/status').set('X-Repo-Manager', 'local-client').expect(200);
  assert.equal(response.body.provider, 'Gemini');
  assert.equal(typeof response.body.configured, 'boolean');
  assert.equal(response.body.defaultModel, DEFAULT_AI_MODEL);
  assert.equal(Object.hasOwn(response.body, 'apiKey'), false);
});

test('lista modelos permitidos disponibles mediante el paginador del SDK', async () => {
  const mock = geminiMock(validResponse, [
    { name: 'models/gemini-3.8-flash', supportedActions: ['generateContent', 'countTokens'] },
    { name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] },
    { name: 'models/gemini-no-permitido', supportedActions: ['generateContent'] },
  ]);
  const discovery = await discoverAiModels({ client: mock.client, configuredModel: DEFAULT_AI_MODEL });
  const response = toPublicAiModels(discovery);
  assert.deepEqual(response.models.map(({ id }) => id), ['gemini-3.8-flash', DEFAULT_AI_MODEL]);
  assert.equal(response.models.every((model) => model.available && model.supportsGenerateContent), true);
  assert.equal(mock.listCalls.length, 1);
});

test('filtra modelos que no soportan generateContent', async () => {
  const mock = geminiMock(validResponse, [
    { name: 'models/gemini-3.6-flash', supportedActions: ['countTokens'] },
    { name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] },
  ]);
  const response = toPublicAiModels(await discoverAiModels({ client: mock.client }));
  assert.deepEqual(response.models.map(({ id }) => id), [DEFAULT_AI_MODEL]);
});

test('la respuesta pública de modelos nunca expone la API key ni metadata interna', async () => {
  const secret = 'AIzaSECRETO_QUE_NO_DEBE_SALIR';
  const mock = geminiMock(validResponse, [{
    name: `models/${DEFAULT_AI_MODEL}`,
    supportedActions: ['generateContent'],
    apiKey: secret,
    internalHeaders: { authorization: secret },
  }]);
  const serialized = JSON.stringify(toPublicAiModels(await discoverAiModels({ client: mock.client })));
  assert.equal(serialized.includes(secret), false);
  assert.equal(serialized.includes('internalHeaders'), false);
  assert.equal(serialized.includes('apiKey'), false);
});

test('GEMINI_MODEL solo es selección inicial cuando está disponible', async () => {
  const onlyDefault = geminiMock();
  const unavailableConfigured = await discoverAiModels({ client: onlyDefault.client, configuredModel: 'gemini-3.8-flash' });
  assert.equal(unavailableConfigured.defaultModel, DEFAULT_AI_MODEL);
  const configuredAvailable = geminiMock(validResponse, [
    { name: 'models/gemini-3.8-flash', supportedActions: ['generateContent'] },
    { name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] },
  ]);
  assert.equal((await discoverAiModels({ client: configuredAvailable.client, configuredModel: 'gemini-3.8-flash' })).defaultModel, 'gemini-3.8-flash');
});

test('acepta un selector de modelo válido y fallback booleano', () => {
  const parsed = aiReadmeOptionsSchema.parse(options);
  assert.equal(parsed.model, DEFAULT_AI_MODEL);
  assert.equal(parsed.fallback, true);
});

test('rechaza modelos arbitrarios enviados por el frontend', async () => {
  assert.equal(aiReadmeOptionsSchema.safeParse({ ...options, model: 'gemini-flash-lite-latest' }).success, false);
  const response = await request(app)
    .post('/api/repositories/owner/demo/ai/readme')
    .set('X-Repo-Manager', 'local-client')
    .send({ ...options, model: 'modelo-arbitrario' })
    .expect(422);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
});

test('rechaza un modelo permitido pero no disponible para la cuenta', async () => {
  const mock = geminiMock(validResponse, []);
  await assert.rejects(
    () => generateReadmeFromContext({}, options, { client: mock.client }),
    (error) => error.code === 'AI_MODEL_NOT_AVAILABLE'
  );
  assert.equal(mock.calls.length, 0);
});

test('rechaza un modelo disponible que no soporta generateContent', async () => {
  const mock = geminiMock(validResponse, [{ name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['countTokens'] }]);
  await assert.rejects(
    () => generateReadmeFromContext({}, options, { client: mock.client }),
    (error) => error.code === 'AI_MODEL_NOT_SUPPORTED'
  );
  assert.equal(mock.calls.length, 0);
});

test('generación válida usa JSON estructurado y valida con Zod', async () => {
  const mock = geminiMock();
  const result = await generateReadmeFromContext({ repository: { fullName: 'owner/demo' } }, options, { client: mock.client, model: DEFAULT_AI_MODEL });
  assert.equal(result.qualityAssessment.level, 'basic');
  assert.equal(result.readmeDraft, validResponse.readmeDraft);
  assert.equal(mock.calls[0].config.responseMimeType, 'application/json');
  assert.equal(mock.calls[0].config.httpOptions.timeout, AI_LIMITS.timeoutMs);
  assert.equal(mock.calls[0].model, DEFAULT_AI_MODEL);
});

test('rechaza JSON inválido de Gemini', async () => {
  const mock = geminiMock('{no-json');
  await assert.rejects(() => generateReadmeFromContext({}, options, { client: mock.client }), (error) => error.code === 'AI_INVALID_RESPONSE');
});

test('rechaza respuesta que no cumple el schema Zod', async () => {
  const mock = geminiMock({ summary: 'incompleta' });
  await assert.rejects(() => generateReadmeFromContext({}, options, { client: mock.client }), (error) => error.code === 'AI_INVALID_RESPONSE');
});

for (const status of [401, 403]) {
  test(`normaliza error ${status} del proveedor`, async () => {
    const mock = geminiMock(async () => { throw Object.assign(new Error('provider auth'), { status }); });
    await assert.rejects(() => generateReadmeFromContext({}, options, { client: mock.client }), (error) => error.code === 'AI_AUTH_ERROR');
    assert.equal(mock.calls.length, 1);
  });
}

test('normaliza Rate Limit de Gemini', async () => {
  const mock = geminiMock(async () => { throw Object.assign(new Error('quota'), { status: 429 }); });
  await assert.rejects(() => generateReadmeFromContext({}, options, { client: mock.client }), (error) => error.code === 'AI_RATE_LIMIT' && error.status === 429);
});

test('normaliza timeout de Gemini', async () => {
  const mock = geminiMock(async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); });
  await assert.rejects(() => generateReadmeFromContext({}, options, { client: mock.client }), (error) => error.code === 'AI_TIMEOUT');
});

test('reintenta el mismo modelo después del primer 503', async () => {
  const waits = [];
  const mock = geminiMock(async (_input, callNumber) => {
    if (callNumber === 1) throw Object.assign(new Error('UNAVAILABLE'), { status: 503 });
    return validResponse;
  });
  const result = await generateReadmeFromContext({}, options, {
    client: mock.client,
    sleep: async (milliseconds) => { waits.push(milliseconds); },
  });
  assert.equal(mock.calls.length, 2);
  assert.deepEqual(mock.calls.map(({ model }) => model), [DEFAULT_AI_MODEL, DEFAULT_AI_MODEL]);
  assert.deepEqual(waits, [750]);
  assert.equal(result.fallbackUsed, false);
});

test('hace fallback al siguiente modelo disponible tras dos 503', async () => {
  const models = [
    { name: 'models/gemini-3.8-flash', supportedActions: ['generateContent'] },
    { name: 'models/gemini-3.6-flash', supportedActions: ['generateContent'] },
    { name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] },
  ];
  const mock = geminiMock(async (input) => {
    if (input.model === 'gemini-3.8-flash') throw Object.assign(new Error('service unavailable'), { code: 'UNAVAILABLE' });
    return validResponse;
  }, models);
  const result = await generateReadmeFromContext({}, { ...options, model: 'gemini-3.8-flash' }, {
    client: mock.client,
    sleep: async () => {},
  });
  assert.deepEqual(mock.calls.map(({ model }) => model), ['gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.6-flash']);
  assert.equal(result.modelRequested, 'gemini-3.8-flash');
  assert.equal(result.modelUsed, 'gemini-3.6-flash');
  assert.equal(result.fallbackUsed, true);
});

test('informa AI_UNAVAILABLE cuando todos los modelos están saturados', async () => {
  const models = [
    { name: 'models/gemini-3.8-flash', supportedActions: ['generateContent'] },
    { name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] },
  ];
  const mock = geminiMock(async () => { throw Object.assign(new Error('UNAVAILABLE'), { status: 503 }); }, models);
  await assert.rejects(
    () => generateReadmeFromContext({}, { ...options, model: 'gemini-3.8-flash' }, { client: mock.client, sleep: async () => {} }),
    (error) => error.code === 'AI_UNAVAILABLE' && error.status === 503
  );
  assert.deepEqual(mock.calls.map(({ model }) => model), [
    'gemini-3.8-flash', 'gemini-3.8-flash', DEFAULT_AI_MODEL, DEFAULT_AI_MODEL,
  ]);
});

test('fallback desactivado no prueba otros modelos', async () => {
  const models = AI_MODEL_CATALOG.slice(0, 2).map(({ id }) => ({ name: `models/${id}`, supportedActions: ['generateContent'] }));
  const mock = geminiMock(async () => { throw Object.assign(new Error('UNAVAILABLE'), { status: 503 }); }, models);
  await assert.rejects(
    () => generateReadmeFromContext({}, { ...options, model: 'gemini-3.8-flash', fallback: false }, { client: mock.client, sleep: async () => {} }),
    (error) => error.code === 'AI_UNAVAILABLE'
  );
  assert.deepEqual(mock.calls.map(({ model }) => model), ['gemini-3.8-flash', 'gemini-3.8-flash']);
});

test('construye contexto para repositorio sin README', async () => {
  const context = await buildSafeRepositoryContext('owner', 'demo', {
    analysis: analysis({ readme: false }), repositoryData: repositoryData(),
    octokit: octokitWithFiles({ 'package.json': '{"scripts":{"dev":"vite"}}', Dockerfile: 'FROM node:22' }),
  });
  assert.equal(context.readme.exists, false);
  assert.equal(context.readme.content, '');
});

test('incluye README existente con límite', async () => {
  const context = await buildSafeRepositoryContext('owner', 'demo', {
    analysis: analysis({ readme: true }), repositoryData: repositoryData(),
    octokit: octokitWithFiles({ 'package.json': '{}' }),
  });
  assert.equal(context.readme.exists, true);
  assert.match(context.readme.content, /# Demo/);
});

test('expone repositorio externo como read-only', async () => {
  const context = await buildSafeRepositoryContext('owner', 'demo', {
    analysis: analysis({ canWrite: false }), repositoryData: repositoryData(), octokit: octokitWithFiles({ 'package.json': '{}' }),
  });
  assert.equal(context.repository.accessMode, 'read-only');
  assert.equal(context.repository.canWrite, false);
});

test('expone permiso de escritura solo cuando GitHub lo informa', async () => {
  const context = await buildSafeRepositoryContext('owner', 'demo', {
    analysis: analysis({ canWrite: true }), repositoryData: repositoryData(), octokit: octokitWithFiles({ 'package.json': '{}' }),
  });
  assert.equal(context.repository.accessMode, 'write');
  assert.equal(context.repository.canWrite, true);
});

test('excluye .env y rutas sensibles antes de leer contenido', async () => {
  const calls = [];
  const context = await buildSafeRepositoryContext('owner', 'demo', {
    analysis: analysis({ paths: ['.env', '.env.production', 'credentials.json', 'secrets.txt', 'id_rsa', 'package.json'] }),
    repositoryData: repositoryData(), octokit: octokitWithFiles({ 'package.json': '{}' }, calls),
  });
  assert.deepEqual(calls, ['package.json']);
  assert.equal(context.structure.some((path) => /env|credential|secret|id_rsa/i.test(path)), false);
});

test('excluye archivos pem y key', async () => {
  const calls = [];
  await buildSafeRepositoryContext('owner', 'demo', {
    analysis: analysis({ paths: ['server.pem', 'private.key', 'Dockerfile'] }), repositoryData: repositoryData(),
    octokit: octokitWithFiles({ Dockerfile: 'FROM node:22' }, calls),
  });
  assert.deepEqual(calls, ['Dockerfile']);
});

test('limita archivos y caracteres del contexto', async () => {
  const paths = Array.from({ length: 20 }, (_, index) => index === 0 ? 'package.json' : `folder${index}/package.json`);
  const files = Object.fromEntries(paths.map((path) => [path, 'x'.repeat(20_000)]));
  const context = await buildSafeRepositoryContext('owner', 'demo', {
    analysis: analysis({ paths }), repositoryData: repositoryData(), octokit: octokitWithFiles(files),
  });
  assert.ok(context.manifests.length <= AI_LIMITS.maxFiles);
  assert.ok(context.manifests.every((file) => file.content.length <= AI_LIMITS.maxCharsPerFile));
  assert.ok(JSON.stringify(context).length <= AI_LIMITS.maxContextChars);
});

test('redacta patrones de PAT y nunca los envía al modelo', async () => {
  const secret = 'github_pat_SUPERSECRETO123';
  const safe = sanitizeTechnicalText(`{"token":"${secret}"}`);
  assert.equal(safe.includes(secret), false);
  const mock = geminiMock();
  await generateReadmeFromContext({ manifests: [{ path: 'package.json', content: safe }] }, options, { client: mock.client });
  assert.equal(JSON.stringify(mock.calls[0]).includes(secret), false);
});

test('preparar cambio construye payload del flujo seguro existente', () => {
  assert.deepEqual(buildReadmePreviewPayload('owner', 'repo', '# Draft'), {
    owner: 'owner', repo: 'repo', action: 'upsert_readme', content: '# Draft',
  });
});

test('regenerar solo vuelve a llamar Gemini y no escribe automáticamente', async () => {
  const mock = geminiMock();
  await generateReadmeFromContext({}, options, { client: mock.client });
  await generateReadmeFromContext({}, { ...options, detail: 'detailed' }, { client: mock.client });
  assert.equal(mock.calls.length, 2);
  assert.equal(mock.calls.every((call) => call.contents.includes('DATOS VERIFICADOS')), true);
});
