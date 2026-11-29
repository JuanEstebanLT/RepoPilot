export const DEFAULT_AI_MODEL = 'gemini-3.5-flash-lite';

export const AI_MODEL_CATALOG = Object.freeze([
  Object.freeze({
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    description: 'Mayor capacidad para análisis y documentación compleja.',
  }),
  Object.freeze({
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    description: 'Modelo Flash general y equilibrado.',
  }),
  Object.freeze({
    id: DEFAULT_AI_MODEL,
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Rápido y eficiente para generación de README.',
  }),
  Object.freeze({
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    description: 'Alternativa ligera para tareas de documentación.',
  }),
]);

export const AI_MODEL_IDS = Object.freeze(AI_MODEL_CATALOG.map(({ id }) => id));

export function getCatalogModel(modelId) {
  return AI_MODEL_CATALOG.find(({ id }) => id === modelId);
}

export function getConfiguredModel(modelId) {
  return getCatalogModel(modelId) ? modelId : DEFAULT_AI_MODEL;
}
