import { AI_MODEL_CATALOG, DEFAULT_AI_MODEL, getCatalogModel } from '../config/aiModels.js';
import { env } from '../config/env.js';
import { getGeminiClient, isGeminiConfigured } from '../config/gemini.js';
import { createAiError, normalizeAiError } from './aiErrorService.js';

export const AI_MODELS_CACHE_TTL_MS = 5 * 60 * 1_000;

let modelsCache;

function normalizeModelId(name) {
  return String(name || '').replace(/^models\//, '');
}

function supportsGenerateContent(model) {
  return Array.isArray(model?.supportedActions) && model.supportedActions.includes('generateContent');
}

async function collectProviderModels(client) {
  const pager = await client.models.list();
  if (pager?.[Symbol.asyncIterator]) {
    const models = [];
    for await (const model of pager) models.push(model);
    return models;
  }
  if (Array.isArray(pager)) return pager;
  if (Array.isArray(pager?.page)) return pager.page;
  return [];
}

function selectDefaultModel(models, configuredModel) {
  const usableIds = new Set(models.filter((model) => model.available && model.supportsGenerateContent).map(({ id }) => id));
  if (getCatalogModel(configuredModel) && usableIds.has(configuredModel)) return configuredModel;
  if (usableIds.has(DEFAULT_AI_MODEL)) return DEFAULT_AI_MODEL;
  return AI_MODEL_CATALOG.find(({ id }) => usableIds.has(id))?.id || null;
}

export async function discoverAiModels(dependencies = {}) {
  const configured = dependencies.client ? true : isGeminiConfigured();
  if (!configured) {
    return { configured: false, defaultModel: DEFAULT_AI_MODEL, models: [] };
  }

  const useCache = !dependencies.client && !dependencies.forceRefresh;
  const now = dependencies.now?.() ?? Date.now();
  if (useCache && modelsCache?.expiresAt > now) return modelsCache.value;

  try {
    const client = dependencies.client || getGeminiClient();
    const providerModels = await collectProviderModels(client);
    const providerById = new Map(providerModels.map((model) => [normalizeModelId(model.name), model]));
    const models = AI_MODEL_CATALOG.map((catalogModel) => {
      const providerModel = providerById.get(catalogModel.id);
      return {
        ...catalogModel,
        available: Boolean(providerModel),
        supportsGenerateContent: supportsGenerateContent(providerModel),
        recommended: catalogModel.id === DEFAULT_AI_MODEL,
      };
    });
    const value = {
      configured: true,
      defaultModel: selectDefaultModel(models, dependencies.configuredModel ?? env.geminiModel),
      models,
    };
    if (useCache) modelsCache = { expiresAt: now + AI_MODELS_CACHE_TTL_MS, value };
    return value;
  } catch (error) {
    throw normalizeAiError(error);
  }
}

export function toPublicAiModels(discovery) {
  return {
    configured: discovery.configured,
    defaultModel: discovery.defaultModel,
    models: discovery.models
      .filter((model) => model.available && model.supportsGenerateContent)
      .map(({ id, label, description, available, supportsGenerateContent, recommended }) => ({
        id, label, description, available, supportsGenerateContent, recommended,
      })),
  };
}

export async function getPublicAiModels(dependencies = {}) {
  return toPublicAiModels(await discoverAiModels(dependencies));
}

export function assertUsableModel(modelId, discovery) {
  const catalogModel = getCatalogModel(modelId);
  const model = discovery.models.find(({ id }) => id === modelId);
  if (!catalogModel || !model?.available) {
    throw createAiError('AI_MODEL_NOT_AVAILABLE', 'El modelo seleccionado no está disponible para esta cuenta.', 400);
  }
  if (!model.supportsGenerateContent) {
    throw createAiError('AI_MODEL_NOT_SUPPORTED', 'El modelo no admite generación de contenido.', 400);
  }
  return model;
}

export function resetAiModelsCache() {
  modelsCache = undefined;
}
