import { useAsync } from '../hooks/useAsync.js';
import { api } from '../services/api.js';
import { ErrorPanel, Loading, PageHeader } from '../components/Feedback.jsx';
import { Icon } from '../components/Icons.jsx';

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
    return { ...status, models: [], modelsError: error.message };
  }
}

export function Settings() {
  const github = useAsync(api.auth, []);
  const gemini = useAsync(loadGeminiState, []);
  const defaultModel = gemini.data?.models.find(({ id }) => id === gemini.data.defaultModel);
  return <>
    <PageHeader eyebrow="Entorno local" title="Configuración" description="Estado seguro e independiente de las conexiones. Las credenciales nunca se entregan al navegador."/>
    <div className="settings-grid">
      <section className="panel">
        <div className="panel-heading"><h2>GitHub</h2>{github.data && <span className="badge success"><Icon name="check" size={14}/>Conectado</span>}{github.error && <span className="badge">No disponible</span>}</div>
        {github.loading ? <Loading label="Comprobando GitHub…"/> : github.error ? <><p className="inline-error">{github.error.message}</p><p className="muted">Configure <code>GITHUB_TOKEN</code> únicamente en el backend para habilitar las funciones de GitHub.</p><button className="button secondary" onClick={() => github.run().catch(() => {})}>Reintentar</button></> : <><dl className="details-list"><div><dt>Usuario</dt><dd>@{github.data.user.login}</dd></div><div><dt>Token</dt><dd>Configurado en backend · valor oculto</dd></div><div><dt>Scopes clásicos informados</dt><dd>{github.data.token.scopes.join(', ') || 'No informados'}</dd></div></dl><p className="muted">{github.data.token.note}</p></>}
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Gemini</h2>{gemini.data?.configured ? <span className="badge success"><Icon name="check" size={14}/>Configurado</span> : gemini.data && <span className="badge">No configurado</span>}</div>
        {gemini.loading ? <Loading label="Comprobando Gemini…"/> : gemini.error ? <ErrorPanel error={gemini.error} retry={() => gemini.run().catch(() => {})}/> : <><dl className="details-list"><div><dt>Proveedor</dt><dd>{gemini.data.provider}</dd></div><div><dt>Estado</dt><dd>{gemini.data.configured ? 'Disponible para el asistente IA' : 'API key no configurada'}</dd></div><div><dt>Modelo predeterminado</dt><dd>{defaultModel?.label || gemini.data.defaultModel}</dd></div>{gemini.data.configured && <div><dt>Modelos disponibles</dt><dd>{gemini.data.models.map(({ label }) => label).join(', ') || 'No se encontraron modelos compatibles'}</dd></div>}</dl>{gemini.data.modelsError && <p className="inline-error">No fue posible consultar los modelos: {gemini.data.modelsError}</p>}{!gemini.data.configured && <p className="muted">Gemini es opcional. Configure <code>GEMINI_API_KEY</code> únicamente en el backend para habilitar el asistente IA. GitHub y el analizador determinista continúan funcionando.</p>}</>}
      </section>
      <section className="panel">
        <h2>Modelo de seguridad local</h2><ul className="security-list"><li><Icon name="check"/>Servidor enlazado a <code>127.0.0.1</code></li><li><Icon name="check"/>Origen del navegador restringido por CORS</li><li><Icon name="check"/>Tokens y API keys fuera de variables <code>VITE_</code></li><li><Icon name="check"/>Escrituras con vista previa y confirmación</li><li><Icon name="check"/>SHA verificado antes de actualizar archivos</li></ul>
      </section>
    </div>
  </>;
}
