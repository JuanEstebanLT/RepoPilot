const messagesByCode = {
  TOKEN_INVALID: 'No pudimos conectar con GitHub. La credencial configurada no es válida o ya no tiene acceso.',
  PERMISSION_DENIED: 'GitHub no permitió completar esta operación con los permisos actuales.',
  RATE_LIMITED: 'GitHub limitó temporalmente las solicitudes. Inténtalo nuevamente cuando se restablezca la disponibilidad.',
  REPOSITORY_NOT_FOUND: 'No encontramos el repositorio o la cuenta actual no tiene acceso.',
  VALIDATION_ERROR: 'Revisa la información ingresada. GitHub no pudo validar uno o más datos.',
  CREATION_CONFLICT: 'No pudimos continuar porque el repositorio cambió o ya existe una operación incompatible.',
  REPOSITORY_NAME_TAKEN: 'Ya existe un repositorio con ese nombre para la cuenta seleccionada.',
  AI_NOT_CONFIGURED: 'La inteligencia artificial no está configurada. Las demás funciones de RepoPilot siguen disponibles.',
  AI_AUTH_ERROR: 'No pudimos conectar con el servicio de inteligencia artificial. Revisa su configuración.',
  AI_RATE_LIMIT: 'El servicio de inteligencia artificial limitó temporalmente las solicitudes. Inténtalo más tarde.',
  AI_TIMEOUT: 'La revisión tardó más de lo esperado. Puedes intentarlo nuevamente.',
  AI_UNAVAILABLE: 'El servicio de inteligencia artificial no está disponible en este momento. Puedes intentarlo nuevamente.',
  AI_MODEL_NOT_AVAILABLE: 'El modelo seleccionado no está disponible para esta cuenta.',
  AI_MODEL_NOT_SUPPORTED: 'El modelo seleccionado no admite este tipo de análisis.',
  AI_INVALID_REQUEST: 'El servicio de inteligencia artificial rechazó la configuración del análisis.',
  AI_INVALID_RESPONSE: 'No pudimos interpretar la respuesta de la inteligencia artificial. Inténtalo nuevamente.',
  AI_PROVIDER_ERROR: 'No pudimos completar la operación con inteligencia artificial.',
};

const fallbackByContext = {
  ai: 'No pudimos completar la operación con inteligencia artificial. Inténtalo nuevamente.',
  github: 'No pudimos completar la operación con GitHub. Inténtalo nuevamente y revisa tu conexión si el problema continúa.',
  creation: 'No pudimos completar esta etapa de la creación. Revisa la información e inténtalo nuevamente.',
  general: 'No pudimos completar la operación. Inténtalo nuevamente. Si el problema continúa, revisa tu conexión.',
};

export function userMessage(error, context = 'general') {
  if (!error) return fallbackByContext[context] || fallbackByContext.general;
  if (messagesByCode[error.code]) return messagesByCode[error.code];
  if (error.status === 401) return messagesByCode.TOKEN_INVALID;
  if (error.status === 403) return messagesByCode.PERMISSION_DENIED;
  if (error.status === 404) return messagesByCode.REPOSITORY_NOT_FOUND;
  if (error.status === 409) return messagesByCode.CREATION_CONFLICT;
  if (error.status === 422) return messagesByCode.VALIDATION_ERROR;
  if (error.status === 429) return context === 'ai' ? messagesByCode.AI_RATE_LIMIT : messagesByCode.RATE_LIMITED;
  return fallbackByContext[context] || fallbackByContext.general;
}
