import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { PageHeader } from '../components/Feedback.jsx';
import { Icon } from '../components/Icons.jsx';
import { normalizeTopics } from '../utils/topics.js';
import { userMessage } from '../utils/userMessages.js';

const initial = {
  name: '', owner: '', description: '', visibility: 'private', homepage: '', topics: [],
  readme: { enabled: true, content: '' }, gitignoreTemplates: [], license: 'none',
  features: { issues: true, projects: true, wiki: true, discussions: false },
  merge: { mergeCommit: true, squash: true, rebase: true, deleteBranch: false },
  template: { mode: 'empty', github: '', repopilot: 'empty', optionalFiles: { readme: false, gitignore: false, envExample: false, license: false, contributing: false, codeOfConduct: false, security: false } },
};
const labels = ['Datos generales', 'Inicialización', 'Funciones GitHub', 'Merge', 'Plantilla', 'Vista previa'];
const gitignores = ['Node', 'Python', 'Java', 'Android', 'Gradle', 'Maven', 'VisualStudioCode', 'JetBrains', 'Windows'];
const repoTemplates = [['empty', 'Proyecto vacío'], ['react-vite', 'React + Vite'], ['node-express', 'Node.js + Express'], ['python', 'Python'], ['fastapi', 'FastAPI'], ['android-kotlin', 'Android Kotlin'], ['java', 'Java']];
const POLL_INTERVAL_MS = 900;
const visibilityLabels = { private: 'Privado', public: 'Público' };
const licenseLabels = { none: 'Sin licencia', mit: 'MIT', 'apache-2.0': 'Apache 2.0', 'gpl-3.0': 'GPL v3', 'bsd-3-clause': 'BSD 3-Clause', 'mpl-2.0': 'MPL 2.0' };
const templateLabels = Object.fromEntries(repoTemplates);
const featureLabels = { issues: 'Issues', projects: 'Projects', wiki: 'Wiki', discussions: 'Discussions' };
const mergeLabels = { mergeCommit: 'Merge commits', squash: 'Squash merge', rebase: 'Rebase merge', deleteBranch: 'Eliminar rama después del merge' };
const stepHelp = [
  ['Identidad del repositorio', 'Defina nombre, propietario, descripción y visibilidad. Solo el nombre es obligatorio.'],
  ['Contenido inicial', 'Elija documentación, exclusiones y licencia para el primer estado del repositorio.'],
  ['Funciones de colaboración', 'Active únicamente las funciones de GitHub que utilizará el proyecto.'],
  ['Estrategia de integración', 'Configure cómo se incorporarán cambios y qué ocurrirá con las ramas fusionadas.'],
  ['Punto de partida', 'Use un repositorio vacío, una plantilla oficial de GitHub o una base RepoPilot.'],
  ['Revisión antes de crear', 'Compruebe los datos. GitHub no recibirá escrituras hasta pulsar Crear repositorio.'],
];

function Toggle({ checked, onChange, title, text }) {
  return <label className="toggle-row option-toggle"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)}/><span><strong>{title}</strong>{text && <small>{text}</small>}</span></label>;
}

function labelsFor(values, mappings) { return Object.entries(values || {}).filter(([, enabled]) => enabled).map(([key]) => mappings[key] || key); }
function friendlyTemplate(summary) {
  if (summary.templateMode === 'github') return `GitHub Template: ${summary.template}`;
  if (summary.templateMode === 'repopilot') return `RepoPilot: ${templateLabels[summary.template] || summary.template}`;
  return 'Proyecto vacío';
}
function Chips({ items, empty = 'Ninguno' }) { return items?.length ? <span className="summary-chips">{items.map((item) => <span className="summary-chip" key={item}>{item}</span>)}</span> : <span className="muted">{empty}</span>; }
function SummaryGroup({ title, children }) { return <section className="creation-summary-group"><h3>{title}</h3><dl className="summary">{children}</dl></section>; }
function Summary({ summary }) {
  return <div className="creation-summary-grid">
    <SummaryGroup title="Repositorio"><div><dt>Owner / repositorio</dt><dd>{summary.fullName}</dd></div><div><dt>Descripción</dt><dd>{summary.description || 'Sin descripción'}</dd></div><div><dt>Visibilidad</dt><dd>{visibilityLabels[summary.visibility] || summary.visibility}</dd></div><div><dt>Homepage</dt><dd>{summary.homepage || 'No definida'}</dd></div><div><dt>Topics</dt><dd><Chips items={summary.topics} empty="Sin topics"/></dd></div></SummaryGroup>
    <SummaryGroup title="Inicialización"><div><dt>README</dt><dd>{summary.readme}</dd></div><div><dt>.gitignore</dt><dd><Chips items={summary.gitignore} empty="No solicitado"/></dd></div><div><dt>Licencia</dt><dd>{summary.license === 'Según la plantilla GitHub' ? summary.license : (licenseLabels[summary.license] || summary.license)}</dd></div><div><dt>Plantilla</dt><dd>{friendlyTemplate(summary)}</dd></div></SummaryGroup>
    <SummaryGroup title="Archivos"><div><dt>Se crearán</dt><dd><Chips items={summary.files} empty="Repositorio vacío"/></dd></div></SummaryGroup>
    <SummaryGroup title="Configuración GitHub"><div><dt>Funciones</dt><dd><Chips items={labelsFor(summary.features, featureLabels)} empty="Ninguna"/></dd></div><div><dt>Opciones merge</dt><dd><Chips items={labelsFor(summary.merge, mergeLabels)} empty="Ninguna"/></dd></div></SummaryGroup>
  </div>;
}

function CreationProgress({ creation }) {
  const symbols = { pending: '○', running: '◌', completed: '✓', warning: '⚠', failed: '✕', skipped: '–' };
  const statusLabels = { pending: 'Pendiente', running: 'En proceso', completed: 'Completado', warning: 'Completado con observaciones', failed: 'No se pudo completar', skipped: 'No solicitado' };
  const steps = Object.values(creation.steps || {});
  const processed = steps.filter(({ status }) => ['completed', 'warning', 'skipped'].includes(status)).length;
  const percentage = steps.length ? Math.round((processed / steps.length) * 100) : 0;
  const current = steps.find(({ status }) => status === 'running');
  return <><div className="creation-progress-overview"><div><strong>{processed} de {steps.length} etapas procesadas</strong><span>{percentage}% procesado</span></div><div className="progress" role="progressbar" aria-label="Progreso de creación" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percentage}><span style={{ width: `${percentage}%` }}/></div>{current && <p className="creation-current-stage"><span className="spinner" aria-hidden="true"/><span>Etapa actual: <strong>{current.label}</strong></span></p>}</div><div className="creation-progress">
    {steps.map((item) => <div className={`progress-step ${item.status}`} key={item.id}>
      <span className="progress-symbol">{symbols[item.status]}</span>
      <div><span className="progress-step-heading"><strong>{item.label}</strong><em>{statusLabels[item.status]}</em></span>{item.detail && <small>{item.detail}</small>}{item.error && <small className="progress-error">{userMessage(item.error, 'creation')}</small>}</div>
    </div>)}
  </div></>;
}

export function CreateRepository({ onAnalyze, onNavigate }) {
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState(1);
  const [preview, setPreview] = useState(null);
  const [creation, setCreation] = useState(null);
  const [approvedInput, setApprovedInput] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [favorites, setFavorites] = useState([]);
  const [favoriteName, setFavoriteName] = useState('');
  const [topicsInput, setTopicsInput] = useState('');
  const statusRequestInFlight = useRef(false);
  const approvedInputRef = useRef(null);
  useEffect(() => { approvedInputRef.current = approvedInput; }, [approvedInput]);
  useEffect(() => {
    try {
      setFavorites(JSON.parse(localStorage.getItem('repopilot.creationFavorites') || '[]'));
      const partial = JSON.parse(localStorage.getItem('repopilot.partialCreation') || 'null');
      const savedInput = partial?.approvedInput || partial?.input;
      if (partial?.creation?.repository && savedInput) {
        setCreation(partial.creation); setApprovedInput(savedInput); setStep(7);
      }
    } catch { setFavorites([]); }
  }, []);
  const applyCreationState = useCallback((next) => {
    setCreation(next);
    const input = approvedInputRef.current;
    if (next.status === 'partial' && input) localStorage.setItem('repopilot.partialCreation', JSON.stringify({ creation: next, approvedInput: input }));
    if (next.status === 'completed') localStorage.removeItem('repopilot.partialCreation');
    if (['completed', 'partial', 'failed'].includes(next.status)) setBusy(false);
  }, []);
  const requestCreationStatus = useCallback(async (creationId) => {
    if (statusRequestInFlight.current) return null;
    statusRequestInFlight.current = true; setStatusLoading(true);
    try { return await api.creationStatus(creationId); }
    finally { statusRequestInFlight.current = false; setStatusLoading(false); }
  }, []);
  useEffect(() => {
    if (!creation?.creationId || creation.status !== 'running') return undefined;
    let cancelled = false;
    let timer;
    const schedule = () => { if (!cancelled) timer = setTimeout(poll, POLL_INTERVAL_MS); };
    const poll = async () => {
      if (cancelled) return;
      try {
        const next = await requestCreationStatus(creation.creationId);
        if (cancelled) return;
        if (next) { applyCreationState(next); if (next.status === 'running') schedule(); }
        else schedule();
      } catch (pollError) {
        if (!cancelled) { setError(`No pudimos actualizar el estado automáticamente. ${userMessage(pollError, 'creation')}`); schedule(); }
      }
    };
    schedule();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [creation?.creationId, creation?.status, applyCreationState, requestCreationStatus]);
  const normalizedTopics = normalizeTopics(topicsInput);
  const validName = /^[A-Za-z0-9._-]{1,100}$/.test(form.name);
  const validOwner = !form.owner || /^[A-Za-z0-9-]{1,100}$/.test(form.owner);
  const validHomepage = !form.homepage || /^https?:\/\//i.test(form.homepage);
  const validTopics = normalizedTopics.length <= 20 && normalizedTopics.every((topic) => /^[a-z0-9-]+$/.test(topic));
  const validGithubTemplate = form.template.mode !== 'github' || /^(?:https?:\/\/(?:www\.)?github\.com\/)?[A-Za-z0-9-]+\/[A-Za-z0-9._-]+(?:\.git)?\/?$/i.test(form.template.github.trim());
  const update = (patch) => { setForm((current) => ({ ...current, ...patch })); setPreview(null); };
  const updateNested = (section, patch) => { setForm((current) => ({ ...current, [section]: { ...current[section], ...patch } })); setPreview(null); };

  const preparePreview = async () => {
    if (!validName || !validOwner || !validHomepage || !validTopics || !validGithubTemplate) return;
    setBusy(true); setError('');
    try {
      const topics = normalizedTopics;
      const input = { ...form, topics };
      const data = await api.previewRepository(input);
      setForm((current) => ({ ...current, topics }));
      setApprovedInput(input);
      setPreview(data); setStep(6);
    }
    catch (err) { setError(userMessage(err, 'creation')); }
    finally { setBusy(false); }
  };
  const next = () => { if (step === 5) preparePreview(); else setStep((value) => Math.min(6, value + 1)); };
  const create = async () => {
    if (!preview || busy) return;
    setBusy(true); setError('');
    try { applyCreationState(await api.createRepository(preview.previewId)); setStep(7); }
    catch (err) { setError(userMessage(err, 'creation')); setBusy(false); }
  };
  const resume = async () => {
    if (!creation?.repository || busy) return;
    setBusy(true); setError('');
    try {
      let next;
      try { next = await api.resumeCreation(creation.creationId); }
      catch (err) {
        if (err.status !== 404 || !approvedInput) throw err;
        next = await api.recoverCreation(approvedInput, creation.repository.id);
      }
      applyCreationState(next);
    } catch (err) { setError(userMessage(err, 'creation')); setBusy(false); }
  };
  const refreshCreation = async () => {
    if (!creation?.creationId || refreshing || statusLoading) return;
    setRefreshing(true); setError('');
    try { const next = await requestCreationStatus(creation.creationId); if (next) applyCreationState(next); }
    catch (refreshError) { setError(`No pudimos actualizar el estado. ${userMessage(refreshError, 'creation')}`); }
    finally { setRefreshing(false); }
  };
  const saveFavorite = () => {
    const name = favoriteName.trim(); if (!name) return;
    const safe = { ...form, name: '', owner: '', topics: normalizeTopics(topicsInput) };
    const nextFavorites = [...favorites.filter((item) => item.name !== name), { name, config: safe }].slice(-12);
    localStorage.setItem('repopilot.creationFavorites', JSON.stringify(nextFavorites));
    setFavorites(nextFavorites); setFavoriteName('');
  };
  const restart = () => { localStorage.removeItem('repopilot.partialCreation'); setForm(initial); setTopicsInput(''); setStep(1); setPreview(null); setCreation(null); setApprovedInput(null); setBusy(false); setError(''); };
  const retryFailedCreation = () => {
    if (creation?.status !== 'failed' || creation.repository) return;
    if (approvedInput) {
      setForm(approvedInput);
      setTopicsInput(approvedInput.topics?.join(', ') || '');
    }
    localStorage.removeItem('repopilot.partialCreation');
    setStep(1); setPreview(null); setCreation(null); setApprovedInput(null); setBusy(false); setError('');
  };
  const canNext = step !== 1 || (validName && validOwner && validHomepage && validTopics);

  if (step === 7 && creation) {
    const partial = creation.status === 'partial';
    const completed = creation.status === 'completed';
    const failed = creation.status === 'failed';
    const warnings = creation.warnings || [];
    const hasWarnings = warnings.length > 0;
    const completedWithWarnings = completed && hasWarnings;
    return <>
      <PageHeader eyebrow={completed ? (completedWithWarnings ? 'Creado con observaciones' : 'Repositorio creado') : partial ? 'Requiere atención' : failed ? 'No se pudo completar' : 'Creación en proceso'} title={completed ? (completedWithWarnings ? 'Repositorio creado con observaciones' : 'Repositorio creado correctamente') : partial ? 'Repositorio creado, configuración incompleta' : failed ? 'No se pudo crear el repositorio' : 'Creando repositorio…'} description={completed ? (completedWithWarnings ? 'El repositorio fue creado, pero una o más configuraciones necesitan tu atención.' : 'GitHub confirmó todas las operaciones solicitadas.') : partial ? 'El repositorio ya existe en GitHub, pero una o más etapas no pudieron completarse.' : failed ? 'GitHub no llegó a confirmar la creación. Revisa los datos antes de intentarlo nuevamente.' : 'RepoPilot consulta el estado real y actualiza cada etapa conforme GitHub la confirma.'}/>
      <section className="panel result-panel progress-panel">
        {creation.repository && <div className="creation-repository-heading"><span className="badge success">{visibilityLabels[creation.repository.visibility] || creation.repository.visibility}</span><h2>{creation.repository.fullName}</h2><a className="muted" href={creation.repository.htmlUrl} target="_blank" rel="noreferrer">{creation.repository.htmlUrl}</a></div>}
        <CreationProgress creation={creation}/>
        {hasWarnings && <section className="creation-warnings" aria-labelledby="creation-warnings-title"><h3 id="creation-warnings-title">Observaciones</h3><p>El repositorio fue creado correctamente, pero GitHub no aplicó una o más configuraciones solicitadas.</p><ul>{warnings.map((warning) => <li key={`${warning.stage}-${warning.field}`}><span className="warning-symbol" aria-hidden="true">⚠</span><span><strong>{warning.label}</strong><small>{warning.message}</small><small>La disponibilidad puede depender de las capacidades de la cuenta o del repositorio.</small></span></li>)}</ul></section>}
        {creation.error && <div className="creation-stage-error" data-stage={creation.error.stage}><strong>No se pudo completar: {creation.steps?.[creation.error.stage]?.label || creation.error.stage}</strong><span>{userMessage(creation.error, 'creation')}</span></div>}
        {completed && <dl className="summary result-summary"><div><dt>Rama principal</dt><dd>{creation.repository.defaultBranch || 'Creada con el primer archivo'}</dd></div><div><dt>Visibilidad</dt><dd>{visibilityLabels[creation.repository.visibility] || creation.repository.visibility}</dd></div><div><dt>Archivos creados</dt><dd><Chips items={creation.files} empty="Ninguno"/></dd></div><div><dt>Topics</dt><dd><Chips items={creation.summary.topics} empty="Sin topics"/></dd></div><div><dt>Plantilla</dt><dd>{friendlyTemplate(creation.summary)}</dd></div></dl>}
        {error && <p className="inline-error">{error}</p>}
        <div className="result-actions">{partial && <button className="button primary" onClick={resume} disabled={busy}>{busy ? 'Reanudando…' : 'Reanudar configuración'}</button>}{failed && !creation.repository && <button className="button primary" onClick={retryFailedCreation} disabled={busy}>Intentar de nuevo</button>}{creation.repository && <a className={`button ${completed ? 'primary' : 'secondary'}`} href={creation.repository.htmlUrl} target="_blank" rel="noreferrer">Abrir repositorio<Icon name="external"/></a>}{completed && <button className="button secondary" onClick={() => onAnalyze(creation.repository.fullName)}>Analizar repositorio</button>}{creation.status === 'running' && creation.creationId && <button className="button secondary" onClick={refreshCreation} disabled={refreshing || statusLoading}>{refreshing ? 'Actualizando…' : 'Actualizar estado'}</button>}<button className="button secondary" onClick={() => onNavigate('repositories')}>Volver a Mis repositorios</button>{completed && <button className="button secondary" onClick={restart}>Crear otro</button>}</div>
      </section>
    </>;
  }

  return <>
    <PageHeader eyebrow="Asistente seguro" title="Crear repositorio" description="Configure, revise y confirme. RepoPilot no enviará la creación a GitHub antes del paso final."/>
    <ol className="wizard-steps">{labels.map((label, index) => <li key={label} className={step === index + 1 ? 'active' : step > index + 1 ? 'done' : ''}><span>{index + 1}</span><small>{label}</small></li>)}</ol>
    <section className="panel wizard-panel">
      <div className="wizard-context"><span className="eyebrow">Paso {step} de 6</span><h2>{stepHelp[step - 1][0]}</h2><p>{stepHelp[step - 1][1]}</p></div>
      <div className="favorite-bar"><select defaultValue="" onChange={(event) => { const selected = favorites.find((item) => item.name === event.target.value); if (selected) { setForm({ ...initial, ...selected.config, name: form.name, owner: form.owner }); setTopicsInput(selected.config.topics?.join(', ') || ''); setPreview(null); } }}><option value="">Cargar configuración favorita…</option>{favorites.map((item) => <option key={item.name}>{item.name}</option>)}</select><input value={favoriteName} onChange={(event) => setFavoriteName(event.target.value)} placeholder="Nombre (p. ej. SENA React)"/><button className="button secondary" type="button" onClick={saveFavorite}>Guardar favorita</button></div>
      {step === 1 && <div className="form-grid"><label className="field"><span>Nombre *</span><input value={form.name} maxLength={100} onChange={(event) => update({ name: event.target.value })} placeholder="mi-proyecto"/>{form.name && !validName && <small className="field-error">Use letras, números, punto, guion o guion bajo.</small>}</label><label className="field"><span>Owner (opcional)</span><input value={form.owner} maxLength={100} onChange={(event) => update({ owner: event.target.value })} placeholder="Cuenta u organización"/><small className={form.owner && !validOwner ? 'field-error' : ''}>{form.owner && !validOwner ? 'Use letras, números y guiones.' : 'Déjelo vacío para usar su cuenta autenticada.'}</small></label><label className="field full"><span>Descripción</span><textarea value={form.description} maxLength={350} onChange={(event) => update({ description: event.target.value })}/><small>{form.description.length}/350</small></label><label className="field"><span>Homepage</span><input type="url" value={form.homepage} onChange={(event) => update({ homepage: event.target.value })} placeholder="https://ejemplo.com"/>{form.homepage && !validHomepage && <small className="field-error">Debe comenzar con http:// o https://.</small>}</label><label className="field"><span>Topics</span><input value={topicsInput} onChange={(event) => { setTopicsInput(event.target.value); setPreview(null); }} placeholder="sena, react, api"/><small className={topicsInput && !validTopics ? 'field-error' : ''}>{topicsInput && !validTopics ? 'Use hasta 20 topics con letras minúsculas, números y guiones.' : 'Separe los topics por comas.'}</small></label><fieldset className="field full"><legend>Visibilidad</legend><div className="choice-grid"><label className={`choice ${form.visibility === 'private' ? 'selected' : ''}`}><input type="radio" checked={form.visibility === 'private'} onChange={() => update({ visibility: 'private' })}/><strong>Privado</strong><span>Solo personas autorizadas.</span></label><label className={`choice ${form.visibility === 'public' ? 'selected' : ''}`}><input type="radio" checked={form.visibility === 'public'} onChange={() => update({ visibility: 'public' })}/><strong>Público</strong><span>Visible para cualquier persona.</span></label></div></fieldset></div>}
      {step === 2 && <div className="form-grid"><div className="field full"><Toggle checked={form.readme.enabled} onChange={(enabled) => updateNested('readme', { enabled })} title="Crear README" text="Incluye una presentación inicial del proyecto."/></div>{form.readme.enabled && <label className="field full"><span>README personalizado (opcional)</span><textarea className="code-editor short" value={form.readme.content} onChange={(event) => updateNested('readme', { content: event.target.value })} placeholder="# Mi proyecto…"/><small>Si lo deja vacío, RepoPilot generará uno básico.</small></label>}<fieldset className="field full"><legend>Plantillas .gitignore combinables</legend><div className="checkbox-list template-checks">{gitignores.map((name) => <label key={name}><input type="checkbox" checked={form.gitignoreTemplates.includes(name)} onChange={(event) => update({ gitignoreTemplates: event.target.checked ? [...form.gitignoreTemplates, name] : form.gitignoreTemplates.filter((item) => item !== name) })}/><span>{name}</span></label>)}</div></fieldset><label className="field"><span>Licencia oficial</span><select value={form.license} onChange={(event) => update({ license: event.target.value })}>{Object.entries(licenseLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><small>Se obtiene desde la API oficial de GitHub.</small></label></div>}
      {step === 3 && <div className="option-grid">{[['issues', 'Issues', 'Seguimiento de tareas'], ['projects', 'Projects', 'Tableros de proyecto'], ['wiki', 'Wiki', 'Documentación colaborativa'], ['discussions', 'Discussions', 'Conversaciones de la comunidad']].map(([key, title, text]) => <Toggle key={key} checked={form.features[key]} onChange={(value) => updateNested('features', { [key]: value })} title={title} text={text}/>)}</div>}
      {step === 4 && <div className="option-grid">{[['mergeCommit', 'Merge commits'], ['squash', 'Squash merge'], ['rebase', 'Rebase merge'], ['deleteBranch', 'Eliminar branch después del merge']].map(([key, title]) => <Toggle key={key} checked={form.merge[key]} onChange={(value) => updateNested('merge', { [key]: value })} title={title}/>)}</div>}
      {step === 5 && <div className="form-grid"><fieldset className="field full"><legend>Origen del proyecto</legend><div className="choice-grid three"><label className={`choice ${form.template.mode === 'empty' ? 'selected' : ''}`}><input type="radio" checked={form.template.mode === 'empty'} onChange={() => updateNested('template', { mode: 'empty' })}/><strong>Sin plantilla</strong><span>Usa la inicialización elegida.</span></label><label className={`choice ${form.template.mode === 'github' ? 'selected' : ''}`}><input type="radio" checked={form.template.mode === 'github'} onChange={() => updateNested('template', { mode: 'github' })}/><strong>GitHub Template</strong><span>Parte de un repositorio marcado como Template.</span></label><label className={`choice ${form.template.mode === 'repopilot' ? 'selected' : ''}`}><input type="radio" checked={form.template.mode === 'repopilot'} onChange={() => updateNested('template', { mode: 'repopilot' })}/><strong>Plantilla RepoPilot</strong><span>Base pequeña y funcional.</span></label></div></fieldset>{form.template.mode === 'github' && <label className="field full"><span>Repositorio template</span><input value={form.template.github} onChange={(event) => updateNested('template', { github: event.target.value })} placeholder="owner/template o URL de GitHub"/><small className={form.template.github && !validGithubTemplate ? 'field-error' : ''}>{form.template.github && !validGithubTemplate ? 'Use owner/repositorio o una URL válida de GitHub.' : 'Debe ser un repositorio marcado como Template en GitHub.'}</small></label>}{form.template.mode === 'repopilot' && <label className="field"><span>Plantilla propia</span><select value={form.template.repopilot} onChange={(event) => updateNested('template', { repopilot: event.target.value })}>{repoTemplates.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>}{form.template.mode !== 'github' && <fieldset className="field full"><legend>Archivos opcionales</legend><p className="field-hint">RepoPilot añadirá estos archivos después de crear el repositorio.</p><div className="checkbox-list template-checks">{[['readme', 'README.md'], ['gitignore', '.gitignore'], ['envExample', '.env.example'], ['contributing', 'CONTRIBUTING.md'], ['codeOfConduct', 'CODE_OF_CONDUCT.md'], ['security', 'SECURITY.md']].map(([key, label]) => <label key={key}><input type="checkbox" checked={form.template.optionalFiles[key]} onChange={(event) => updateNested('template', { optionalFiles: { ...form.template.optionalFiles, [key]: event.target.checked } })}/><span>{label}</span></label>)}</div></fieldset>}</div>}
      {step === 6 && preview && <><div className="preview-expiration">Vista previa válida hasta {new Date(preview.expiresAt).toLocaleTimeString('es-CO')}</div><Summary summary={preview.summary}/></>}
      {error && <p className="inline-error">{error}</p>}
      <div className="wizard-actions"><button className="button secondary" disabled={step === 1 || busy} onClick={() => { setStep((value) => value - 1); setError(''); }}>Volver</button>{step < 6 ? <button className="button primary" disabled={!canNext || busy || (step === 5 && !validGithubTemplate)} onClick={next}>{busy ? 'Preparando…' : step === 5 ? 'Generar vista previa' : 'Continuar'}</button> : <button className="button primary" disabled={busy || !preview} onClick={create}>{busy ? 'Creando…' : 'Crear repositorio'}</button>}</div>
    </section>
  </>;
}
