# Changelog

Este archivo registra cambios relevantes de RepoPilot. La estructura sigue los principios de Keep a Changelog y el proyecto usa Semantic Versioning.

## [1.2.0] - 2026-11-29

### Added

- Composición determinista en Markdown para prompts individuales, prompts maestros y prompts formados a partir de hallazgos seleccionados del Review profesional.
- Capa reutilizable de mensajes comprensibles para errores conocidos de GitHub, creación y servicios de IA.
- Pruebas de regresión para precisión de prompts, endpoints HTTP, routers, ejemplos técnicos y mensajes desconocidos.

### Changed

- Rediseño general de la interfaz manteniendo la paleta, DM Sans, JetBrains Mono y la identidad visual de RepoPilot.
- Sidebar agrupada, topbar contextual, navegación adaptable y encabezados principales centrados respecto al área de contenido.
- Tarjetas de métricas del Dashboard compactadas y encabezado de Inicio simplificado al eliminar una acción redundante.
- Formularios, cards, botones, estados vacíos, cargas, errores y modales alineados con un sistema común de tipografía, spacing, radios y touch targets.
- Asistente de creación centrado y dimensionado de forma consistente en sus seis pasos, sin alterar validaciones, payloads ni seguimiento.
- Panel Hallazgos reorganizado como cuadrícula de datos y Últimos commits distribuido en dos niveles para aprovechar mejor el espacio.
- Tarjetas de Issues reorganizadas con estado compacto, metadata separada y etiquetas con wrap.
- Configuración adaptada para cambiar oportunamente de dos columnas a una y presentar los modelos Gemini sin comprimir sus nombres.
- Mensajes visibles simplificados para reducir información técnica innecesaria y conservar instrucciones útiles para continuar.
- Resultados del Review profesional jerarquizados en evaluación, fortalezas, prioridades, hallazgos, plan y prompts.
- Prompts estructurados con contexto, evidencia, archivos, pasos, restricciones, criterios de aceptación y validaciones específicas.

### Fixed

- Clasificación de archivos existentes y propuestos basada en rutas confirmadas del contexto del repositorio.
- Normalización de endpoints delimitados por puntuación, Markdown, comillas y paréntesis, incluida la ruta raíz `/` cuando existe contexto HTTP explícito.
- Tratamiento conservador de endpoints con respuestas condicionales, status o cuerpos incompatibles, evitando presentar resultados ambiguos como confirmados.
- Resolución de prefijos locales de routers únicamente cuando el montaje puede determinarse de forma inequívoca.
- Exclusión de coincidencias de rutas presentes solo en comentarios o cadenas no ejecutables.
- Detección de ejemplos de pruebas con aserciones constantes o comparaciones triviales entre literales.
- Validaciones adaptadas a pruebas ausentes, defectos funcionales, documentación, arquitectura y seguridad.
- Criterios de aceptación y resultados esperados derivados de evidencia confirmada, sin inventar contratos no observados.
- Fallback contextual para errores desconocidos, evitando mostrar mensajes arbitrarios del proveedor o detalles internos.
- Prop obsoleta de Dashboard y selectores `.review-columns` que ya no tenían consumidores.
- Responsive de Dashboard, repositorios, explorador, creación, Analizador, Gemini, Issues, Configuración y modales, sin ocultar contenido mediante overflow global.

### Security

- Los errores desconocidos del frontend dejan de presentar directamente texto arbitrario recibido de proveedores o capas internas; los códigos y estados conocidos conservan mensajes específicos y accionables.

### Testing

- Suite ampliada de 94 a 109 pruebas automatizadas mediante mocks y fixtures controladas, sin llamadas reales a GitHub o Gemini.
- Regresiones añadidas para respuestas HTTP ambiguas, comentarios, cadenas, prefijos conocidos y desconocidos, endpoint raíz, pruebas tautológicas y mensajes seguros.
- Resultado verificado: 109 pruebas aprobadas, 0 fallos, build correcto con 49 módulos transformados y `npm audit` sin vulnerabilidades detectadas.

## [1.1.0] - 2026-11-29

### Added

- Asistente opcional para README mediante Gemini y el SDK oficial `@google/genai`.
- Selector de modelos con descubrimiento dinámico mediante `ai.models.list()`, validación de `generateContent`, caché y modelo recomendado.
- Reintentos acotados y fallback automático para respuestas `503 UNAVAILABLE`.
- Salida IA estructurada y validada con Zod, con evaluación, evidencia, borrador editable y metadatos del modelo usado.
- Integración segura del borrador generado con el flujo existente de preview, diff, confirmación y escritura mediante Octokit.
- Review profesional de repositorios con Gemini en modo read-only, con score, fortalezas, hallazgos, prioridades y plan de mejora.
- Generación de prompts individuales y maestros para implementar recomendaciones con otras herramientas de IA.
- Clasificación explícita de archivos existentes y propuestos dentro de las recomendaciones del review.
- Advertencias de creación cuando GitHub acepta una configuración pero no la aplica finalmente.
- Workflow de integración continua para pruebas y build en `main` y `develop`.

### Changed

- Identidad visible y paquetes npm actualizados al nombre RepoPilot.
- Versiones de los paquetes raíz, cliente y servidor preparadas como `1.1.0`.
- README y guía de demostración reescritos para reflejar la arquitectura y funciones actuales.
- Requisitos de Node.js alineados con las dependencias actuales del proyecto.
- Flujo de creación estabilizado con polling continuo, actualización manual, estados de progreso y recuperación segura.
- Vista previa del creador mejorada con nombres legibles, chips, microcopy y jerarquía visual más clara.
- Navegación por hash corregida para Back/Forward y rutas inválidas.
- Permisos de escritura normalizados para repositorios con `push`, `admin` o `maintain`.
- Interfaz responsive reforzada para escritorio, tablet y móvil.
- Configuración de GitHub verificada después de aplicarse para evitar falsos positivos en el resultado final.

### Security

- Gemini API key permanece exclusivamente en el backend y nunca forma parte de las respuestas públicas.
- Catálogo cerrado de modelos y validación Zod para impedir modelos arbitrarios.
- Filtrado de rutas y patrones sensibles antes de construir contexto para Gemini.
- Límites estrictos de archivos y caracteres enviados al proveedor IA.
- Fallback restringido a errores recuperables; autenticación, permisos, cuota y validación no prueban modelos alternativos.
- Review profesional estrictamente read-only y sin operaciones de escritura sobre GitHub.
- Los prompts generados mantienen redacción de secretos y no incluyen credenciales.
- Las pruebas automatizadas usan mocks y no requieren credenciales ni llamadas reales a Gemini.

## [1.0.0]

### Added

- Primera versión estable de RepoPilot.
- Dashboard autenticado con métricas y Rate Limit.
- Listado, búsqueda, filtros y paginación de repositorios accesibles.
- Gestión básica de issues.
- Analizador determinista y flujo seguro de preview, diff y confirmación para escrituras.
- Explorador universal de repositorios públicos, usuarios y organizaciones mediante `/api/explore/search`, `/api/explore/:owner/:repo` y `/api/explore/:owner/:repo/:resource`.
- Creación avanzada de repositorios con vista previa, ejecución asincrónica, seguimiento por etapas y estados `running`, `completed`, `partial` y `failed`.
- Reanudación y recuperación de creaciones parciales sin repetir etapas ya confirmadas.
- Topics, plantillas RepoPilot, plantilla React + Vite, archivos opcionales, configuración de funciones GitHub y estrategias de merge.
- Cliente React + Vite y API local Express basada en Octokit.

### Security

- GitHub PAT almacenado exclusivamente en el backend.
- Escrituras protegidas mediante vista previa, confirmación y comprobación del estado vigente.

[1.2.0]: https://github.com/JuanEstebanLT/RepoPilot/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/JuanEstebanLT/RepoPilot/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/JuanEstebanLT/RepoPilot/tree/v1.0.0
