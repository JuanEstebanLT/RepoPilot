import { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api.js';
import { Icon } from './Icons.jsx';

const focusOptions = [
  ['general', 'General'], ['architecture', 'Arquitectura'], ['code-quality', 'Calidad de código'],
  ['security', 'Seguridad'], ['maintainability', 'Mantenibilidad'], ['backend', 'API / Backend'],
  ['frontend', 'Frontend'], ['devops', 'DevOps / CI'], ['documentation', 'Documentación'], ['performance', 'Rendimiento'],
];
const levelLabels = { excellent: 'Excelente', good: 'Bueno', acceptable: 'Aceptable', 'needs-improvement': 'Necesita mejoras', critical: 'Crítico' };
const categoryLabels = {
  architecture: 'Arquitectura', quality: 'Calidad', security: 'Seguridad', testing: 'Pruebas',
  documentation: 'Documentación', devops: 'DevOps', maintainability: 'Mantenibilidad',
  'developer-experience': 'Experiencia de desarrollo', performance: 'Rendimiento', backend: 'Backend', frontend: 'Frontend',
};
const priorityLabels = { P0: 'P0 · Crítico', P1: 'P1 · Alta', P2: 'P2 · Media', P3: 'P3 · Baja' };

function selectedPrompt(repository, findings) {
  const unique = (items) => [...new Set(items)];
  const existingFiles = unique(findings.flatMap((finding) => finding.implementation.existingFiles || finding.implementation.files.filter(({ status }) => status === 'existing').map(({ path }) => path)));
  const proposedFiles = unique(findings.flatMap((finding) => finding.implementation.proposedFiles || finding.implementation.files.filter(({ status }) => status === 'proposed').map(({ path }) => path)));
  const fileList = (title, files) => `${title}:\n${files.length ? files.map((path) => `- ${path}`).join('\n') : '- Ninguno identificado.'}`;
  const sections = findings.map((finding) => `## ${finding.priority} — ${finding.title}\n\n${finding.generatedPrompt}`);
  return `Trabaja en el repositorio ${repository}.\n\n${fileList('Archivos existentes', existingFiles)}\n\n${fileList('Archivos propuestos', proposedFiles)}\n\nImplementa únicamente las mejoras seleccionadas, conservando las restricciones y criterios de aceptación de cada bloque.\n\n${sections.join('\n\n')}`.slice(0, 20_000);
}

export function AiRepositoryReview({ provider, owner, repo, accessMode }) {
  const [options, setOptions] = useState({ language: 'es', detail: 'standard', focus: 'general', model: '', fallback: true });
  const [state, setState] = useState({ status: 'idle', data: null, error: '' });
  const [selected, setSelected] = useState([]);
  const [prompt, setPrompt] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!provider.loaded || options.model) return;
    const model = provider.models.some(({ id }) => id === provider.defaultModel) ? provider.defaultModel : (provider.models[0]?.id || '');
    setOptions((current) => ({ ...current, model }));
  }, [provider, options.model]);

  const modelLabel = (id) => provider.models.find((model) => model.id === id)?.label || id;
  const selectedFindings = useMemo(() => (state.data?.findings || []).filter(({ id }) => selected.includes(id)), [selected, state.data]);
  const run = async () => {
    setState((current) => ({ ...current, status: 'analyzing', error: '' })); setMessage('');
    try {
      const data = await api.aiRepositoryReview(owner, repo, options);
      setState({ status: 'completed', data, error: '' });
      setSelected(data.findings.filter(({ priority }) => ['P0', 'P1'].includes(priority)).map(({ id }) => id));
      setPrompt(data.generatedPrompt);
    } catch (error) { setState((current) => ({ ...current, status: 'error', error: error.message })); }
  };
  const toggleFinding = (id) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const composeSelected = () => {
    if (!selectedFindings.length) { setMessage('Seleccione al menos una recomendación.'); return; }
    setPrompt(selectedPrompt(`${owner}/${repo}`, selectedFindings)); setMessage('Prompt preparado con las recomendaciones seleccionadas.');
  };
  const copyPrompt = async () => {
    try { await navigator.clipboard.writeText(prompt); setMessage('Prompt copiado al portapapeles.'); }
    catch { setMessage('No fue posible copiar automáticamente. Seleccione el prompt manualmente.'); }
  };
  const data = state.data;
  const selectedModel = provider.models.find(({ id }) => id === options.model);
  return <section className="panel repository-review-panel">
    <div className="panel-heading"><div><span className="eyebrow">Review profesional</span><h2>Gemini</h2></div><span className={`badge ${provider.configured ? 'success' : ''}`}>{state.status === 'analyzing' ? 'Analizando' : state.status === 'completed' ? 'Completado' : provider.configured ? 'Solo lectura' : 'IA no configurada'}</span></div>
    <p className="muted">Obtenga una revisión técnica basada en archivos y metadatos reales. La IA no modifica el repositorio y analiza un contexto seleccionado, no necesariamente cada línea.</p>
    <p className="ai-privacy"><Icon name="alert" size={16}/>No se envían tokens, archivos de entorno ni credenciales. La revisión es orientativa: verifique cada recomendación antes de implementarla.</p>
    {accessMode === 'read-only' && <div className="notice readonly"><Icon name="alert"/><div><strong>Solo lectura</strong><span>El review y los prompts están disponibles, pero no se ofrece ninguna acción de escritura.</span></div></div>}
    {!provider.configured && provider.loaded && <p className="muted">Configure <code>GEMINI_API_KEY</code> únicamente en el backend para habilitar el review. El análisis determinista continúa disponible.</p>}
    <div className="review-controls">
      <label className="field"><span>Modelo de IA {selectedModel?.recommended && <em className="badge ai-recommended">Recomendado</em>}</span><select value={options.model} onChange={(event) => setOptions({ ...options, model: event.target.value })} disabled={!provider.models.length}>{provider.models.map((model) => <option value={model.id} key={model.id}>{model.label}</option>)}</select></label>
      <label className="field"><span>Enfoque</span><select value={options.focus} onChange={(event) => setOptions({ ...options, focus: event.target.value })}>{focusOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label className="field"><span>Idioma</span><select value={options.language} onChange={(event) => setOptions({ ...options, language: event.target.value })}><option value="es">Español</option><option value="en">Inglés</option></select></label>
      <label className="field"><span>Nivel de detalle</span><select value={options.detail} onChange={(event) => setOptions({ ...options, detail: event.target.value })}><option value="brief">Breve</option><option value="standard">Estándar</option><option value="detailed">Detallado</option></select></label>
      <label className="toggle-row ai-fallback"><input type="checkbox" checked={options.fallback} onChange={(event) => setOptions({ ...options, fallback: event.target.checked })}/><span>Fallback automático<small>Usar otro modelo compatible ante un 503.</small></span></label>
    </div>
    {!data && <button className="button primary" onClick={run} disabled={!provider.configured || !options.model || state.status === 'analyzing'}>{state.status === 'analyzing' ? 'Analizando proyecto…' : 'Analizar proyecto con IA'}</button>}
    {state.error && <p className="inline-error">{state.error}</p>}
    {data && <div className="review-results">
      <section className="review-assessment"><div className="review-score" style={{ '--score': `${data.overallAssessment.score * 3.6}deg` }}><strong>{data.overallAssessment.score}</strong><span>/ 100</span></div><div><span className="eyebrow">Evaluación general · orientativa</span><h3>{levelLabels[data.overallAssessment.level]}</h3><p>{data.overallAssessment.explanation}</p><p className="muted">{data.summary}</p></div></section>
      <section><h3>Fortalezas verificadas</h3><div className="review-strengths">{data.strengths.map((item) => <article key={item.title}><Icon name="check"/><div><strong>{item.title}</strong><p>{item.explanation}</p><small><b>Evidencia:</b> {item.evidence}</small></div></article>)}</div></section>
      <section><div className="review-section-heading"><div><h3>Hallazgos y recomendaciones</h3><p className="muted">Seleccione hallazgos para preparar un prompt maestro.</p></div><button className="button secondary" onClick={composeSelected} disabled={selectedFindings.length === 0}>Generar prompt de seleccionadas</button></div><div className="review-findings">{data.findings.map((finding) => <article className={`review-finding severity-${finding.severity}`} key={finding.id}><div className="review-finding-heading"><label><input type="checkbox" checked={selected.includes(finding.id)} onChange={() => toggleFinding(finding.id)}/><span className={`review-priority ${finding.priority.toLowerCase()}`}>{priorityLabels[finding.priority]}</span></label><span className="badge">{categoryLabels[finding.category]}</span></div><h3>{finding.title}</h3><p>{finding.explanation}</p><details><summary>Ver evidencia e implementación</summary><div className="review-details"><h4>Evidencia</h4><p>{finding.evidence}</p><h4>Recomendación</h4><p>{finding.recommendation}</p><h4>Cómo implementarlo</h4><ol>{finding.implementation.steps.map((item) => <li key={item}>{item}</li>)}</ol>{finding.implementation.files.length > 0 && <><h4>Archivos relacionados</h4><div className="summary-chips">{finding.implementation.files.map((file) => <span className="summary-chip" key={`${file.status}-${file.path}`}>{file.path} · {file.status === 'existing' ? 'existente' : 'propuesto'}</span>)}</div></>}{finding.implementation.example && <><h4>Ejemplo técnico · {finding.implementation.example.language}</h4><pre className="review-code">{finding.implementation.example.code}</pre></>}</div></details><button className="button secondary" onClick={() => { setPrompt(finding.generatedPrompt); setMessage(`Prompt preparado: ${finding.title}`); }}>Usar prompt individual</button></article>)}</div></section>
      <div className="review-columns"><section><h3>Prioridades</h3>{data.priorities.map((item) => <article className="review-list-item" key={`${item.priority}-${item.title}`}><span className={`review-priority ${item.priority.toLowerCase()}`}>{priorityLabels[item.priority]}</span><strong>{item.title}</strong><p>{item.reason}</p></article>)}</section><section><h3>Plan de mejora</h3>{data.implementationSuggestions.map((item) => <article className="review-list-item" key={item.title}><strong>{item.title}</strong><ol>{item.steps.map((step) => <li key={step}>{step}</li>)}</ol></article>)}</section></div>
      <section><h3>Información no determinada</h3>{data.missingInformation.length ? <ul className="review-missing">{data.missingInformation.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted">El modelo no reportó información adicional pendiente de verificar.</p>}</section>
      <section className="review-prompt"><div className="review-section-heading"><div><h3>Prompt de implementación</h3><p className="muted">Editable y preparado para otra IA de programación.</p></div><button className="button secondary" onClick={() => { setPrompt(data.generatedPrompt); setMessage('Prompt maestro restaurado.'); }}>Usar prompt maestro</button></div><textarea className="code-editor review-prompt-text" value={prompt} onChange={(event) => setPrompt(event.target.value)}/><div className="ai-actions"><button className="button secondary" onClick={copyPrompt} disabled={!prompt}>Copiar prompt</button><button className="button secondary" onClick={run} disabled={state.status === 'analyzing'}>{state.status === 'analyzing' ? 'Regenerando…' : 'Regenerar review'}</button></div></section>
      {message && <p className="notice review-message">{message}</p>}
      <div className="ai-model-result"><span>Modelo utilizado:</span><strong>{modelLabel(data.modelUsed)}</strong><span>· {data.contextLimits.selectedFiles} archivos técnicos seleccionados</span>{data.fallbackUsed && <p>Se utilizó fallback desde <strong>{modelLabel(data.modelRequested)}</strong>.</p>}</div>
    </div>}
  </section>;
}
