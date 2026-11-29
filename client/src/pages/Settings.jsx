import { useAsync } from '../hooks/useAsync.js';
import { api } from '../services/api.js';
import { ErrorPanel, Loading, PageHeader } from '../components/Feedback.jsx';
import { Icon } from '../components/Icons.jsx';
import { userMessage } from '../utils/userMessages.js';

async function loadGeminiState() {
  const status = await api.aiStatus();
  if (!status.configured) return { ...status, models: [], modelsError: '' };
  try {
    const availability = await api.aiModels();
    return {
      ...status,
      configured: availability.configured,
      defaultModel: availability.defaultModel || status.defaultModel,
      models: availability.models || [],
      modelsError: '',
    };
  } catch (error) {
    return { ...status, models: [], modelsError: userMessage(error, 'ai') };
  }
}

export function Settings() {
  const github = useAsync(api.auth, []);
  const gemini = useAsync(loadGeminiState, []);
  const defaultModel = gemini.data?.models.find(({ id }) => id === gemini.data.defaultModel);
  return <>
    <PageHeader eyebrow="Sistema" title="Configuración" description="Comprueba tus conexiones y el modelo de seguridad local. Las credenciales permanecen siempre en el backend."/>
    <div className="settings-grid">
      <section className="panel">
        <div className="panel-heading"><div><span className="eyebrow">Cuenta y permisos</span><h2>Conexión con GitHub</h2></div>{github.data && <span className="badge success"><Icon name="check" size={14}/>Conectado</span>}{github.error && <span className="badge">No disponible</span>}</div>
        {github.loading ? <Loading label="Comprobando la conexión con GitHub…"/> : github.error ? <><p className="inline-error">{userMessage(github.error, 'github')}</p><p className="muted">Revisa la credencial en el entorno del backend para recuperar las funciones de GitHub.</p><button className="button secondary" onClick={() => github.run().catch(() => {})}>Intentar de nuevo</button></> : <dl className="details-list settings-details"><div><dt>Usuario</dt><dd>@{github.data.user.login}</dd></div><div><dt>Credencial</dt><dd>Configurada en backend · valor protegido</dd></div><div><dt>Permisos informados</dt><dd>{github.data.token.scopes.join(', ') || 'GitHub no informó scopes clásicos'}</dd></div></dl>}
      </section>
      <section className="panel">
        <div className="panel-heading"><div><span className="eyebrow">Funciones opcionales</span><h2>Inteligencia artificial</h2></div>{gemini.data?.configured ? <span className="badge success"><Icon name="check" size={14}/>Disponible</span> : gemini.data && <span className="badge">No configurada</span>}</div>
        {gemini.loading ? <Loading label="Comprobando la inteligencia artificial…"/> : gemini.error ? <ErrorPanel context="ai" error={gemini.error} retry={() => gemini.run().catch(() => {})}/> : <><dl className="details-list settings-details"><div><dt>Servicio</dt><dd>{gemini.data.provider}</dd></div><div><dt>Estado</dt><dd>{gemini.data.configured ? 'Disponible para los asistentes de RepoPilot' : 'Función opcional no configurada'}</dd></div><div><dt>Modelo predeterminado</dt><dd>{defaultModel?.label || gemini.data.defaultModel}</dd></div>{gemini.data.configured && <div><dt>Modelos disponibles</dt><dd>{gemini.data.models.length ? <span className="settings-model-list">{gemini.data.models.map(({ id, label }) => <span className="summary-chip" key={id}>{label}</span>)}</span> : 'No se encontraron modelos compatibles'}</dd></div>}</dl>{gemini.data.modelsError && <p className="inline-error">No pudimos consultar los modelos disponibles. {gemini.data.modelsError}</p>}{!gemini.data.configured && <p className="muted">La inteligencia artificial es opcional. GitHub y el analizador determinista continúan funcionando con normalidad.</p>}</>}
      </section>
      <section className="panel">
        <div className="panel-heading"><div><span className="eyebrow">Protección activa</span><h2>Modelo de seguridad local</h2></div><span className="badge success"><Icon name="check" size={14}/>Protegido</span></div><ul className="security-list"><li><Icon name="check"/>Servidor enlazado a <code>127.0.0.1</code></li><li><Icon name="check"/>Origen del navegador restringido por CORS</li><li><Icon name="check"/>Credenciales fuera del bundle del navegador</li><li><Icon name="check"/>Escrituras con vista previa y confirmación</li><li><Icon name="check"/>SHA verificado antes de actualizar archivos</li></ul>
      </section>
    </div>
  </>;
}
