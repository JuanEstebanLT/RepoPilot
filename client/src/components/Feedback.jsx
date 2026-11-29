import { Icon } from './Icons.jsx';
import { userMessage } from '../utils/userMessages.js';

export function Loading({ label = 'Consultando GitHub…' }) { return <div className="state-panel loading-state" role="status"><span className="spinner" aria-hidden="true"/><p>{label}</p></div>; }
export function Empty({ title, text, action }) { return <div className="state-panel empty-state"><span className="state-icon"><Icon name="repo" size={26}/></span><h3>{title}</h3><p>{text}</p>{action}</div>; }
export function ErrorPanel({ error, retry, context = 'general' }) { return <div className="state-panel error-state" role="alert"><span className="state-icon"><Icon name="alert" size={26}/></span><h3>No pudimos completar la operación</h3><p>{userMessage(error, context)}</p>{retry && <button className="button secondary" onClick={retry}>Intentar de nuevo</button>}</div>; }
export function PageHeader({ eyebrow, title, description, action }) { return <header className="page-header"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="page-header-action">{action}</div>}</header>; }
