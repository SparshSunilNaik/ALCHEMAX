import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LEARN_LEVELS, TOPICS, type LearnLevel } from '../core/learn.ts';
import { appState, connect, current, fail, go, loadCatalog, loadState, online, post, setCurrent, toasts, useBox, useRoute } from './api.ts';
import { keepFocus } from './focus.ts';
import { Palette } from './Palette.tsx';
import Workbench from './pages/Workbench.tsx';
import { ClashDialog } from './ui/Clash.tsx';
import { A, Empty } from './ui/kit.tsx';

const Projects = lazy(() => import('./pages/Projects.tsx')); const Workspace = lazy(() => import('./pages/Workspace.tsx')); const Studio = lazy(() => import('./pages/Studio.tsx')); const Electronics = lazy(() => import('./pages/Electronics.tsx')); const Firmware = lazy(() => import('./pages/Firmware.tsx')); const Mechanical = lazy(() => import('./pages/Mechanical.tsx')); const Fabrication = lazy(() => import('./pages/Fabrication.tsx')); const Components = lazy(() => import('./pages/Components.tsx')); const Experiments = lazy(() => import('./pages/Experiments.tsx')); const Intelligence = lazy(() => import('./pages/Intelligence.tsx')); const Settings = lazy(() => import('./pages/Settings.tsx'));
const NAV: [string, string][] = [['/', 'Workbench'], ['/projects', 'Projects'], ['/studio', 'Invention Studio'], ['/electronics', 'Electronics'], ['/mechanical', 'Mechanical'], ['/firmware', 'Firmware'], ['/fabrication', 'Fabrication'], ['/components', 'Components'], ['/experiments', 'Experiments'], ['/intelligence', 'Intelligence'], ['/settings', 'Settings']];
const NEEDS = ['/electronics', '/mechanical', '/firmware', '/fabrication'];

export function App() {
  const s = useBox(appState); const path = useRoute(); const live = useBox(online); const cur = useBox(current); const [err, setErr] = useState<string | null>(null); const [guide, setGuide] = useState<string | null>(null); const openGuide = useCallback((t: string) => setGuide(t), []); const [palette, setPalette] = useState(false);
  // The project on the table stays there. Without this, a project made by an AI client would take its place.
  useEffect(() => { const p = s?.projects.find((x) => x.id === cur || x.slug === cur) ?? s?.projects[0]; if (p && p.id !== cur) setCurrent(p.id); }, [s, cur]);
  useEffect(() => { let off = () => {}; Promise.all([loadState(), loadCatalog()]).then(() => { off = connect(); }).catch((e: Error) => setErr(e.message)); return () => off(); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((x) => !x); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  useEffect(() => keepFocus(document.getElementById('root') ?? document.body), []);
  const base = `/${path.split('/')[1] ?? ''}`; const label = NAV.find(([p]) => p === base)?.[1] ?? 'Not found'; useEffect(() => { document.title = `${label} | ALCHEMAX`; }, [label]);
  if (err) return <Empty action={<button className="btn go" onClick={() => location.reload()}>Try again</button>}>{err}</Empty>;
  if (!s) return <Empty>Opening ALCHEMAX...</Empty>;
  const project = s.projects.find((p) => p.id === cur || p.slug === cur) ?? s.projects[0]; const slug = path.startsWith('/projects/') ? decodeURIComponent(path.split('/')[2] ?? '') : null;
  const page = () => {
    if (slug) return <Workspace key={slug} id={slug} tab={path.split('/')[3] ?? ''} />;
    if (NEEDS.includes(base) && !project) return <div className="page"><Empty action={<A to="/studio" className="btn go">Describe an invention</A>}>There is no project yet. This page works on one.</Empty></div>;
    switch (base) { case '/': return <Workbench project={project ?? null} />; case '/projects': return <Projects />; case '/studio': return <Studio />; case '/electronics': return <Electronics key={project!.id} id={project!.id} />; case '/mechanical': return <Mechanical key={project!.id} id={project!.id} />; case '/firmware': return <Firmware key={project!.id} id={project!.id} />; case '/fabrication': return <Fabrication key={project!.id} id={project!.id} />; case '/components': return <Components project={project ?? null} />; case '/experiments': return <Experiments key={project?.id ?? ''} project={project ?? null} />; case '/intelligence': return <Intelligence project={project ?? null} />; case '/settings': return <Settings />; default: return <div className="page"><Empty action={<A to="/" className="btn">Go to the Workbench</A>}>There is no page at this address.</Empty></div>; }
  };
  return <>
    <a className="skip" href="#main">Skip to content</a>
    {base === '/' && <a className="skip" href="#ask" onClick={(e) => { e.preventDefault(); document.getElementById('ask')?.focus(); }}>Skip to the conversation</a>}
    <header className="bar"><A to="/" className="brand"><svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true"><path fill="#9da6bc" d="M5 2h6v1h-1v4h1v1h1v2h1v3h-1v1H4v-1H3v-3h1V8h1V7h1V3H5z" /><path fill="#10141e" d="M7 3h2v5h1v1h1v1H5V9h1V8h1z" /><path fill="#72d6e8" d="M5 10h6v1h1v2H4v-2h1z" /><path fill="#d59ac6" d="M6 11h1v1H6zM9 12h1v1H9z" /></svg><span>ALCHEMAX</span></A>
      <nav className="nav" aria-label="Main">{NAV.map(([p, l]) => <A key={p} to={p}><Current on={p === base}>{l}</Current></A>)}</nav>
      {s.projects.length > 0 && <select className="which-project" aria-label="Current project" style={{ width: 190 }} value={project?.id ?? ''} onChange={(e) => { setCurrent(e.target.value); if (slug) go(`/projects/${s.projects.find((p) => p.id === e.target.value)!.slug}`); }}>{s.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      <button className="btn sm" onClick={() => setPalette(true)} aria-label="Search and commands" title="Search, or say what you want to do (Command or Control and K)"><svg width="14" height="14" viewBox="0 0 11 11" shapeRendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M3 0h3v1h1v1h1v3H7v1h1v1h1v1h1v1h1v2H9v-1H8V9H7V8H6V7H3V6H2V5H1V2h1V1h1zM3 2v3h3V2z" /></svg><span className="only-wide">Search</span></button>
      <button className="btn sm" onClick={() => setGuide('')}>Guide</button></header>
    {!live && <div className="note bad" role="status"><p>Connection lost. Trying again. If this stays, check the terminal where ALCHEMAX runs.</p></div>}
    <main id="main" tabIndex={-1} style={{ outline: 'none' }}><Boundary key={path}><Suspense fallback={<div className="page soft">Loading...</div>}>{page()}</Suspense></Boundary></main>
    {guide !== null && <Guide start={guide} onClose={() => setGuide(null)} />}{palette && <Palette onClose={() => setPalette(false)} projectId={project?.id ?? null} nav={NAV} onGuide={openGuide} />}<ClashDialog /><Toasts />
  </>;
}
/** Marks the active link. The attribute has to sit on the anchor, so this sets it on the parent. */
function Current({ on, children }: { on: boolean; children: ReactNode }) { const r = useRef<HTMLSpanElement>(null); useEffect(() => { const a = r.current!.parentElement!; if (on) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else a.removeAttribute('aria-current'); }, [on]); return <span ref={r}>{children}</span>; }
class Boundary extends Component<{ children: ReactNode }, { e: Error | null }> { override state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e }; } override render() { return this.state.e ? <div className="page"><Empty action={<button className="btn go" onClick={() => location.reload()}>Reload the page</button>}>This page stopped working: {this.state.e.message}. Your project is safe on disk.</Empty></div> : this.props.children; } }
function Toasts() { const t = useBox(toasts); return <div className="toasts" role="status" aria-live="polite">{t.map((x) => <div key={x.id} className={`toast ${x.kind}`}><span className="grow">{x.text}</span><button className="btn plain sm" aria-label="Dismiss" onClick={() => toasts.set(toasts.v.filter((y) => y.id !== x.id))}>Close</button></div>)}</div>; }

export function LevelPicker() { const s = useBox(appState)!; const set = async (v: LearnLevel) => { try { await post('/settings', { key: 'level', value: v }); await loadState(); } catch (e) { fail(e); } }; return <div className="seg" role="group" aria-label="Explanation level">{LEARN_LEVELS.map((l) => <button key={l} aria-pressed={s.settings.level === l} onClick={() => void set(l)}>{l[0]!.toUpperCase() + l.slice(1)}</button>)}</div>; }
function Guide({ onClose, start }: { onClose: () => void; start: string }) {
  const s = useBox(appState)!; const [q, setQ] = useState(start); const [open, setOpen] = useState<string | null>(null); useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  const hits = TOPICS.filter((t) => `${t.title} ${t.beginner} ${t.intermediate}`.toLowerCase().includes(q.toLowerCase())); const groups = [...new Set(hits.map((t) => t.group))];
  return <aside className="drawer" aria-label="Field guide"><div className="stack"><div className="row"><h1 className="grow">Field guide</h1><button className="btn plain sm" onClick={onClose}>Close</button></div><LevelPicker /><input autoFocus aria-label="Search the field guide" placeholder="Search, for example pull-up" value={q} onChange={(e) => setQ(e.target.value)} />
    {groups.map((g) => <section key={g} className="stack tight"><h2>{g}</h2>{hits.filter((t) => t.group === g).map((t) => <details key={t.id} open={open === t.id || !!q} onToggle={(e) => { if (e.currentTarget.open) setOpen(t.id); }}><summary style={{ cursor: 'pointer', padding: '4px 0' }}>{t.title}</summary><div className="stack tight small" style={{ padding: '4px 0 10px 14px' }}><p>{t[s.settings.level]}</p>{t.verify && <p className="soft"><strong>Check it: </strong>{t.verify}</p>}{t.danger && <p style={{ color: 'var(--amber)' }}>{t.danger}</p>}</div></details>)}</section>)}{!hits.length && <p className="soft">Nothing matches. Try a shorter word.</p>}</div></aside>;
}
