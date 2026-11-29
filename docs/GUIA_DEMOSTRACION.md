# Guía de demostración de RepoPilot

Esta guía presenta las funciones de RepoPilot sin mezclar consultas con escrituras. Use una cuenta propia, un repositorio de prueba y credenciales de alcance mínimo. Nunca muestre `.env`, tokens, API keys ni cabeceras de autorización.

## Preparación segura

1. Cree un PAT de acceso específico con vencimiento corto.
2. Limítelo al repositorio de prueba cuando GitHub lo permita.
3. Conceda `Metadata: read`, `Contents: read and write`, `Issues: read and write` y, sólo si demostrará creación o configuración, `Administration: read and write`.
4. Configure `GEMINI_API_KEY` únicamente si demostrará el asistente IA.
5. Copie `.env.example` como `.env` y escriba los valores sin compartirlos.
6. Compruebe que `git status` no muestre `.env`.
7. Ejecute:

```powershell
npm install
npm test
npm run build
npm run dev
```

8. Abra `http://localhost:5173`.

## 1. Autenticación y Dashboard

1. Muestre el estado “GitHub conectado”, el usuario y el avatar.
2. Revise métricas de repositorios accesibles, públicos, privados e issues.
3. Muestre límite, solicitudes restantes, utilizadas y fecha de reinicio.
4. Explique que los valores proceden de GitHub REST API y no de constantes locales.
5. Abra Configuración y compruebe que sólo informa si las credenciales están configuradas; nunca muestra sus valores.

Como evidencia negativa opcional puede explicar el comportamiento sin retirar credenciales durante la exposición: el backend normaliza errores `401`, `403`, `404`, `409`, `422` y `429` sin devolver el objeto completo del proveedor.

## 2. Repositorios accesibles

1. Abra **Mis repositorios**.
2. Busque el repositorio de prueba.
3. Cambie filtros de visibilidad, orden y página.
4. Abra el enlace de GitHub y compare descripción, visibilidad, lenguaje, estrellas, forks y actualización.
5. Explique que el listado incluye repositorios propios y otros accesibles según los permisos del token.

## 3. Explorador universal

1. Abra **Explorar GitHub**.
2. Busque un repositorio público externo que no pertenezca a la cuenta, por ejemplo `octokit/octokit.js`.
3. Pruebe una referencia `owner/repo` y una URL completa de GitHub.
4. Revise metadatos, lenguajes y recursos disponibles.
5. Use **Analizar** y confirme que el repositorio aparece en modo **solo lectura** si GitHub no concede permiso de escritura.
6. Aclare que explorar o analizar no convierte el repositorio en propio ni habilita escrituras.

Las rutas que respaldan esta demostración son:

```text
GET /api/explore/search
GET /api/explore/:owner/:repo
GET /api/explore/:owner/:repo/:resource
```

## 4. Issues

1. Abra **Gestión de issues** y seleccione el repositorio de prueba.
2. Consulte abiertos, cerrados y todos.
3. Abra un issue en GitHub y compare título, autor, fecha y etiquetas.
4. Señale que los pull requests se excluyen explícitamente.
5. Si demostrará escritura, prepare un issue, revise el segundo paso de confirmación y cancele una primera vez.

## 5. Creación avanzada: vista previa

Realice esta sección sólo si el token y la política de la cuenta permiten crear repositorios.

1. Abra **Crear repositorio**.
2. Defina un nombre único, descripción, visibilidad, homepage y topics.
3. Configure README, una o más plantillas `.gitignore` y, si corresponde, una licencia seleccionada conscientemente.
4. Revise Issues, Projects, Wiki y Discussions.
5. Revise las estrategias de merge y la eliminación de ramas fusionadas.
6. Seleccione una plantilla RepoPilot, por ejemplo **React + Vite**, o continúe sin plantilla.
7. Genere la vista previa.
8. Muestre el resumen de archivos y configuración.
9. Regrese a un paso anterior o cancele para demostrar que la vista previa no crea nada.

No seleccione una licencia únicamente para completar la demostración: es una decisión del propietario.

## 6. Creación avanzada: etapas

1. Genere nuevamente la vista previa y confirme la creación sólo si está autorizado.
2. Observe la transición inicial a `running`.
3. Muestre las etapas de repositorio, settings, topics, plantilla, README, `.gitignore`, licencia, archivos opcionales, Discussions y merge.
4. Espere `completed` y abra el repositorio devuelto.
5. Compare topics, archivos y configuración con lo solicitado.

Los estados finales tienen significado verificable:

- `completed`: todas las operaciones solicitadas fueron confirmadas;
- `partial`: el repositorio existe, pero una etapa de configuración falló;
- `failed`: GitHub no confirmó la creación del repositorio.

## 7. Recuperación y reanudación

No es necesario provocar un fallo real durante una presentación.

Explique conceptualmente:

```text
repositorio creado
→ etapa posterior rechazada
→ estado partial
→ etapas completadas se conservan
→ Reanudar configuración
→ sólo se ejecutan etapas pendientes
```

Si ya existe una evidencia controlada de estado `partial`, muestre el botón **Reanudar configuración**. RepoPilot guarda localmente los datos necesarios, puede reconstruir el trabajo mediante el ID real del repositorio y verifica qué operaciones ya coinciden antes de continuar.

No cambie permisos, elimine repositorios ni fuerce errores destructivos sólo para demostrar recuperación.

## 8. Analizador determinista

1. Abra **Analizador**, seleccione un repositorio y pulse **Analizar repositorio**.
2. Muestre rama, lenguajes, archivos, dependencias, documentación, workflows, ramas, commits e issues.
3. Compare en GitHub README, `.gitignore`, LICENSE y `.github/workflows`.
4. Use un repositorio que omita deliberadamente algún elemento y revise la recomendación correspondiente.
5. Aclare que estas tarjetas se producen mediante reglas deterministas, no mediante IA.
6. Si aparece **Preparar acción**, genere la vista previa y muestre el diff; cancele para probar que analizar no escribe.

## 9. Asistente IA para README

1. Analice un repositorio.
2. Abra **Asistente IA para README** dentro del resultado.
3. Espere la carga de modelos disponibles para la API key actual.
4. Seleccione un modelo Gemini, idioma, nivel de detalle y orientación.
5. Mantenga o desactive **Fallback automático** según lo que quiera explicar.
6. Pulse **Analizar README con IA**.
7. Revise la evaluación, resumen, sugerencias con evidencia, secciones recomendadas e información no determinada.
8. Revise y edite el borrador de README.
9. Pulse **Regenerar** para demostrar que la generación no escribe en GitHub.
10. Pulse **Copiar Markdown** y compruebe el portapapeles sin publicar el contenido automáticamente.

Para un repositorio público externo, la experiencia permanece en **solo lectura**. Para un repositorio propio con permisos aparece **Preparar cambio de README**, que todavía requiere preview, diff y confirmación.

La IA nunca escribe automáticamente en GitHub.

## 10. Fallback de Gemini

No es obligatorio ni recomendable provocar un `503` durante la exposición. Explique el flujo implementado:

```text
modelo solicitado
→ intento 1
→ 503 UNAVAILABLE
→ retry corto
→ segundo 503
→ fallback habilitado
→ siguiente modelo disponible y compatible
```

La interfaz informa el modelo solicitado, el modelo usado y si hubo fallback. Errores `401`, `403`, credenciales inválidas, schemas inválidos o solicitudes inválidas no activan fallback.

## 11. Escritura autorizada de README

Realice esta sección sólo en un repositorio propio de prueba.

1. Genere o edite un borrador.
2. Pulse **Preparar cambio de README**.
3. Revise repositorio, rama, permiso, mensaje y diff.
4. Cancele una primera vez para demostrar que preparar no escribe.
5. Repita, confirme y anote el SHA devuelto.
6. Abra GitHub, localice el commit y compare el contenido.
7. Vuelva a analizar para comprobar el estado actualizado.

Explique que el backend vuelve a consultar el SHA antes de escribir y rechaza una vista previa obsoleta con `409`.

## Evidencias recomendadas

- terminal sin credenciales visibles;
- salida de `npm test` y `npm run build`;
- Dashboard autenticado y Rate Limit;
- búsqueda y comparación con GitHub;
- repositorio público externo en solo lectura;
- vista previa de creación avanzada;
- progreso por etapas y resultado confirmado;
- análisis determinista con evidencia;
- selector de modelos y resultado IA editable;
- diff antes de cualquier escritura;
- SHA final y commit abierto en GitHub.

## Cierre

1. Detenga los procesos con `Ctrl+C`.
2. Compruebe nuevamente que `.env` no está versionado.
3. Si el PAT o la API key se crearon sólo para la actividad, revóquelos.
4. No incluya `.env`, capturas de secretos ni cabeceras `Authorization` en la entrega.
