import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../src/app.js';
import { DEFAULT_AI_MODEL } from '../src/config/aiModels.js';
import { createGeminiClient } from '../src/config/gemini.js';
import {
  buildRepositoryReviewContext, generateRepositoryReview, generateRepositoryReviewFromContext,
  extractEndpointReference, getRepositoryReviewProviderSchema, isObviouslyTrivialTestExample,
  repositoryReviewSchema, REVIEW_CATEGORIES, REVIEW_LIMITS,
} from '../src/services/aiRepositoryReviewService.js';
import { aiRepositoryReviewOptionsSchema } from '../src/validators/schemas.js';
import { buildSelectedReviewPrompt } from '../../client/src/utils/reviewPrompts.js';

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

async function endpointReview(source, evidence, example = null) {
  const response = structuredClone(validReview);
  response.findings[0] = {
    ...response.findings[0],
    id: 'revisar-endpoint',
    title: 'Verificar contrato HTTP',
    category: 'testing',
    priority: 'P2',
    evidence,
    recommendation: 'Añadir una prueba que compruebe el contrato confirmado.',
    implementation: {
      steps: ['Ejercitar la ruta mediante una solicitud real de prueba.'],
      files: [{ path: 'src/index.js', status: 'existing' }, { path: 'test/endpoint.test.js', status: 'proposed' }],
      example,
    },
  };
  response.priorities = [{ priority: 'P2', title: 'Contrato HTTP', reason: 'Evita regresiones.', findingIds: ['revisar-endpoint'] }];
  response.implementationSuggestions = [{ title: 'Probar endpoint', steps: ['Crear una prueba funcional.'], findingIds: ['revisar-endpoint'] }];
  return generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(),
    treeEntries: [{ type: 'blob', path: 'src/index.js' }],
    octokit: octokit({ 'src/index.js': source }), client: geminiMock(response).client,
  });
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

test('prompt maestro usa Markdown legible sin depender del formato libre del modelo', async () => {
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries: [{ type: 'blob', path: 'package.json' }],
    octokit: octokit({ 'package.json': JSON.stringify({ scripts: { test: 'node --test', build: 'vite build' } }) }), client: geminiMock().client,
  });
  for (const heading of ['Repositorio', 'Objetivo', 'Contexto confirmado', 'Evidencia del problema', 'Archivos existentes', 'Archivos propuestos', 'Pasos de implementación', 'Restricciones', 'Criterios de aceptación', 'Pruebas y validación']) {
    assert.match(result.generatedPrompt, new RegExp(`## ${heading}`));
  }
  assert.equal((result.generatedPrompt.match(/## Repositorio/g) || []).length, 1);
  assert.match(result.generatedPrompt, /owner\/demo/);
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
  assert.ok(files.some(({ path, status }) => path === 'package.json' && status === 'existing'));
  assert.match(result.generatedPrompt, /## Restricciones/);
  assert.match(result.generatedPrompt, /## Criterios de aceptación/);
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
  assert.ok(implementation.existingFiles.includes('README.md'));
  assert.ok(implementation.proposedFiles.includes('test/health.test.js'));
  assert.equal(implementation.files.find(({ path }) => path === 'README.md').status, 'existing');
  assert.equal(implementation.files.find(({ path }) => path === 'test/health.test.js').status, 'proposed');
  assert.deepEqual(implementation.existingFiles.filter((path) => implementation.proposedFiles.includes(path)), []);
  assert.match(result.generatedPrompt, /## Archivos existentes\n\n[\s\S]*- README\.md/);
  assert.match(result.generatedPrompt, /## Archivos propuestos\n\n[\s\S]*- test\/health\.test\.js/);
  assert.equal(/^Archivos(?: relevantes)?:/mi.test(result.generatedPrompt), false);
  assert.ok(result.existingFiles.includes('README.md'));
  assert.ok(result.proposedFiles.includes('test/health.test.js'));
});

test('extrae endpoints sin puntuación y conserva rutas HTTP válidas', () => {
  const cases = [
    ['El endpoint /health.', { method: null, path: '/health' }],
    ['Consultar `/api/users`.', { method: null, path: '/api/users' }],
    ['Solicitud a /api/products,', { method: null, path: '/api/products' }],
    ['Endpoint (/health)', { method: null, path: '/health' }],
    ['GET /api/users/:id', { method: 'GET', path: '/api/users/:id' }],
    ['GET /api/v1/products', { method: 'GET', path: '/api/v1/products' }],
    ['GET /api/version.json', { method: 'GET', path: '/api/version.json' }],
  ];
  cases.forEach(([text, expected]) => assert.deepEqual(extractEndpointReference(text), expected, text));
  assert.equal(extractEndpointReference('El archivo /src/index.js contiene la aplicación.'), null);
});

test('reconoce el endpoint raíz únicamente con contexto HTTP explícito', () => {
  assert.deepEqual(extractEndpointReference('GET /'), { method: 'GET', path: '/' });
  assert.deepEqual(extractEndpointReference('POST /.'), { method: 'POST', path: '/' });
  assert.deepEqual(extractEndpointReference('El endpoint `/` responde al inicio.'), { method: null, path: '/' });
  assert.equal(extractEndpointReference('Use / como separador de directorios.'), null);
});

test('confirma el endpoint raíz definido por la aplicación', async () => {
  const result = await endpointReview(
    "app.get('/', (request, response) => response.status(200).json({ status: 'ok' }));",
    'GET / está definido como punto de entrada.'
  );
  assert.match(result.findings[0].generatedPrompt, /GET `\/` devuelve HTTP 200/);
  assert.match(result.findings[0].generatedPrompt, /campo `status` contiene el valor `ok`/i);
});

test('respuestas condicionales distintas se mantienen como evidencia ambigua', async () => {
  const result = await endpointReview(`
    app.get('/health', (request, response) => {
      if (!ready) return response.status(503).json({ status: 'starting' });
      return response.status(200).json({ status: 'ok' });
    });
  `, 'GET /health tiene respuestas condicionales.');
  const prompt = result.findings[0].generatedPrompt;
  assert.match(prompt, /código HTTP esperado, que debe verificarse/i);
  assert.doesNotMatch(prompt, /devuelve HTTP (?:200|503)/);
  assert.doesNotMatch(prompt, /campo `status` contiene el valor/i);
});

test('ignora definiciones de rutas presentes únicamente en comentarios o cadenas', async () => {
  const result = await endpointReview(`
    // app.get('/commented', (request, response) => response.status(418).json({ status: 'comment' }));
    const example = "app.get('/string', (request, response) => response.status(201).json({ status: 'string' }))";
  `, 'GET /commented aparece únicamente como referencia textual.');
  const prompt = result.findings[0].generatedPrompt;
  assert.match(prompt, /código HTTP esperado, que debe verificarse/i);
  assert.doesNotMatch(prompt, /HTTP (?:418|201)/);
  assert.doesNotMatch(prompt, /campo `status`/i);
});

test('resuelve un prefijo de router local solo cuando es inequívoco', async () => {
  const known = await endpointReview(`
    const router = express.Router();
    app.use('/api', router);
    router.get('/health', (request, response) => response.status(200).json({ status: 'ok' }));
  `, 'GET /api/health está montado en el router de la aplicación.');
  assert.match(known.findings[0].generatedPrompt, /GET `\/api\/health` devuelve HTTP 200/);
  assert.match(known.findings[0].generatedPrompt, /campo `status` contiene el valor `ok`/i);

  const unknown = await endpointReview(`
    const router = express.Router();
    router.get('/health', (request, response) => response.status(200).json({ status: 'ok' }));
  `, 'GET /health pertenece a un router cuyo prefijo no fue incluido.');
  assert.match(unknown.findings[0].generatedPrompt, /código HTTP esperado, que debe verificarse/i);
  assert.doesNotMatch(unknown.findings[0].generatedPrompt, /devuelve HTTP 200/);
  assert.doesNotMatch(unknown.findings[0].generatedPrompt, /campo `status`/i);
});

test('descarta aserciones constantes y conserva comprobaciones derivadas de resultados', () => {
  const trivial = [
    'assert.ok(true);',
    'assert.equal(2, 2);',
    'assert.strictEqual(1, 1);',
    'expect(1).toBe(1);',
    "expect('ok').toEqual('ok');",
    'expect(true).toBeTruthy();',
  ];
  trivial.forEach((code) => assert.equal(isObviouslyTrivialTestExample(code), true, code));
  const legitimate = [
    'const response = await request(app).get(\'/health\'); assert.equal(response.status, 200);',
    'const result = sum(1, 1); expect(result).toBe(2);',
    "assert.strictEqual(response.body.status, 'ok');",
  ];
  legitimate.forEach((code) => assert.equal(isObviouslyTrivialTestExample(code), false, code));
});

test('hallazgo de endpoint identifica archivos relevantes y descarta una prueba trivial', async () => {
  const response = structuredClone(validReview);
  response.findings[0] = {
    ...response.findings[0],
    id: 'probar-health', title: 'Validar el endpoint de salud', category: 'testing', priority: 'P2',
    evidence: 'Se menciona el endpoint /sin-confirmar, pero el endpoint /health. está definido en src/index.js y package.json no incluye una prueba que compruebe su respuesta.',
    explanation: 'La ruta existe, pero su comportamiento no está cubierto por una prueba observable.',
    recommendation: 'Añadir una prueba de integración para /health.',
    implementation: {
      steps: ['Iniciar la aplicación en el entorno de prueba.', 'Consultar /health.', 'Validar estado 200 y el campo status con valor ok.'],
      files: [{ path: 'test/health.test.js', status: 'existing' }],
      example: { language: 'javascript', code: "test('health', () => assert.strictEqual(1, 1));" },
    },
    generatedPrompt: 'Ejecuta npm test.',
  };
  response.priorities = [{ priority: 'P2', title: 'Pruebas de salud', reason: 'Verifica el endpoint.', findingIds: ['probar-health'] }];
  response.implementationSuggestions = [{ title: 'Probar health', steps: ['Crear una prueba real.'], findingIds: ['probar-health'] }];
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(),
    treeEntries: [{ type: 'blob', path: 'package.json' }, { type: 'blob', path: 'src/index.js' }],
    octokit: octokit({
      'package.json': JSON.stringify({ scripts: { test: 'node --test', start: 'node src/index.js' }, dependencies: { express: '^5.0.0' } }),
      'src/index.js': "app.get('/health', (request, response) => response.json({ status: 'ok' }));",
    }),
    client: geminiMock(response).client,
  });
  const finding = result.findings[0];
  assert.equal(finding.implementation.example, null);
  assert.ok(finding.implementation.existingFiles.includes('package.json'));
  assert.ok(finding.implementation.existingFiles.includes('src/index.js'));
  assert.ok(finding.implementation.proposedFiles.includes('test/health.test.js'));
  assert.equal(finding.implementation.existingFiles.includes('test/health.test.js'), false);
  assert.match(finding.generatedPrompt, /GET `\/health` devuelve HTTP 200/);
  assert.doesNotMatch(finding.generatedPrompt, /solicitud HTTP `\/sin-confirmar`/i);
  assert.match(finding.generatedPrompt, /respuesta contiene un objeto JSON/i);
  assert.match(finding.generatedPrompt, /campo `status` contiene el valor `ok`/i);
  assert.match(finding.generatedPrompt, /aserciones constantes/i);
  assert.match(finding.generatedPrompt, /sin exigir que la primera ejecución falle/i);
  assert.doesNotMatch(finding.generatedPrompt, /GET `\/health\.`/);
  assert.equal(finding.generatedPrompt.includes('assert.strictEqual(1, 1)'), false);
  assert.match(result.generatedPrompt, /GET `\/health` devuelve HTTP 200/);
  const selectedPrompt = buildSelectedReviewPrompt('owner/demo', [finding]);
  assert.match(selectedPrompt, /campo `status` contiene el valor `ok`/i);
  assert.doesNotMatch(selectedPrompt, /GET `\/health\.`/);
});

test('ejemplo de endpoint se conserva únicamente cuando valida ruta, estado y respuesta', async () => {
  const response = structuredClone(validReview);
  response.findings[0] = {
    ...response.findings[0], category: 'testing', title: 'Cubrir endpoint de salud',
    evidence: 'El endpoint /health existe en src/index.js.', recommendation: 'Probar /health con la aplicación real.',
    implementation: {
      steps: ['Solicitar el endpoint y validar la respuesta.'],
      files: [{ path: 'src/index.js', status: 'existing' }, { path: 'test/health.test.js', status: 'proposed' }],
      example: { language: 'javascript', code: "const response = await request(app).get('/health').expect(200);\nassert.equal(response.body.status, 'ok');" },
    },
  };
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries: [{ type: 'blob', path: 'src/index.js' }],
    octokit: octokit({ 'src/index.js': "app.get('/health', handler);" }), client: geminiMock(response).client,
  });
  assert.match(result.findings[0].implementation.example.code, /response\.body\.status/);
});

test('adapta la validación a pruebas ausentes, defectos, documentación, arquitectura y seguridad', async () => {
  const response = structuredClone(validReview);
  const base = response.findings[0];
  response.findings = [
    { ...structuredClone(base), id: 'sin-pruebas', title: 'Falta de pruebas automatizadas', category: 'testing', evidence: 'No existen pruebas automatizadas.', recommendation: 'Añadir cobertura funcional.' },
    { ...structuredClone(base), id: 'defecto-confirmado', title: 'Error funcional al guardar', category: 'quality', evidence: 'El guardado produce un comportamiento incorrecto.', recommendation: 'Corregir el defecto.' },
    { ...structuredClone(base), id: 'documentar-api', title: 'Documentar la API', category: 'documentation', evidence: 'README.md no describe la API.', recommendation: 'Documentar comandos y rutas reales.' },
    { ...structuredClone(base), id: 'separar-capas', title: 'Separar responsabilidades', category: 'architecture', evidence: 'src/index.js concentra responsabilidades.', recommendation: 'Separar capas conservando contratos.' },
    { ...structuredClone(base), id: 'validar-entrada', title: 'Validar entradas', category: 'security', evidence: 'No se observa validación en la ruta analizada.', recommendation: 'Añadir validación segura.' },
  ];
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries: [{ type: 'blob', path: 'package.json' }],
    octokit: octokit({ 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }) }), client: geminiMock(response).client,
  });
  const prompts = Object.fromEntries(result.findings.map(({ id, generatedPrompt }) => [id, generatedPrompt]));
  assert.match(prompts['sin-pruebas'], /sin exigir que la primera ejecución falle/i);
  assert.doesNotMatch(prompts['sin-pruebas'], /falle antes de la corrección/i);
  assert.match(prompts['defecto-confirmado'], /prueba de regresión que detecte el defecto/i);
  assert.match(prompts['documentar-api'], /No añadir pruebas unitarias si el cambio es exclusivamente documental/i);
  assert.match(prompts['separar-capas'], /responsabilidades y dependencias afectadas/i);
  assert.match(prompts['validar-entrada'], /casos seguros y no destructivos/i);
});

test('no inventa status ni campos cuando la implementación del endpoint no está en el contexto', async () => {
  const response = structuredClone(validReview);
  response.findings[0] = {
    ...response.findings[0], category: 'testing', title: 'Revisar endpoint externo',
    evidence: 'Se menciona el endpoint /health, pero su implementación no fue incluida.',
    recommendation: 'Verificar el contrato antes de escribir la prueba.',
  };
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries: [{ type: 'blob', path: 'package.json' }],
    octokit: octokit({ 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }) }), client: geminiMock(response).client,
  });
  const prompt = result.findings[0].generatedPrompt;
  assert.match(prompt, /código HTTP esperado, que debe verificarse/i);
  assert.match(prompt, /sin inventar campos ni valores no confirmados/i);
  assert.doesNotMatch(prompt, /HTTP 200/);
  assert.doesNotMatch(prompt, /campo `status`/i);
});

test('prompt de hallazgos seleccionados conserva estructura, precisión y redacción', async () => {
  const result = await generateRepositoryReview('owner', 'demo', options, {
    analysis: analysis(), repositoryData: repositoryData(), treeEntries: [{ type: 'blob', path: 'package.json' }],
    octokit: octokit({ 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }) }), client: geminiMock().client,
  });
  const selectedFindings = structuredClone(result.findings);
  selectedFindings[0].evidence += ' github_pat_VALOR_FICTICIO_NO_USAR';
  const prompt = buildSelectedReviewPrompt('owner/demo', selectedFindings);
  assert.match(prompt, /^# Implementación de mejoras seleccionadas/);
  assert.equal((prompt.match(/## Repositorio/g) || []).length, 1);
  assert.equal((prompt.match(/## Restricciones/g) || []).length, 1);
  assert.match(prompt, /## Criterios de aceptación/);
  assert.match(prompt, /## Pruebas y validación/);
  assert.match(prompt, /\[REDACTADO\]/);
  assert.equal(/GITHUB_TOKEN|GEMINI_API_KEY|github_pat_|AIza/.test(prompt), false);
  assert.equal(buildSelectedReviewPrompt('owner/demo', []), '');
});
