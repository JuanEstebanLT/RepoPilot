# RepoPilot

![Versión estable](https://img.shields.io/badge/estable-v1.1.0-2563eb)
![Próxima versión](https://img.shields.io/badge/pr%C3%B3xima-v1.2.0--unreleased-a78bfa)
![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111827)
![Pruebas](https://img.shields.io/badge/tests-109%20passing-22c55e)

Gestor, explorador, analizador y asistente inteligente para repositorios GitHub construido con React, Express, Octokit y Gemini.

RepoPilot combina análisis determinista, GitHub REST API, creación avanzada de repositorios, exploración pública y un asistente opcional para mejorar archivos README. Toda escritura en GitHub requiere un flujo revisable de vista previa, diferencia y confirmación.

> Proyecto académico para la actividad SENA ADSO **“Dominando la API de GitHub: Autenticación, Consumo y Buenas Prácticas”**.

## Estado de la versión

- `v1.1.0` es la versión estable publicada actualmente.
- `v1.2.0` es la próxima versión propuesta y todavía no ha sido publicada.
- Los cambios en preparación se documentan en [CHANGELOG.md](CHANGELOG.md).

## Capacidades principales

### Dashboard

- valida la autenticación con GitHub desde el backend;
- muestra usuario y avatar de la cuenta autenticada;
- presenta métricas de repositorios accesibles, públicos, privados e issues;
- consulta el Rate Limit real, su consumo y fecha de reinicio.

### Repositorios

- lista repositorios propios, de colaboración y de organizaciones accesibles;
- ofrece búsqueda, filtros de visibilidad, orden y paginación;
- muestra lenguaje, estrellas, forks, fecha de actualización y enlace oficial;
- mantiene las credenciales fuera del navegador.

### Explorador universal

Permite consultar repositorios públicos externos sin exigir que pertenezcan a la cuenta autenticada. Acepta referencias `owner/repo`, URLs completas, usuarios y organizaciones; además permite filtrar búsqueda por texto, lenguaje y topics.

Las rutas principales son:

```text
GET /api/explore/search
GET /api/explore/:owner/:repo
GET /api/explore/:owner/:repo/:resource
```

Cuando GitHub no concede permisos de escritura, RepoPilot conserva el repositorio en modo **solo lectura**.

### Analizador determinista

Consulta evidencia real del repositorio: metadatos, lenguajes, rama predeterminada, árbol Git, README, issues, ramas y commits. Detecta README, `.gitignore`, LICENSE, manifiestos de dependencias, documentación, workflows, tests y Docker cuando aparecen en la estructura examinada.

Sus recomendaciones se originan en reglas deterministas y explicables. Por ejemplo, puede señalar una descripción ausente, un README incompleto, la falta de `.gitignore` o la conveniencia de evaluar una licencia. No realiza análisis de vulnerabilidades ni afirma calidad de código.

El analizador determinista y el asistente IA son componentes diferentes: las recomendaciones base no dependen de Gemini.

### Creación avanzada de repositorios

El asistente de creación permite preparar y revisar:

- owner, nombre, descripción, homepage, visibilidad y topics;
- README personalizado;
- una o varias plantillas `.gitignore`;
- LICENSE únicamente cuando el usuario selecciona una licencia;
- Issues, Projects, Wiki y Discussions;
- merge commit, squash merge, rebase merge y eliminación de ramas fusionadas;
- GitHub Templates o plantillas pequeñas de RepoPilot;
- plantillas para React + Vite, Node.js + Express, Python, FastAPI, Android Kotlin y Java;
- archivos opcionales como `.env.example`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` y `SECURITY.md`.

La creación usa una vista previa que no escribe en GitHub. Tras la confirmación se ejecuta como un trabajo asincrónico por etapas y puede terminar en:

| Estado | Significado |
|---|---|
| `running` | Hay una etapa en ejecución o pendiente. |
| `completed` | GitHub confirmó todas las operaciones solicitadas. |
| `partial` | El repositorio existe, pero alguna configuración falló. |
| `failed` | GitHub no confirmó la creación del repositorio. |

Una ejecución `partial` conserva el repositorio y las etapas completadas. La interfaz puede reanudar sólo las operaciones pendientes; si el proceso local se perdió, la recuperación reconstruye el trabajo, valida el ID del repositorio y evita repetir operaciones ya aplicadas.

Después de aplicar configuraciones, RepoPilot contrasta los valores confirmados por GitHub. Si el repositorio fue creado pero alguna opción solicitada no quedó activa, el resultado termina como completado con observaciones y muestra advertencias específicas sin iniciar reintentos infinitos ni recrear el repositorio.

### Issues y escrituras seguras

- lista issues abiertos, cerrados o todos y excluye pull requests;
- consulta etiquetas y permite crear un issue tras confirmación;
- prepara cambios para README, `.gitignore` o descripción;
- obtiene el SHA vigente, muestra el diff y exige `confirmed: true`;
- vuelve a comprobar el estado antes de escribir y responde `409` si quedó obsoleto;
- ejecuta la operación final mediante Octokit y presenta el commit real.

## Asistente IA para README

Gemini es una función opcional ejecutada exclusivamente en el backend mediante `@google/genai`. Si no existe `GEMINI_API_KEY`, el resto de RepoPilot continúa funcionando.

### Descubrimiento y selección de modelos

RepoPilot consulta `ai.models.list()` y contrasta cada respuesta con un catálogo permitido. Sólo presenta modelos disponibles para la API key actual cuyo `supportedActions` incluya `generateContent`.

El catálogo contemplado es:

```text
gemini-3.8-flash
gemini-3.6-flash
gemini-3.5-flash-lite
gemini-3.1-flash-lite
```

La presencia en el catálogo no garantiza disponibilidad: la cuenta y el proveedor determinan qué opciones aparecen. `gemini-3.5-flash-lite` es el modelo recomendado para generar README. `GEMINI_MODEL` sólo se usa como selección inicial cuando el descubrimiento confirma que está disponible y es compatible.

La lista pública se conserva en memoria durante cinco minutos. La respuesta nunca incluye la API key, tokens, headers ni la respuesta completa del proveedor.

### Reintentos y fallback

Ante `503 UNAVAILABLE`, RepoPilot realiza como máximo dos intentos por modelo con un backoff corto. Si el fallback automático está activo, continúa con el siguiente modelo compatible disponible. No hace fallback ante `401`, `403`, credenciales inválidas, datos inválidos, errores de schema ni Rate Limit `429`.

Cada resultado indica:

```json
{
  "modelRequested": "gemini-3.8-flash",
  "modelUsed": "gemini-3.6-flash",
  "fallbackUsed": true
}
```

### Contexto, salida y seguridad

- envía únicamente metadatos verificables, estructura limitada, README y fragmentos de manifiestos técnicos permitidos;
- excluye rutas `.env`, credenciales, secretos, certificados y claves privadas;
- redacta patrones sensibles antes de formar el prompt;
- limita el contexto a 8 archivos técnicos, 10.000 caracteres por archivo, 20.000 del README y 60.000 en total;
- exige JSON estructurado y valida la respuesta con Zod;
- genera evaluación, sugerencias con evidencia, secciones recomendadas, información no determinada y un borrador editable;
- permite regenerar o copiar Markdown sin escribir automáticamente;
- mantiene repositorios externos en solo lectura;
- para repositorios propios, **Preparar cambio de README** reutiliza preview, diff, confirmación, control de SHA y Octokit.

Gemini nunca escribe directamente en GitHub.

## Review profesional con Gemini

El Review profesional es una herramienta independiente del analizador determinista y del asistente para README. Examina un contexto técnico seleccionado y devuelve una evaluación orientativa sin modificar archivos, issues, configuraciones ni otros recursos de GitHub.

El resultado estructurado incluye:

- puntuación general de `0` a `100`, acompañada de nivel y explicación;
- fortalezas respaldadas por evidencia;
- hallazgos clasificados por categoría, severidad y prioridad `P0`–`P3`;
- recomendación y pasos de implementación para cada hallazgo;
- separación entre archivos existentes confirmados y archivos nuevos propuestos;
- criterios de aceptación y validaciones específicas para el problema analizado;
- información que no pudo determinarse con el contexto disponible;
- prompts individuales, un prompt maestro y un prompt formado a partir de hallazgos seleccionados.

Los prompts se componen en Markdown mediante secciones deterministas para repositorio, objetivo, contexto, evidencia, archivos, pasos, restricciones, criterios de aceptación y pruebas. Pueden editarse y copiarse, pero nunca ejecutan cambios automáticamente.

### Precisión y límites del Review

RepoPilot analiza rutas HTTP de manera estática y conservadora. Normaliza puntuación, admite la ruta raíz `/`, ignora ejemplos presentes únicamente en comentarios o cadenas y puede resolver prefijos locales de routers cuando el montaje es inequívoco. Si una ruta tiene respuestas condicionales, prefijos desconocidos o evidencia insuficiente, evita combinar status y cuerpos incompatibles y solicita verificación.

También descarta ejemplos con aserciones constantes evidentes, como comparaciones entre literales que siempre pasan. Estas comprobaciones son heurísticas: no sustituyen un parser completo, una revisión humana ni la ejecución real de las pruebas.

El contexto del Review está limitado a 12 archivos, 8.000 caracteres por archivo, 80.000 caracteres totales, 500 entradas de árbol y profundidad 6. Se priorizan manifiestos, entrypoints, configuración, tests, CI y documentación. El código recuperado se trata como información no confiable, no se ejecuta y no puede reemplazar las instrucciones de seguridad del sistema.

## Configuración y experiencia de uso

La pantalla Configuración presenta por separado el estado de GitHub, la disponibilidad opcional de Gemini, el modelo predeterminado y los modelos compatibles descubiertos para la cuenta. La ausencia de Gemini no bloquea GitHub ni el análisis determinista.

La interfaz utiliza navegación por hash compatible con Atrás y Adelante, sidebar adaptable, estados de carga y error comprensibles y layouts responsive para escritorio, portátil, tablet y móvil. Los formularios, modales, tarjetas, resultados de creación, Issues y herramientas del Analizador conservan todas sus funciones al reorganizarse según el ancho disponible.

## Arquitectura

```text
Navegador
   │
   ▼
React + Vite
   │  /api
   ▼
Express
   ├── Validación Zod
   ├── Servicios de GitHub
   │      └── Octokit
   │             │
   │             ▼
   │        GitHub REST API
   │
   └── Servicios de IA
          └── @google/genai
                 │
                 ▼
               Gemini
```

El GitHub PAT y la Gemini API key sólo existen en el backend. Express escucha en `127.0.0.1`, restringe orígenes locales y exige una cabecera de cliente en las rutas protegidas. Zod valida parámetros, payloads y respuestas estructuradas. Los servicios separan análisis, creación, modelos IA, asistencia README y Review profesional; la IA produce contenido editable, mientras que todas las escrituras siguen pasando por los controles de RepoPilot y Octokit.

Este diseño es apropiado para uso local con una sola persona. Un despliegue público requiere OAuth o GitHub App, sesiones, autorización por usuario, HTTPS, CSRF, auditoría y almacenamiento seguro de secretos.

## Tecnologías

- React 19 y Vite 7;
- Node.js 22.12 o superior y Express 5;
- JavaScript ESM;
- Octokit 5 y GitHub REST API;
- `@google/genai` para la integración opcional con Gemini;
- Zod para entradas y respuestas estructuradas;
- Helmet, CORS y limitación local de solicitudes;
- `node:test` y Supertest;
- GitHub Actions para integración continua.

## Estructura principal

```text
RepoPilot/
├── .github/
│   └── workflows/
│       └── ci.yml
├── client/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/
│       ├── styles/
│       └── utils/
│           ├── aiReadme.js
│           ├── reviewPrompts.js
│           └── userMessages.js
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   ├── aiModels.js
│   │   │   └── gemini.js
│   │   └── services/
│   │       ├── aiErrorService.js
│   │       ├── aiModelService.js
│   │       ├── aiReadmeService.js
│   │       └── aiRepositoryReviewService.js
│   └── test/
├── docs/
│   └── GUIA_DEMOSTRACION.md
├── CHANGELOG.md
├── README.md
├── .env.example
└── package.json
```

## Requisitos y configuración

- Node.js 22.12 o una versión LTS posterior compatible;
- npm;
- cuenta de GitHub;
- PAT de acceso específico, con vencimiento y permisos mínimos;
- API key de Gemini sólo si se usará el asistente IA.

Instale dependencias y cree la configuración local:

```powershell
npm install
Copy-Item .env.example .env
```

Edite `.env` sin compartir sus valores:

```dotenv
GITHUB_TOKEN=github_pat_REEMPLACE_ESTE_VALOR
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

Nunca use variables `VITE_GITHUB_TOKEN` o `VITE_GEMINI_API_KEY`: cualquier variable `VITE_` queda disponible para el navegador.

### Permisos mínimos sugeridos

Seleccione sólo los repositorios necesarios y conceda permisos según la demostración:

| Operación | Permiso fino sugerido |
|---|---|
| Consultar metadatos | Metadata: read |
| Leer o actualizar archivos | Contents: read and write |
| Consultar o crear issues | Issues: read and write |
| Configurar o crear repositorios | Administration: read and write |

## Ejecución

Frontend y backend juntos:

```powershell
npm run dev
```

Abra `http://127.0.0.1:5173` o `http://localhost:5173`.

Procesos separados:

```powershell
npm run dev -w server
npm run dev -w client
```

Build del frontend:

```powershell
npm run build
npm run preview -w client
```

## API local

La fuente de verdad es [`server/src/routes/api.js`](server/src/routes/api.js).

| Método | Ruta | Propósito | Escritura |
|---|---|---|---|
| GET | `/api/health` | Salud y presencia de configuración. | No |
| GET | `/api/auth/status` | Usuario autenticado, scopes informados y Rate Limit. | No |
| GET | `/api/ai/status` | Estado seguro del proveedor IA. | No |
| GET | `/api/ai/models` | Modelos Gemini disponibles y compatibles. | No |
| GET | `/api/dashboard` | Métricas del usuario y repositorios. | No |
| GET | `/api/repositories` | Listado filtrado y paginado. | No |
| POST | `/api/repositories/preview` | Vista previa de creación avanzada. | No |
| POST | `/api/repositories` | Inicia una creación confirmada. | Sí |
| POST | `/api/repository-creations/recover` | Recupera una creación parcial conocida. | Sí |
| GET | `/api/repository-creations/:creationId` | Consulta etapas y estado del trabajo. | No |
| POST | `/api/repository-creations/:creationId/resume` | Reanuda etapas pendientes. | Sí |
| GET | `/api/explore/search` | Busca repositorios, usuarios u organizaciones. | No |
| GET | `/api/explore/:owner/:repo` | Consulta un repositorio público. | No |
| GET | `/api/explore/:owner/:repo/:resource` | Consulta recursos públicos permitidos. | No |
| GET | `/api/repositories/:owner/:repo/issues` | Lista issues y excluye pull requests. | No |
| GET | `/api/repositories/:owner/:repo/labels` | Lista etiquetas disponibles. | No |
| POST | `/api/repositories/:owner/:repo/issues` | Crea un issue confirmado. | Sí |
| GET | `/api/repositories/:owner/:repo/analysis` | Ejecuta análisis determinista. | No |
| POST | `/api/repositories/:owner/:repo/ai/readme` | Genera asistencia IA estructurada. | No |
| POST | `/api/repositories/:owner/:repo/ai/review` | Genera un Review profesional estructurado y de solo lectura. | No |
| GET | `/api/repositories/:owner/:repo/templates` | Obtiene plantillas deterministas. | No |
| POST | `/api/actions/preview` | Prepara una propuesta temporal y su diff. | No |
| POST | `/api/actions/execute` | Ejecuta una propuesta confirmada y vigente. | Sí |

## Seguridad

- `.env` y sus variantes están ignorados por Git;
- PAT y Gemini API key nunca se serializan ni retornan al frontend;
- los errores externos se normalizan sin reenviar objetos completos del proveedor;
- Zod limita nombres, enums, tamaños, estados y modelos de IA;
- el catálogo impide solicitar modelos arbitrarios;
- los contextos IA excluyen archivos sensibles, redactan patrones confidenciales y aplican límites explícitos;
- el Review profesional es de solo lectura, no ejecuta código recuperado y trata su contenido como información no confiable;
- las respuestas de Gemini se reciben como JSON estructurado y se validan mediante Zod;
- CORS, Helmet, loopback y la cabecera local reducen exposición accidental;
- las vistas previas expiran y son de un solo uso;
- las escrituras exigen confirmación y controles de concurrencia;
- las pruebas de CI usan mocks y no realizan llamadas reales a Gemini ni requieren secretos.

## Pruebas y CI

```powershell
npm test
npm run build
```

La suite cubre configuración de IA, ausencia de exposición de API keys, descubrimiento y filtrado de modelos por `generateContent`, Zod, rechazo de modelos arbitrarios, errores `401`, `403`, `429`, timeout y `503`, retry, fallback, filtrado de secretos, repositorios read-only y flujo seguro del README.

También cubre el Review profesional, composición de prompts, archivos existentes y propuestos, criterios específicos, endpoints confirmados y ambiguos, prefijos de router, detección de pruebas triviales y fallbacks seguros de mensajes. Se mantienen pruebas para analizador determinista, permisos, creación avanzada, advertencias, estados parciales, recuperación, reanudación, plantillas, exploración universal, validaciones HTTP y control de escrituras.

El workflow `CI` se ejecuta para `push` y `pull_request` sobre `main` y `develop`, instala dependencias con `npm ci`, ejecuta las pruebas y construye el frontend sin secretos.

## Resultados verificados

| Comprobación | Resultado observado |
|---|---|
| `npm test` | 109 tests, 109 pass, 0 fail. |
| `npm run build` | Correcto; Vite transformó 49 módulos. |
| `npm audit` | 0 vulnerabilidades detectadas. |
| Gemini `gemini-3.5-flash-lite` | Generación estructurada válida. |
| Gemini `gemini-3.8-flash` | `503` temporal, fallback automático a `gemini-3.6-flash` y generación válida. |
| Protección de secretos | PAT y API key ausentes de respuestas públicas y contexto del modelo. |
| Integración GitHub | Dashboard, exploración, permisos y flujos se prueban con clientes controlados; las escrituras reales requieren autorización del propietario. |

La prueba real de Gemini refleja una observación puntual, no una garantía futura de disponibilidad.

## Demostración

La guía paso a paso está en [docs/GUIA_DEMOSTRACION.md](docs/GUIA_DEMOSTRACION.md). Separa consultas y escrituras, incluye exploración pública, creación por etapas, recuperación y asistente IA, y evita mostrar credenciales.

## Alcance y limitaciones

RepoPilot es una aplicación local de una sola persona, sin base de datos ni OAuth. Las propuestas de IA pueden contener errores y deben revisarse. El análisis estático de endpoints es conservador y heurístico; rutas dinámicas, montajes entre archivos y respuestas complejas pueden requerir comprobación manual.

La gestión avanzada de foco y cierre mediante teclado en modales, así como una infraestructura de pruebas automatizadas frontend, permanecen como mejoras futuras. El sistema no crea una licencia para este repositorio automáticamente: la distribución legal del proyecto sigue pendiente de decisión del propietario.

## Referencias oficiales

- [GitHub REST API](https://docs.github.com/en/rest)
- [GitHub REST API: repositorios](https://docs.github.com/en/rest/repos/repos)
- [GitHub REST API: contenidos](https://docs.github.com/en/rest/repos/contents)
- [GitHub REST API: issues](https://docs.github.com/en/rest/issues/issues)
- [Octokit.js](https://github.com/octokit/octokit.js)
- [Google Gemini API](https://ai.google.dev/gemini-api/docs)
- [Google Gen AI JavaScript SDK](https://github.com/googleapis/js-genai)
- [Node.js](https://nodejs.org/docs/latest/api/)
- [Express](https://expressjs.com/en/5x/api.html)
- [React](https://react.dev/)
- [Vite](https://vite.dev/guide/)
