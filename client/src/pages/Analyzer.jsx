import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { PageHeader, Loading, ErrorPanel } from '../components/Feedback.jsx';
import { RepositorySelector } from '../components/RepositorySelector.jsx';
import { Modal } from '../components/Modal.jsx';
import { Icon } from '../components/Icons.jsx';
import { buildReadmePreviewPayload } from '../utils/aiReadme.js';
import { AiRepositoryReview } from '../components/AiRepositoryReview.jsx';
import { userMessage } from '../utils/userMessages.js';

function AiReadmeAssistant({ provider, state, options, setOptions, draft, setDraft, onGenerate, onCopy, onPrepare, canWrite, busy }) {
  const statusLabel = !provider.loaded ? 'Comprobando' : !provider.configured ? 'No configurada' : state.status === 'analyzing' ? 'En proceso' : state.status === 'completed' ? 'Completado' : state.status === 'error' ? 'Requiere atención' : 'Disponible';
  const selectedModel = provider.models?.find(({ id }) => id === options.model);
  const modelLabel = (modelId) => provider.models?.find(({ id }) => id === modelId)?.label || modelId;
  return <section className="panel ai-readme-panel">
    <div className="panel-heading"><div><span className="eyebrow">Documentación con IA</span><h2>Asistente para README</h2></div><span className={`badge ${provider.configured ? 'success' : ''}`}>{statusLabel}</span></div>
    {!provider.configured && provider.loaded && <p className="muted">La inteligencia artificial no está configurada. El analizador determinista sigue disponible y funciona de manera independiente.</p>}
    {provider.configured && provider.loaded && !provider.models?.length && <p className="inline-error">No hay modelos compatibles con generación de contenido disponibles para esta cuenta.</p>}
    <div className="ai-model-controls">
      <label className="field"><span>Modelo de IA {selectedModel?.recommended && <em className="badge ai-recommended">Recomendado</em>}</span><select value={options.model} onChange={(event) => setOptions({ ...options, model: event.target.value })} disabled={!provider.models?.length}>{provider.models?.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select>{selectedModel && <small className="ai-model-description">{selectedModel.description}</small>}</label>
      <label className="toggle-row ai-fallback"><input type="checkbox" checked={options.fallback} onChange={(event) => setOptions({ ...options, fallback: event.target.checked })}/><span>Alternativa automática<small>Usar otro modelo compatible si el elegido no está disponible temporalmente.</small></span></label>
    </div>
    <div className="ai-options"><label className="field"><span>Idioma</span><select value={options.language} onChange={(event) => setOptions({ ...options, language: event.target.value })}><option value="es">Español</option><option value="en">Inglés</option></select></label><label className="field"><span>Nivel de detalle</span><select value={options.detail} onChange={(event) => setOptions({ ...options, detail: event.target.value })}><option value="brief">Breve</option><option value="standard">Estándar</option><option value="detailed">Detallado</option></select></label><label className="field"><span>Orientación</span><select value={options.orientation} onChange={(event) => setOptions({ ...options, orientation: event.target.value })}><option value="academic">Académica</option><option value="professional">Profesional</option><option value="open-source">Open Source</option><option value="technical">Documentación técnica</option></select></label></div>
    {!state.data && <button className="button primary" onClick={onGenerate} disabled={!provider.configured || !options.model || busy || state.status === 'analyzing'}>{state.status === 'analyzing' ? 'Analizando…' : 'Analizar README con IA'}</button>}
    {state.error && <div className="inline-error" role="alert"><strong>No pudimos completar el análisis del README.</strong><span>{state.error}</span></div>}
    {state.data && <div className="ai-results">
      <div className="ai-assessment"><span className="eyebrow">Evaluación del README</span><h3>{state.data.qualityAssessment.level}</h3><p>{state.data.qualityAssessment.explanation}</p><p className="muted">{state.data.summary}</p></div>
      <div><h3>Sugerencias</h3><div className="ai-suggestions">{state.data.suggestions.map((item, index) => <article key={`${item.section}-${index}`}><span className={`ai-priority ${item.priority}`}>{item.priority}</span><h3>{item.section}</h3><p>{item.reason}</p><small><strong>Evidencia:</strong> {item.evidence}</small></article>)}</div></div>
      <div className="ai-columns"><div><h3>Secciones recomendadas</h3><ul>{state.data.recommendedSections.map((item) => <li key={item.title}><strong>{item.title}</strong><span>{item.reason}</span></li>)}</ul></div><div><h3>Información no determinada</h3>{state.data.missingInformation.length ? <ul>{state.data.missingInformation.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted">Gemini no reportó información faltante.</p>}</div></div>
      <div className="ai-model-result"><span>Modelo utilizado:</span><strong>{modelLabel(state.data.modelUsed)}</strong>{state.data.fallbackUsed && <p><strong>{modelLabel(state.data.modelRequested)}</strong> no estaba disponible temporalmente.<br/>RepoPilot utilizó <strong>{modelLabel(state.data.modelUsed)}</strong>.</p>}</div>
      <label className="field"><span>README propuesto</span><textarea className="code-editor ai-draft" value={draft} onChange={(event) => setDraft(event.target.value)}/></label>
      <div className="ai-actions"><button className="button secondary" onClick={onCopy}>Copiar Markdown</button><button className="button secondary" onClick={onGenerate} disabled={busy || state.status === 'analyzing'}>Regenerar</button>{canWrite && <button className="button primary" onClick={onPrepare} disabled={!draft.trim() || busy}>Preparar cambio de README</button>}</div>
    </div>}
  </section>;
}

export function Analyzer({ initialRepo = '' }) {
  const [selected, setSelected] = useState(initialRepo); const [state, setState] = useState({ loading: false, data: null, error: null });
  const [editor, setEditor] = useState(null); const [preview, setPreview] = useState(null); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const [aiProvider, setAiProvider] = useState({ loaded: false, configured: false, defaultModel: '', models: [] });
  const [aiOptions, setAiOptions] = useState({ language: 'es', detail: 'standard', orientation: 'professional', model: '', fallback: true });
  const [aiState, setAiState] = useState({ status: 'idle', data: null, error: '' });
  const [aiDraft, setAiDraft] = useState('');
  useEffect(() => { api.aiModels().then((data) => { setAiProvider({ loaded: true, ...data }); setAiOptions((current) => ({ ...current, model: data.models.some(({ id }) => id === data.defaultModel) ? data.defaultModel : (data.models[0]?.id || '') })); }).catch(() => setAiProvider({ loaded: true, configured: false, defaultModel: '', models: [] })); }, []);
  const normalized = selected.trim().replace(/^https?:\/\/(?:www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/\/$/, '');
  const parts = normalized.split('/');
  const analyze = () => { if (parts.length !== 2) return; setAiState({ status: 'idle', data: null, error: '' }); setAiDraft(''); setState({ loading: true, data: null, error: null }); api.analyze(...parts).then((data) => setState({ loading: false, data, error: null })).catch((error) => setState({ loading: false, data: null, error })); };
  const openAction = async (recommendation) => {
    if (!recommendation.action) return;
    if (!state.data?.access?.canWrite) { setMessage('Modo solo lectura: GitHub no informó permisos de escritura para este repositorio.'); return; }
    if (recommendation.action === 'create_issue') { setMessage('Use el módulo Gestión de issues para crear una tarea con confirmación.'); return; }
    setBusy(true); try { const templates = await api.templates(...parts); const isDescription = recommendation.action === 'update_description'; let content = isDescription ? '' : recommendation.action === 'upsert_readme' ? (state.data.readme.content || templates.readme) : templates.gitignore; setEditor({ action: recommendation.action, title: recommendation.title, content, isDescription }); } catch (error) { setMessage(userMessage(error, 'github')); } finally { setBusy(false); }
  };
  const makePreview = async () => { setBusy(true); setMessage(''); try { const payload = { owner: parts[0], repo: parts[1], action: editor.action, ...(editor.isDescription ? { description: editor.content } : { content: editor.content }) }; setPreview(await api.preview(payload)); setEditor(null); } catch (error) { setMessage(userMessage(error, 'github')); } finally { setBusy(false); } };
  const execute = async () => { setBusy(true); try { const result = await api.execute(preview.previewId); setMessage(`Cambio aplicado y verificado${result.commitSha ? ` · commit ${result.commitSha.slice(0, 7)}` : ''}.`); setPreview(null); analyze(); } catch (error) { setMessage(userMessage(error, 'github')); } finally { setBusy(false); } };
  const runAi = async () => {
    setAiState((current) => ({ ...current, status: 'analyzing', error: '' }));
    try { const result = await api.aiReadme(...parts, aiOptions); setAiDraft(result.readmeDraft); setAiState({ status: 'completed', data: result, error: '' }); }
    catch (error) { setAiState((current) => ({ ...current, status: 'error', error: userMessage(error, 'ai') })); }
  };
  const copyAiDraft = async () => { try { await navigator.clipboard.writeText(aiDraft); setMessage('README propuesto copiado al portapapeles.'); } catch { setMessage('No fue posible copiar automáticamente. Seleccione el contenido manualmente.'); } };
  const prepareAiReadme = async () => {
    if (!data?.access?.canWrite) return;
    setBusy(true); setMessage('');
    try { setPreview(await api.preview(buildReadmePreviewPayload(parts[0], parts[1], aiDraft))); }
    catch (error) { setMessage(userMessage(error, 'github')); }
    finally { setBusy(false); }
  };
  const data = state.data;
  return <>
    <PageHeader eyebrow="Analiza y mejora" title="Analizador de repositorios" description="Comprueba hechos verificables del proyecto y, si lo deseas, complementa el resultado con herramientas de inteligencia artificial."/>
    <section className="panel analyzer-start"><RepositorySelector value={selected} onChange={(value) => { setSelected(value); setState({ loading: false, data: null, error: null }); setAiState({ status: 'idle', data: null, error: '' }); setAiDraft(''); }}/><button className="button primary" disabled={!selected || state.loading} onClick={analyze}><Icon name="scan"/>{state.loading ? 'Analizando…' : 'Analizar repositorio'}</button></section>
    {message && <div className="notice"><Icon name="check"/><span>{message}</span></div>}
    {state.loading && <Loading label="Leyendo estructura, metadatos, issues y configuración…"/>}
    {state.error && <ErrorPanel context="github" error={state.error} retry={analyze}/>}
    {data && <div className="analysis-layout">
      <section className="analysis-main"><div className="panel repo-summary"><div><span className={`badge ${data.repository.private ? 'private' : ''}`}>{data.repository.private ? 'Privado' : 'Público'}</span><h2>{data.repository.fullName}</h2><p>{data.repository.description || 'Sin descripción'}</p></div><a className="button secondary" href={data.repository.htmlUrl} target="_blank" rel="noreferrer">Abrir en GitHub<Icon name="external" size={16}/></a></div>
      {data.mode === 'read-only' && <div className="notice readonly"><Icon name="alert"/><div><strong>Modo solo lectura</strong><span>Puede analizar y consultar datos públicos. Las recomendaciones que escriben en GitHub están bloqueadas.</span></div></div>}
      <AiReadmeAssistant provider={aiProvider} state={aiState} options={aiOptions} setOptions={setAiOptions} draft={aiDraft} setDraft={setAiDraft} onGenerate={runAi} onCopy={copyAiDraft} onPrepare={prepareAiReadme} canWrite={data.access.canWrite} busy={busy}/>
      <AiRepositoryReview key={data.repository.fullName} provider={aiProvider} owner={parts[0]} repo={parts[1]} accessMode={data.mode}/>
      <div className="analysis-cards">{[
        ['README', data.files.hasReadme], ['.gitignore', data.files.hasGitignore], ['LICENSE', data.files.hasLicense], ['Workflows', data.files.workflows.length > 0],
      ].map(([label, present]) => <div className="check-card" key={label}><span className={present ? 'ok' : 'missing'}><Icon name={present ? 'check' : 'alert'} size={16}/>{present ? 'Detectado' : 'No detectado'}</span><strong>{label}</strong></div>)}</div>
      <section className="panel analysis-facts-panel"><div className="panel-heading"><div><span className="eyebrow">Estructura consultada</span><h2>Hallazgos</h2></div></div><dl className="analysis-fact-grid"><div className="analysis-fact"><dt>Rama predeterminada</dt><dd>{data.repository.defaultBranch}</dd></div><div className="analysis-fact"><dt>Lenguaje principal</dt><dd>{data.repository.language || 'No determinado'}</dd></div><div className="analysis-fact"><dt>Lenguajes</dt><dd>{Object.keys(data.languages).join(', ') || 'Sin datos'}</dd></div><div className="analysis-fact"><dt>Archivos encontrados</dt><dd>{data.files.total}{data.files.truncated ? ' (vista parcial)' : ''}</dd></div><div className="analysis-fact"><dt>Dependencias</dt><dd>{data.files.dependencyFiles.join(', ') || 'No detectadas'}</dd></div><div className="analysis-fact"><dt>Documentación</dt><dd>{data.files.documentation.length} archivo(s)</dd></div><div className="analysis-fact"><dt>Issues</dt><dd>{data.issues.open} abiertos · {data.issues.closed} cerrados</dd></div><div className="analysis-fact"><dt>Ramas consultadas</dt><dd>{data.branches.map((branch) => branch.name).join(', ')}</dd></div></dl></section>
      <section className="panel analysis-commits-panel"><div className="panel-heading"><div><span className="eyebrow">Actividad</span><h2>Últimos commits</h2></div></div><div className="commit-list analyzer-commits">{data.commits.map((commit) => <a key={commit.sha} href={commit.htmlUrl} target="_blank" rel="noreferrer"><span className="commit-primary"><strong className="commit-message">{commit.message.split('\n')[0]}</strong><code>{commit.sha.slice(0, 7)}</code></span><span className="commit-secondary"><span className="commit-author">Autor: {commit.author}</span><time dateTime={commit.date}>{new Date(commit.date).toLocaleDateString('es-CO')}</time></span></a>)}</div></section>
      </section>
      <aside className="recommendations"><div className="section-title"><span className="eyebrow">Acciones sugeridas</span><h2>¿Qué deseas hacer?</h2></div>{data.recommendations.length ? data.recommendations.map((item) => <article className="recommendation" key={item.id}><span className={`severity ${item.severity}`}>{item.severity}</span><h3>{item.title}</h3><p>{item.reason}</p><dl><div><dt>Afecta</dt><dd>{item.affectedFiles.join(', ')}</dd></div><div><dt>Permiso</dt><dd>{item.permission}</dd></div></dl>{item.action && <button className="button secondary full-button" onClick={() => openAction(item)} disabled={busy || !data.access.canWrite}>{data.access.canWrite ? 'Preparar acción' : 'Solo lectura'}</button>}</article>) : <div className="recommendation"><Icon name="check"/><h3>Sin recomendaciones</h3><p>Las reglas implementadas no detectaron elementos ausentes.</p></div>}</aside>
    </div>}
    {editor && <Modal title={editor.title} onClose={() => setEditor(null)} footer={<><button className="button secondary" onClick={() => setEditor(null)}>Cancelar</button><button className="button primary" onClick={makePreview} disabled={!editor.content || busy}>{busy ? 'Preparando…' : 'Generar vista previa'}</button></>}><p className="muted">Edite la propuesta. Aún no se realizará ninguna escritura.</p><label className="field"><span>{editor.isDescription ? 'Nueva descripción' : 'Contenido propuesto'}</span>{editor.isDescription ? <input value={editor.content} maxLength={350} onChange={(e) => setEditor({ ...editor, content: e.target.value })}/> : <textarea className="code-editor" value={editor.content} onChange={(e) => setEditor({ ...editor, content: e.target.value })}/>}</label></Modal>}
    {preview && <Modal title="Confirmar modificación" onClose={() => setPreview(null)} footer={<><button className="button secondary" onClick={() => setPreview(null)} disabled={busy}>Cancelar</button><button className="button danger" onClick={execute} disabled={busy}>{busy ? 'Aplicando…' : 'Confirmar y aplicar'}</button></>}><div className="preview-meta"><span><strong>Repositorio:</strong> {preview.repository}</span><span><strong>Rama:</strong> {preview.branch}</span><span><strong>Permiso:</strong> {preview.permission}</span>{preview.commitMessage && <span><strong>Commit:</strong> {preview.commitMessage}</span>}</div><h3>Diferencia revisable</h3><pre className="diff">{preview.diff}</pre><p className="muted">La operación expirará a las {new Date(preview.expiresAt).toLocaleTimeString('es-CO')} y verificará de nuevo el SHA antes de escribir.</p></Modal>}
  </>;
}
