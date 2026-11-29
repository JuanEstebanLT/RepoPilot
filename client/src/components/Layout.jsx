import { useState } from 'react';
import { Icon } from './Icons.jsx';

const navigationGroups = [
  ['General', [
    ['dashboard', 'Inicio', 'dashboard'], ['repositories', 'Mis repositorios', 'repo'],
    ['explore', 'Explorar GitHub', 'scan'],
  ]],
  ['Herramientas', [
    ['create', 'Crear repositorio', 'plus'], ['analyzer', 'Analizar proyecto', 'scan'],
    ['issues', 'Gestión de issues', 'issue'],
  ]],
  ['Sistema', [['settings', 'Configuración', 'settings']]],
];

const pageLabel = Object.fromEntries(navigationGroups.flatMap(([, items]) => items.map(([id, label]) => [id, label])));

export function Layout({ current, onNavigate, auth, children }) {
  const [open, setOpen] = useState(false);
  const navigate = (id) => { onNavigate(id); setOpen(false); };
  return <div className="shell">
    <aside id="primary-navigation" className={`sidebar ${open ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark">RP</div><div><strong>RepoPilot</strong><span>Tu espacio de trabajo GitHub</span></div></div>
      <nav aria-label="Navegación principal">
        {navigationGroups.map(([group, items]) => <section className="nav-group" key={group}><span className="nav-group-label">{group}</span>{items.map(([id, label, icon]) => <button key={id} className={current === id ? 'active' : ''} aria-current={current === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon name={icon}/><span>{label}</span></button>)}</section>)}
      </nav>
      <div className="sidebar-profile">
        {auth?.user ? <><img src={auth.user.avatarUrl} alt=""/><div><strong>{auth.user.name || auth.user.login}</strong><span>@{auth.user.login} · Conectado</span></div></> : <><div className="avatar-placeholder"/><div><strong>GitHub sin conexión</strong><span>Revisa la configuración</span></div></>}
      </div>
    </aside>
    {open && <button className="backdrop" aria-label="Cerrar menú" onClick={() => setOpen(false)}/>} 
    <main className="main">
      <header className="topbar"><button className="menu-button" onClick={() => setOpen(!open)} aria-label={open ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={open} aria-controls="primary-navigation"><Icon name={open ? 'close' : 'menu'}/></button><div className="topbar-context"><span>Espacio de trabajo</span><strong>{pageLabel[current] || 'Inicio'}</strong></div><div className={`connection-pill ${auth?.connected ? 'connected' : ''}`}><span/>{auth?.connected ? 'GitHub conectado' : 'GitHub sin conexión'}</div></header>
      <div className="content">{children}</div>
    </main>
  </div>;
}
