function providerStatus(error) {
  return error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.code;
}

export function isUnavailableError(error) {
  const status = providerStatus(error);
  return Number(status) === 503 || String(status).toUpperCase() === 'UNAVAILABLE';
}

export function createAiError(code, message, status) {
  return Object.assign(new Error(message), { code, status });
}

export function normalizeAiError(error) {
  if (typeof error?.code === 'string' && error.code.startsWith('AI_')) return error;
  const status = Number(providerStatus(error));
  if (isUnavailableError(error)) {
    return createAiError('AI_UNAVAILABLE', 'Gemini está temporalmente saturado.', 503);
  }
  if ([401, 403].includes(status)) {
    return createAiError('AI_AUTH_ERROR', 'Gemini rechazó las credenciales configuradas en el backend.', 502);
  }
  if (status === 429) {
    return createAiError('AI_RATE_LIMIT', 'Gemini alcanzó su límite temporal de solicitudes. Intente más tarde.', 429);
  }
  if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || /timed?\s*out|timeout/i.test(error?.message || '')) {
    return createAiError('AI_TIMEOUT', 'Gemini no respondió dentro del tiempo permitido.', 504);
  }
  return createAiError('AI_PROVIDER_ERROR', 'Gemini no pudo completar la generación.', 502);
}
