import { AI_MODEL_CATALOG } from '../config/aiModels.js';
import { getGeminiClient } from '../config/gemini.js';
import { createAiError, isUnavailableError, logAiProviderError, normalizeAiError } from './aiErrorService.js';
import { assertUsableModel, discoverAiModels } from './aiModelService.js';

function parseStructuredResponse(response, schema) {
  let decoded;
  try { decoded = JSON.parse(response.text || ''); }
  catch { throw createAiError('AI_INVALID_RESPONSE', 'Gemini devolvió JSON inválido.', 502); }
  const parsed = schema.safeParse(decoded);
  if (!parsed.success) {
    const error = createAiError('AI_INVALID_RESPONSE', 'La respuesta de Gemini no cumple el schema esperado.', 502);
    error.validationIssues = parsed.error.issues.slice(0, 20).map((issue) => ({
      path: issue.path.join('.'), code: issue.code, message: issue.message,
    }));
    throw error;
  }
  return parsed.data;
}

export async function generateStructuredAiContent(configuration, options, dependencies = {}) {
  const client = dependencies.client || getGeminiClient();
  const discovery = dependencies.discovery || await discoverAiModels(dependencies.client ? {
    client,
    configuredModel: dependencies.configuredModel,
  } : {});
  const modelRequested = dependencies.model || options.model || discovery.defaultModel;
  assertUsableModel(modelRequested, discovery);
  const availableIds = new Set(discovery.models
    .filter((model) => model.available && model.supportsGenerateContent)
    .map(({ id }) => id));
  const fallbackModels = AI_MODEL_CATALOG
    .map(({ id }) => id)
    .filter((id) => id !== modelRequested && availableIds.has(id));
  const candidates = options.fallback === false ? [modelRequested] : [modelRequested, ...fallbackModels];
  const sleep = dependencies.sleep || ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));

  for (const model of candidates) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: configuration.userPrompt,
          config: {
            systemInstruction: configuration.systemInstruction,
            responseMimeType: 'application/json',
            responseJsonSchema: configuration.responseJsonSchema,
            temperature: configuration.temperature ?? 0.2,
            maxOutputTokens: configuration.maxOutputTokens ?? 8_192,
            httpOptions: { timeout: configuration.timeoutMs },
          },
        });
        return {
          ...parseStructuredResponse(response, configuration.responseSchema),
          provider: 'Gemini',
          model,
          modelRequested,
          modelUsed: model,
          fallbackUsed: model !== modelRequested,
        };
      } catch (error) {
        if (!isUnavailableError(error)) {
          if (configuration.logProviderErrors && (
            !(typeof error?.code === 'string' && error.code.startsWith('AI_')) || error?.validationIssues
          )) {
            logAiProviderError(configuration.operation || 'generation', error);
          }
          throw normalizeAiError(error);
        }
        if (attempt < 2) await sleep(750);
      }
    }
  }
  throw createAiError('AI_UNAVAILABLE', 'Gemini está temporalmente saturado.', 503);
}
