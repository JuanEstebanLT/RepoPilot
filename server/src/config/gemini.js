import { GoogleGenAI } from '@google/genai';
import { DEFAULT_AI_MODEL } from './aiModels.js';
import { env } from './env.js';

let client;

export function isGeminiConfigured() {
  return Boolean(env.geminiApiKey);
}

export function createGeminiClient(apiKey) {
  if (!apiKey?.trim()) {
    throw Object.assign(
      new Error('Gemini no está configurado. Añada GEMINI_API_KEY en el backend para habilitar sugerencias con IA.'),
      { status: 503, code: 'AI_NOT_CONFIGURED' }
    );
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
}

export function getGeminiClient() {
  if (!client) client = createGeminiClient(env.geminiApiKey);
  return client;
}

export function getGeminiStatus() {
  return {
    configured: isGeminiConfigured(),
    provider: 'Gemini',
    defaultModel: DEFAULT_AI_MODEL,
  };
}
