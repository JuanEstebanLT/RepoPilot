# Changelog

Este archivo registra cambios relevantes de RepoPilot. La estructura sigue los principios de Keep a Changelog y el proyecto usa Semantic Versioning.

## [1.1.0] - Unreleased

### Added

- Asistente opcional para README mediante Gemini y el SDK oficial `@google/genai`.
- Selector de modelos con descubrimiento dinámico, validación de `generateContent`, caché y modelo recomendado.
- Reintentos acotados y fallback automático para respuestas `503 UNAVAILABLE`.
- Salida IA estructurada con evaluación, evidencia, borrador editable y metadatos del modelo usado.
- Explorador universal de repositorios públicos, usuarios, organizaciones y recursos asociados.
- Creación avanzada de repositorios con vista previa, ejecución asincrónica, seguimiento por etapas y estados `running`, `completed`, `partial` y `failed`.
- Reanudación y recuperación de creaciones parciales sin repetir etapas ya confirmadas.
- Topics, plantillas RepoPilot, plantilla React + Vite, archivos opcionales, configuración de funciones GitHub y estrategias de merge.
- Workflow de integración continua para pruebas y build en `main` y `develop`.

### Changed

- Identidad visible y paquetes npm actualizados al nombre RepoPilot.
- Versiones de los paquetes raíz, cliente y servidor preparadas como `1.1.0`.
- README y guía de demostración reescritos para reflejar la arquitectura y funciones actuales.
- Requisitos de Node.js alineados con las dependencias actuales del proyecto.

### Security

- GitHub PAT y Gemini API key permanecen exclusivamente en el backend.
- Catálogo cerrado de modelos y validación Zod para impedir modelos arbitrarios.
- Filtrado de rutas y patrones sensibles antes de construir contexto para Gemini.
- Límites estrictos de archivos y caracteres enviados al proveedor IA.
- Fallback restringido a errores recuperables; autenticación, permisos, cuota y validación no prueban modelos alternativos.
- Las pruebas automatizadas usan mocks y no requieren credenciales ni llamadas reales a Gemini.

## [1.0.0]

### Added

- Primera versión estable de RepoPilot.
- Dashboard autenticado con métricas y Rate Limit.
- Listado, búsqueda, filtros y paginación de repositorios accesibles.
- Gestión básica de issues.
- Analizador determinista y flujo seguro de preview, diff y confirmación para escrituras.
- Cliente React + Vite y API local Express basada en Octokit.

[1.1.0]: https://github.com/JuanEstebanLT/RepoPilot/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/JuanEstebanLT/RepoPilot/releases/tag/v1.0.0
