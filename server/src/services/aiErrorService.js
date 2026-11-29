function providerStatus(error) {
  return error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.code;
}

function providerCode(error) {
  if (error?.code && !/^\d+$/.test(String(error.code))) return String(error.code);
  const direct = error?.response?.data?.error?.status;
  if (direct) return String(direct);
  try { return String(JSON.parse(error?.message || '{}')?.error?.status || 'unknown'); }
  catch { return 'unknown'; }
}

function safeProviderMessage(error) {
  return String(error?.message || '')
    .replace(/github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9]+|AIza[A-Za-z0-9_-]+/gi, '[REDACTADO]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTADO]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi, '[REDACTADO]')
    .slice(0, 1_500);
}

export function logAiProviderError(operation, error) {
  if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test') return;
  const status = providerStatus(error) ?? 'unknown';
  const type = error?.name || error?.constructor?.name || 'Error';
  const issues = error?.validationIssues
    ? ` issues=${safeProviderMessage({ message: JSON.stringify(error.validationIssues) })}`
    : '';
  console.error(`Gemini ${operation} request failed: status=${status} code=${providerCode(error)} type=${type} message=${safeProviderMessage(error)}${issues}`);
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
  if (status === 400) {
    return createAiError('AI_INVALID_REQUEST', 'Gemini rechazó la configuración de la solicitud de análisis.', 502);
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
