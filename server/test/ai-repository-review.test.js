import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../src/app.js';
import { DEFAULT_AI_MODEL } from '../src/config/aiModels.js';
import { createGeminiClient } from '../src/config/gemini.js';
import {
  buildRepositoryReviewContext, generateRepositoryReview, generateRepositoryReviewFromContext,
  getRepositoryReviewProviderSchema, repositoryReviewSchema, REVIEW_CATEGORIES, REVIEW_LIMITS,
} from '../src/services/aiRepositoryReviewService.js';
import { aiRepositoryReviewOptionsSchema } from '../src/validators/schemas.js';

const options = { language: 'es', detail: 'standard', focus: 'general', model: DEFAULT_AI_MODEL, fallback: true };
const validReview = {
  summary: 'Proyecto modular con oportunidades verificables de mejora.',
  overallAssessment: { level: 'good', score: 82, explanation: 'La estructura observada es clara y cuenta con pruebas.' },
  strengths: [{ title: 'CI presente', evidence: '.github/workflows/ci.yml fue incluido en el contexto.', explanation: 'Automatiza pruebas y build.' }],
  findings: [{
    id: 'validar-entorno', title: 'Centralizar validación de entorno', category: 'security', severity: 'medium', priority: 'P1',
    evidence: 'package.json no muestra un script dedicado de validación.', explanation: 'La configuración merece validación explícita.',
    recommendation: 'Añadir un schema al iniciar.',
    implementation: {
      steps: ['Crear un schema Zod.', 'Validarlo durante el arranque.', 'Añadir pruebas negativas.'],
      files: [{ path: 'server/src/config/env.js', status: 'existing' }, { path: 'server/test/env.test.js', status: 'proposed' }],
      example: { language: 'javascript', code: 'const env = schema.parse(process.env);' },
    },
    generatedPrompt: 'Trabaja en el repositorio owner/demo. Objetivo: validar entorno. Restricciones: no expongas secretos. Criterios de aceptación: npm test pasa.',
  }],
  priorities: [{ priority: 'P1', title: 'Validación de entorno', reason: 'Reduce fallos de configuración.', findingIds: ['validar-entorno'] }],
  implementationSuggestions: [{ title: 'Configurar validación', steps: ['Definir schema.', 'Probar errores.'], findingIds: ['validar-entorno'] }],
  missingInformation: ['No fue posible determinar el despliegue con los archivos analizados.'],
  generatedPrompt: 'Trabaja en el repositorio owner/demo. Objetivo: mejorar configuración. Contexto confirmado: Node.js. Restricciones: no expongas secretos. Criterios de aceptación: ejecutar npm test y npm run build. No modifiques dependencias no relacionadas.',
};

function pager(models) { return { async *[Symbol.asyncIterator]() { for (const model of models) yield model; } }; }
function geminiMock(output = validReview, models = [{ name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] }]) {
  const calls = [];
  return { calls, client: { models: {
    list: async () => pager(models),
    generateContent: async (input) => {
      calls.push(input);
      const value = typeof output === 'function' ? await output(input, calls.length) : output;
      return { text: typeof value === 'string' ? value : JSON.stringify(value) };
    },
  } } };
}

function analysis(canWrite = false) {
  return {
    access: { mode: canWrite ? 'write' : 'read-only', canWrite }, mode: canWrite ? 'write' : 'read-only',
    languages: { JavaScript: 1200 },
    files: { total: 8, sample: ['package.json', '.env', 'src/index.js'], dependencyFiles: ['package.json'], workflows: ['.github/workflows/ci.yml'], documentation: ['README.md'] },
    readme: { exists: true, path: 'README.md', content: '# Demo', missingSections: [] },
    issues: { total: 2, open: 1, closed: 1 }, branches: [{ name: 'main', protected: false }],
    recommendations: [{ title: 'Añadir LICENSE', reason: 'No detectada.', affectedFiles: ['LICENSE'] }],
  };
}
function repositoryData() {
  return { id: 1, name: 'demo', full_name: 'owner/demo', owner: { login: 'owner' }, description: 'Demo', html_url: 'https://github.com/owner/demo', private: false, visibility: 'public', default_branch: 'main', topics: ['demo'], license: null, updated_at: '2026-01-01', has_issues: true, has_projects: true, has_wiki: false, has_discussions: false };
}
function octokit(files, calls = []) {
  return { rest: { repos: { getContent: async ({ path }) => {
    calls.push(path);
    if (!Object.hasOwn(files, path)) throw Object.assign(new Error('Not Found'), { status: 404 });
    return { data: { type: 'file', path, content: Buffer.from(files[path]).toString('base64') } };
  } } } };
}

test('review profesional acepta respuesta estructurada válida', async () => {
  const mock = geminiMock();
  const result = await generateRepositoryReviewFromContext({ repository: { fullName: 'owner/demo' } }, options, { client: mock.client });
  assert.equal(result.overallAssessment.score, 82);
  assert.equal(result.findings[0].priority, 'P1');
  assert.equal(mock.calls[0].config.responseMimeType, 'application/json');
  assert.equal(mock.calls[0].config.httpOptions.timeout, REVIEW_LIMITS.timeoutMs);
});

test('review rechaza JSON inválido', async () => {
  const mock = geminiMock('{invalid');
  await assert.rejects(() => generateRepositoryReviewFromContext({}, options, { client: mock.client, logProviderErrors: false }), (error) => error.code === 'AI_INVALID_RESPONSE');
});

test('review rechaza respuesta que no cumple Zod', async () => {
  const mock = geminiMock({ summary: 'incompleta' });
  await assert.rejects(() => generateRepositoryReviewFromContext({}, options, { client: mock.client, logProviderErrors: false }), (error) => error.code === 'AI_INVALID_RESPONSE');
});

test('schema del proveedor es explícito y evita restricciones incompatibles', () => {
  const schema = getRepositoryReviewProviderSchema();
  const serialized = JSON.stringify(schema);
  const forbidden = ['$schema', '$ref', 'const', 'minLength', 'maxLength', 'pattern', 'exclusiveMinimum', 'exclusiveMaximum', 'minimum', 'maximum', 'minItems', 'maxItems', 'anyOf', 'oneOf', 'allOf', 'format'];
  assert.equal(schema.type, 'object');
  assert.ok(schema.required.includes('overallAssessment'));
  assert.ok(schema.required.includes('findings'));
  assert.ok(schema.required.includes('generatedPrompt'));
  assert.ok(schema.properties.findings.items.properties.implementation);
  for (const keyword of forbidden) assert.equal(serialized.includes(`"${keyword}"`), false, `keyword no permitido: ${keyword}`);
  assert.equal(/GITHUB_TOKEN|GEMINI_API_KEY|github_pat_|AIza/.test(serialized), false);
});

test('JSON compatible con provider pero inválido para Zod produce AI_INVALID_RESPONSE', async () => {
  const providerValid = structuredClone(validReview);
  providerValid.overallAssessment.score = 101;
  const mock = geminiMock(providerValid);
  await assert.rejects(() => generateRepositoryReviewFromContext({}, options, { client: mock.client, logProviderErrors: false }), (error) => error.code === 'AI_INVALID_RESPONSE');
});

test('error 400 del proveedor se normaliza como AI_INVALID_REQUEST', async () => {
  const mock = geminiMock(async () => { throw Object.assign(new Error('{"error":{"status":"INVALID_ARGUMENT"}}'), { status: 400, name: 'ApiError' }); });
  await assert.rejects(
    () => generateRepositoryReviewFromContext({}, options, { client: mock.client, logProviderErrors: false }),
    (error) => error.code === 'AI_INVALID_REQUEST' && error.status === 502 && /rechazó la configuración/.test(error.message)
  );
});

test('score queda limitado al rango 0-100', () => {
  assert.equal(repositoryReviewSchema.safeParse({ ...validReview, overallAssessment: { ...validReview.overallAssessment, score: 101 } }).success, false);
  assert.equal(repositoryReviewSchema.safeParse({ ...validReview, overallAssessment: { ...validReview.overallAssessment, score: 0 } }).success, true);
});

test('Zod normaliza identificadores del proveedor sin debilitar la estructura', () => {
  const response = structuredClone(validReview);
  response.findings[0].id = 'Validación_Entorno';
  response.priorities[0].findingIds = ['Validación_Entorno'];
  response.implementationSuggestions[0].findingIds = ['Validación_Entorno'];
  const parsed = repositoryReviewSchema.parse(response);
  assert.equal(parsed.findings[0].id, 'validacion-entorno');
  assert.deepEqual(parsed.priorities[0].findingIds, ['validacion-entorno']);
});

test('solo acepta categorías de review conocidas', () => {
  assert.ok(REVIEW_CATEGORIES.includes('architecture'));
  const invalid = structuredClone(validReview); invalid.findings[0].category = 'database-invented';
  assert.equal(repositoryReviewSchema.safeParse(invalid).success, false);
});

test('opciones rechazan modelo arbitrario y aceptan enfoques permitidos', async () => {
  assert.equal(aiRepositoryReviewOptionsSchema.safeParse(options).success, true);
  assert.equal(aiRepositoryReviewOptionsSchema.safeParse({ ...options, model: 'gemini-latest-inventado' }).success, false);
  await request(app).post('/api/repositories/owner/demo/ai/review').set('X-Repo-Manager', 'local-client').send({ ...options, model: 'arbitrario' }).expect(422);
});

test('ausencia de Gemini conserva AI_NOT_CONFIGURED', () => {
  assert.throws(() => createGeminiClient(''), (error) => error.code === 'AI_NOT_CONFIGURED');
});

test('review reutiliza retry y fallback de modelos', async () => {
  const models = [{ name: 'models/gemini-3.8-flash', supportedActions: ['generateContent'] }, { name: `models/${DEFAULT_AI_MODEL}`, supportedActions: ['generateContent'] }];
  const mock = geminiMock(async (input) => { if (input.model === 'gemini-3.8-flash') throw Object.assign(new Error('UNAVAILABLE'), { status: 503 }); return validReview; }, models);
  const result = await generateRepositoryReviewFromContext({}, { ...options, model: 'gemini-3.8-flash' }, { client: mock.client, sleep: async () => {} });
  assert.deepEqual(mock.calls.map(({ model }) => model), ['gemini-3.8-flash', 'gemini-3.8-flash', DEFAULT_AI_MODEL]);
  assert.equal(result.fallbackUsed, true);
});

test('contexto excluye archivos sensibles y permite .env.example redactado', async () => {
  const calls = [];
  const secret = 'github_pat_NO_DEBE_SALIR123';
  const treeEntries = ['package.json', '.env', '.env.production', '.env.example', 'credentials.json', 'token-store.json', 'private-data.json', 'service-account.json', 'src/index.js'].map((path) => ({ type: 'blob', path }));
  const context = await buildRepositoryReviewContext('owner', 'demo', {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries,
    octokit: octokit({ 'package.json': '{}', '.env.example': `TOKEN=${secret}`, 'src/index.js': 'export const app = true;' }, calls),
  });
  assert.equal(calls.some((path) => ['.env', '.env.production', 'credentials.json', 'token-store.json', 'private-data.json', 'service-account.json'].includes(path)), false);
  assert.equal(JSON.stringify(context).includes(secret), false);
  assert.ok(context.selectedFiles.some(({ path }) => path === '.env.example'));
});

test('contexto de repositorio externo permanece read-only', async () => {
  const context = await buildRepositoryReviewContext('owner', 'demo', { analysis: analysis(false), repositoryData: repositoryData(), treeEntries: [], octokit: octokit({ 'package.json': '{}' }) });
  assert.equal(context.repository.accessMode, 'read-only');
  assert.equal(context.repository.canWrite, false);
});

test('contexto aplica límites explícitos de archivos y tamaño', async () => {
  const entries = Array.from({ length: 30 }, (_, index) => ({ type: 'blob', path: `src/file${index}.js` }));
  const files = Object.fromEntries(entries.map(({ path }) => [path, 'x'.repeat(12_000)])); files['package.json'] = '{}';
  const context = await buildRepositoryReviewContext('owner', 'demo', { analysis: analysis(), repositoryData: repositoryData(), treeEntries: entries, octokit: octokit(files) });
  assert.ok(context.selectedFiles.length <= REVIEW_LIMITS.maxFiles);
  assert.ok(context.selectedFiles.every((file) => file.content.length <= REVIEW_LIMITS.maxCharsPerFile));
  assert.ok(JSON.stringify(context).length <= REVIEW_LIMITS.maxContextChars);
});

test('salida y prompts redactan tokens detectables', async () => {
  const secret = 'AIzaSECRETO_REVIEW_123456789';
  const unsafe = structuredClone(validReview); unsafe.generatedPrompt += ` API key: ${secret}`; unsafe.findings[0].evidence += ` ${secret}`;
  const result = await generateRepositoryReviewFromContext({}, options, { client: geminiMock(unsafe).client });
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.match(result.generatedPrompt, /\[REDACTADO\]/);
});

test('prompt generado incluye repositorio, restricciones, criterios y pruebas', async () => {
  const result = await generateRepositoryReviewFromContext({}, options, { client: geminiMock().client });
  assert.match(result.generatedPrompt, /owner\/demo/);
  assert.match(result.generatedPrompt, /Restricciones/i);
  assert.match(result.generatedPrompt, /Criterios de aceptación/i);
  assert.match(result.generatedPrompt, /npm test/i);
  assert.equal(/GITHUB_TOKEN|GEMINI_API_KEY|github_pat_|AIza/.test(result.generatedPrompt), false);
});

test('respuesta pública refuerza prompts y diferencia archivos existentes de propuestos', async () => {
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries: [{ type: 'blob', path: 'package.json' }],
    octokit: octokit({ 'package.json': '{}' }), client: geminiMock().client,
  });
  const files = result.findings[0].implementation.files;
  assert.equal(files.find(({ path }) => path === 'server/src/config/env.js').status, 'proposed');
  assert.match(result.generatedPrompt, /Trabaja en el repositorio owner\/demo/);
  assert.match(result.generatedPrompt, /RESTRICCIONES OBLIGATORIAS/);
  assert.match(result.generatedPrompt, /CRITERIOS DE ACEPTACIÓN Y PRUEBAS/);
  assert.equal(result.readOnly, true);
});

test('prompt final separa archivos existentes y propuestos sin mezclarlos', async () => {
  const response = structuredClone(validReview);
  response.findings[0].implementation.files = [
    { path: 'README.md', status: 'proposed' },
    { path: 'test/health.test.js', status: 'existing' },
  ];
  response.findings[0].generatedPrompt += '\nArchivos: README.md, test/health.test.js';
  response.generatedPrompt += '\nArchivos relevantes: README.md, test/health.test.js';
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries: [{ type: 'blob', path: 'package.json' }],
    octokit: octokit({ 'package.json': '{}' }), client: geminiMock(response).client,
  });
  const implementation = result.findings[0].implementation;
  assert.deepEqual(implementation.existingFiles, ['README.md']);
  assert.deepEqual(implementation.proposedFiles, ['test/health.test.js']);
  assert.equal(implementation.files.find(({ path }) => path === 'README.md').status, 'existing');
  assert.equal(implementation.files.find(({ path }) => path === 'test/health.test.js').status, 'proposed');
  assert.deepEqual(implementation.existingFiles.filter((path) => implementation.proposedFiles.includes(path)), []);
  assert.match(result.generatedPrompt, /Archivos existentes:\n- README\.md/);
  assert.match(result.generatedPrompt, /Archivos propuestos:\n- test\/health\.test\.js/);
  assert.equal(/^Archivos(?: relevantes)?:/mi.test(result.generatedPrompt), false);
  assert.deepEqual(result.existingFiles, ['README.md']);
  assert.deepEqual(result.proposedFiles, ['test/health.test.js']);
});
