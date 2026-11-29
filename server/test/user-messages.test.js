import test from 'node:test';
import assert from 'node:assert/strict';
import { userMessage } from '../../client/src/utils/userMessages.js';

test('mensajes conocidos conservan traducciones específicas y accionables', () => {
  assert.match(userMessage({ code: 'AI_UNAVAILABLE' }, 'ai'), /no está disponible/i);
  assert.match(userMessage({ status: 401 }, 'github'), /credencial configurada no es válida/i);
  assert.match(userMessage({ status: 429 }, 'github'), /limitó temporalmente/i);
  assert.match(userMessage({ status: 422 }, 'creation'), /Revisa la información ingresada/i);
});

test('errores desconocidos nunca muestran mensajes arbitrarios del proveedor', () => {
  const providerMessage = 'connect ETIMEDOUT internal-provider.example:443 request payload rejected';
  const result = userMessage({ message: providerMessage }, 'ai');
  assert.equal(result.includes(providerMessage), false);
  assert.match(result, /inteligencia artificial/i);
});

test('strings desconocidos usan fallback contextual seguro', () => {
  assert.match(userMessage('Failed to fetch internal endpoint', 'github'), /GitHub/i);
  assert.match(userMessage('stack trace with implementation details', 'creation'), /etapa de la creación/i);
  assert.match(userMessage(new Error('arbitrary internal error')), /No pudimos completar la operación/i);
});
