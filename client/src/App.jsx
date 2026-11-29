import { useEffect, useState } from 'react';
import { api } from './services/api.js';
import { Layout } from './components/Layout.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { Repositories } from './pages/Repositories.jsx';
import { Explore } from './pages/Explore.jsx';
import { CreateRepository } from './pages/CreateRepository.jsx';
import { Analyzer } from './pages/Analyzer.jsx';
import { Issues } from './pages/Issues.jsx';
import { Settings } from './pages/Settings.jsx';

const validPages = new Set(['dashboard', 'repositories', 'explore', 'create', 'analyzer', 'issues', 'settings']);

function pageFromHash(hash = window.location.hash) {
  const requested = hash.replace(/^#/, '') || 'dashboard';
  return validPages.has(requested) ? requested : 'dashboard';
}

export default function App() {
  const [page, setPage] = useState(() => pageFromHash());
  const [auth, setAuth] = useState(null); const [analysisRepo, setAnalysisRepo] = useState('');
  useEffect(() => { api.auth().then(setAuth).catch(() => setAuth({ connected: false })); }, []);
  useEffect(() => {
    const syncPage = () => {
      const next = pageFromHash();
      setPage(next);
      const requested = window.location.hash.replace(/^#/, '');
      if (requested && !validPages.has(requested)) window.history.replaceState(null, '', '#dashboard');
    };
    syncPage();
    window.addEventListener('hashchange', syncPage);
    return () => window.removeEventListener('hashchange', syncPage);
  }, []);
  const navigate = (next) => {
    const target = validPages.has(next) ? next : 'dashboard';
    const hash = `#${target}`;
    if (window.location.hash === hash) setPage(target);
    else window.location.hash = hash;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const analyze = (repo) => { setAnalysisRepo(repo); navigate('analyzer'); };
  const pages = {
    dashboard: <Dashboard onNavigate={navigate}/>, repositories: <Repositories onAnalyze={analyze}/>,
    explore: <Explore onAnalyze={analyze}/>, create: <CreateRepository onAnalyze={analyze} onNavigate={navigate}/>, analyzer: <Analyzer key={analysisRepo} initialRepo={analysisRepo}/>,
    issues: <Issues/>, settings: <Settings/>,
  };
  return <Layout current={page} onNavigate={navigate} auth={auth}>{pages[page]}</Layout>;
}
