import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ENGINEER_IDS, type EngineerId, type LabEvent } from '../../core/events.ts';
import { buildScene, partStates, TRAY } from '../../core/scene.ts';
import { catalog, editProject, fail, loadCatalog, loadState, post, setCurrent, useBox, useProject, type ProjectCard } from '../api.ts';
import { BlockPanel, EnclosurePanel, Overview, PartPanel, UnknownPanel, WirePanel, type Pick, type Seen } from '../table/Inspector.tsx';
import { Crew } from '../crew/Crew.tsx';
import { caseScene } from '../table/CaseArt.tsx';
import { look } from '../table/fit.ts';
import { DEFAULT, readLayout, readMode, saveLayout, saveMode, VIEWS, type Layout, type Mode, type ToolId, type ViewId } from '../table/layout.ts';
import { Dock } from '../table/Dock.tsx';
import { Table } from '../table/Table.tsx';
import { EngineerPanel } from '../table/Tasks.tsx';
import { Blocks } from '../ui/Blocks.tsx';
import { EvidenceDialog } from '../ui/Evidence.tsx';
import { A, Empty, useBusy } from '../ui/kit.tsx';
import { useAnalysis } from '../ui/useAnalysis.ts';
import { Wiring } from '../ui/Wiring.tsx';

const Model = lazy(() => import('../ui/Model.tsx').then((m) => ({ default: m.Model })));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Moves towards a value in about a third of a second, then stops asking for frames. */
function useGlide(to: number): number {
  const [v, set] = useState(to); const now = useRef(to);
  useEffect(() => { if (still() || Math.abs(now.current - to) < 0.002) { now.current = to; set(to); return; } const from = now.current; const t0 = performance.now(); let raf = 0; const step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 380)); now.current = from + (to - from) * (1 - (1 - k) ** 3); set(now.current); if (k < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf); }, [to]);
  return v;
}
/** A thin bar between two areas. Drag it, or use the arrow keys. */
function Grip({ dir, value, lo, hi, onChange, label }: { dir: 'x' | 'y'; value: number; lo: number; hi: number; onChange: (v: number) => void; label: string }) {
  const at = useRef<{ p: number; v: number } | null>(null); const pos = (e: PointerEvent) => (dir === 'x' ? e.clientX : e.clientY); const set = (v: number) => onChange(Math.round(Math.min(hi, Math.max(lo, v))));
  return <div className={`grip ${dir}`} role="separator" tabIndex={0} aria-label={label} aria-orientation={dir === 'x' ? 'vertical' : 'horizontal'} aria-valuenow={Math.round(value)} aria-valuemin={lo} aria-valuemax={hi} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); at.current = { p: pos(e), v: value }; }} onPointerMove={(e) => { if (at.current) set(at.current.v + at.current.p - pos(e)); }} onPointerUp={() => { at.current = null; }} onKeyDown={(e) => { const d = { ArrowLeft: 24, ArrowUp: 24, ArrowRight: -24, ArrowDown: -24 }[e.key]; if (d) { e.preventDefault(); set(value + d); } }} />;
}

export default function Workbench({ project }: { project: ProjectCard | null }) {
  if (!project) return <NoProject />;
  return <Bench key={project.id} card={project} />;
}
function NoProject() {
  const [busy, run] = useBusy(); const load = () => run(async () => { try { const p = await post<{ id: string }>('/starters/cyberdeck'); await loadState(); setCurrent(p.id); } catch (e) { fail(e); } });
  return <div className="page" data-testid="lab"><h1 className="sr">Workbench</h1><section className="panel" style={{ marginTop: 40 }}><Empty action={<div className="row"><button className="btn go" disabled={busy} onClick={load}>Load the Cyberdeck starter</button><A to="/studio" className="btn">Describe an invention</A><A to="/projects" className="btn">Open your projects</A></div>}>The table is empty. Put an invention on it.</Empty></section></div>;
}

const HONEST: Record<ViewId, (known: number, all: number) => [string, string]> = {
  assembly: (k, n) => ['Conceptual illustration', `${k} of ${n} outlines follow published sizes. Positions are not a mechanical design.`],
  exploded: (k, n) => ['Conceptual illustration', `${k} of ${n} outlines follow published sizes. Positions are not a mechanical design.`],
  architecture: () => ['Architecture diagram', 'Blocks and links as stored in the project.'],
  electrical: () => ['Connection diagram', 'Drawn from the stored connections. Nothing here has been measured.'],
  fabrication: () => ['Parametric design', 'Drawn to scale from your dimensions, with the lid lifted. Green outlines show where boards go.'],
  diagnostics: (k, n) => ['Conceptual illustration', `Marks come from the rule check. ${k} of ${n} outlines follow published sizes.`],
};

function Bench({ card }: { card: ProjectCard }) {
  const { view: v, error } = useProject(card.id); const cat = useBox(catalog); const [l, setL] = useState<Layout>(() => readLayout(card.id)); const [mode, setMode] = useState<Mode>(readMode); const [pick, setPick] = useState<Pick | null>(null); const [zoom, setZoom] = useState(1); const [full, setFull] = useState(false); const [cad, setCad] = useState(false); const [menu, setMenu] = useState(false); const [replay, setReplay] = useState<LabEvent[] | null>(null); const endReplay = useCallback(() => setReplay(null), []); const [ev, setEv] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null); const root = useRef<HTMLDivElement>(null); const [box, setBox] = useState({ w: 1000, h: 600 }); const a = useAnalysis(card.id, v?.project.version);
  const change = useCallback((p: Partial<Layout>) => setL((o) => ({ ...o, ...p })), []);
  useEffect(() => { const t = setTimeout(() => saveLayout(card.id, l), 250); return () => { clearTimeout(t); saveLayout(card.id, l); }; }, [card.id, l]);
  useEffect(() => { if (!catalog.v) loadCatalog().catch(fail); }, []);
  useLayoutEffect(() => { const el = stage.current; if (!el) return; const f = () => setBox({ w: el.clientWidth, h: el.clientHeight }); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, [!v]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => { if (!document.fullscreenElement) setFull(false); }; document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  useEffect(() => { document.body.classList.toggle('full', full); return () => document.body.classList.remove('full'); }, [full]);
  useEffect(() => { const k = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape' || (e.target as Element).closest?.('input,textarea,dialog,.menu')) return; if (full) grow(false); else setPick(null); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [full]);
  const parts = v?.parts; const spec = useMemo(() => { const m = new Map([...(cat?.parts ?? []), ...(parts ?? [])].map((p) => [p.id, p])); return (id: string | undefined) => (id ? m.get(id) : undefined); }, [cat, parts]);
  const doc = v?.project.doc; const scene = useMemo(() => (doc ? buildScene(doc, spec) : null), [doc, spec]); const states = useMemo(() => partStates(scene?.parts ?? [], a?.checks ?? null), [scene, a]);
  const t = useGlide(l.view === 'exploded' ? l.t : l.view === 'diagnostics' ? 0.8 : 0);
  if (!v || !scene || !doc) return <div className="page" data-testid="lab"><h1 className="sr">Workbench</h1><p className="soft">{error ?? 'Loading the project...'}</p></div>;

  function grow(on: boolean) { setFull(on); if (on) root.current?.requestFullscreen?.().catch(() => { /* the wide view inside the page still works */ }); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  const choose = (p: Pick | null) => { setPick(p); if (p && !l.side) change({ side: true }); };
  const tool = (x: ToolId | null) => change({ tool: x });
  const partOf = pick?.kind === 'enclosure' ? TRAY : pick?.kind === 'part' ? pick.id : pick?.kind === 'block' ? doc.blocks.find((b) => b.id === pick.id)?.partRef ?? null : null;
  const seen: Seen = { v, a, spec, pick: choose, tool };
  const last = v.evidence.find((x) => x.kind === 'enclosure'); const mesh = last ? v.artifacts.filter((x) => x.evidenceId === last.id) : []; const stl = (k: string) => mesh.find((x) => x.path.endsWith(`-${k}.stl`)); const [base, lid] = [stl('base'), stl('lid')]; const showCad = l.view === 'fabrication' && cad && !!base && !!lid && !!doc.enclosure;
  const table = ['assembly', 'exploded', 'diagnostics', 'fabrication'].includes(l.view) && !showCad; const known = scene.parts.filter((p) => p.real).length; const [kind, says] = showCad ? ['Exported CAD geometry', 'The files ALCHEMAX wrote. Nothing has been printed or measured.'] : HONEST[l.view](known, scene.parts.length); const c = a?.checks.counts;
  const onTable = (id: string | null) => choose(id === null ? null : id === TRAY ? { kind: 'enclosure', id: TRAY } : { kind: 'part', id });
  const bare = !scene.parts.length && !scene.tray; const title = l.view === 'fabrication' ? !!doc.enclosure : !bare;
  const ground = table && title && l.view !== 'fabrication' ? { scene, ...look(scene, l.yaw, t, box, zoom, partOf) } : null;
  const body: ReactNode = table ? (title ? <Table scene={l.view === 'fabrication' ? caseScene(doc.enclosure!) : scene} t={t} yaw={l.yaw} zoom={zoom} w={box.w} h={box.h} picked={partOf} onPick={onTable} onTurn={(yaw) => change({ yaw: Math.min(62, Math.max(12, yaw)) })} states={states} marks={l.view === 'diagnostics'} {...(l.view === 'fabrication' ? { enclosure: doc.enclosure! } : {})} /> : l.view !== 'fabrication' ? <div className="sheet"><Empty action={<div className="row"><A to="/components" className="btn go">Choose parts</A><A to={`/projects/${card.slug}/architecture`} className="btn">Draw the architecture</A></div>}>Nothing is on the table yet. Parts appear here as soon as the project has them.</Empty></div> : <div className="sheet"><Empty action={<A to="/fabrication" className="btn go">Design an enclosure</A>}>This project has no enclosure yet.</Empty></div>)
    : showCad ? <div className="sheet cad"><Suspense fallback={null}><Model base={base!.id} lid={lid!.id} lidT={doc.enclosure!.lid} /></Suspense></div>
    : l.view === 'architecture' ? <div className="sheet">{doc.blocks.length ? <Blocks doc={doc} picked={pick?.kind === 'block' ? pick.id : doc.blocks.find((b) => b.partRef && b.partRef === partOf)?.id ?? null} onPick={(id) => { const r = doc.blocks.find((b) => b.id === id)?.partRef; choose(!id ? null : r && doc.parts.some((p) => p.ref === r) ? { kind: 'part', id: r } : { kind: 'block', id }); }} onMove={(id, x, y) => void editProject(card.id, (n) => { const q = n.blocks.find((z) => z.id === id)!; q.x = x; q.y = y; })} /> : <Empty action={<A to={`/projects/${card.slug}/architecture`} className="btn go">Draw the architecture</A>}>No system map yet.</Empty>}</div>
    : <div className="sheet">{doc.parts.length ? <Wiring doc={doc} picked={partOf} wire={pick?.kind === 'wire' ? pick.id : null} start={null} marks={{ refs: a?.checks.findings.filter((f) => f.severity === 'error').flatMap((f) => f.refs) ?? [], wires: a?.checks.findings.filter((f) => f.severity === 'error').flatMap((f) => f.connections) ?? [] }} onPart={(r) => choose(partOf === r ? null : { kind: 'part', id: r })} onWire={(id) => choose({ kind: 'wire', id })} onPin={(p) => choose({ kind: 'part', id: p.ref })} onMove={(r, x, y) => void editProject(card.id, (n) => { const q = n.parts.find((z) => z.ref === r)!; q.x = x; q.y = y; })} /> : <Empty action={<A to="/components" className="btn go">Add parts</A>}>This project has no parts to wire yet.</Empty>}</div>;
  const keys = (e: KeyboardEvent) => { const i = VIEWS.findIndex(([k]) => k === l.view); const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null; if (n === null) return; e.preventDefault(); const next = (n + VIEWS.length) % VIEWS.length; change({ view: VIEWS[next]![0] }); (e.currentTarget.children[next] as HTMLElement).focus(); };
  return <div ref={root} className="bench" data-testid="lab" data-mode={mode} data-view={l.view}>
    <div className="strip"><div className="who-am"><h1><A to={`/projects/${card.slug}`}>{card.name}</A></h1><span className="small dim">{v.revisions[0] ? `Revision ${v.revisions[0].number}` : 'No revision yet'}, {v.project.stage}</span></div>
      <div className="views" role="tablist" aria-label="Perspective" onKeyDown={keys}>{VIEWS.map(([k, n]) => <button key={k} role="tab" aria-selected={l.view === k} tabIndex={l.view === k ? 0 : -1} onClick={() => change({ view: k })}>{n}</button>)}</div>
      <div className="row tools"><div className="seg" role="group" aria-label="Workspace mode">{([['living', 'Living'], ['focus', 'Focus']] as [Mode, string][]).map(([k, n]) => <button key={k} aria-pressed={mode === k} title={k === 'focus' ? 'Less movement, more room for the engineering' : 'The engineers move around the invention'} onClick={() => { setMode(k); saveMode(k); }}>{n}</button>)}</div>
        <button className="btn sm" aria-pressed={full} onClick={() => grow(!full)}>{full ? 'Leave full table' : 'Full table'}</button>
        <div className="menu" onKeyDown={(e) => { if (e.key === 'Escape') setMenu(false); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}><button className="btn sm" aria-expanded={menu} onClick={() => setMenu(!menu)}>Layout</button>{menu && <div className="pop"><label className="check"><input type="checkbox" checked={l.side} onChange={(e) => change({ side: e.target.checked })} />Inspector</label><label className="check"><input type="checkbox" checked={l.tool !== null} onChange={(e) => change({ tool: e.target.checked ? 'activity' : null })} />Instrument panel</label><button className="btn sm" onClick={() => { setL({ ...DEFAULT, view: l.view }); setZoom(1); setMenu(false); }}>Reset the layout</button></div>}</div></div></div>
    <div className="desk"><section className="stage" ref={stage} aria-label="Invention" data-shut={l.side ? undefined : ''} data-narrow={box.w < 860 ? '' : undefined}>{body}
      <div className="gauge">{c && <button className="counts" onClick={() => { change({ view: 'diagnostics', side: true }); setPick(null); }} title="Open Diagnostics"><span data-on={c.error > 0} className="e">{c.error} {c.error === 1 ? "error" : "errors"}</span><span data-on={c.warning > 0} className="w">{c.warning} {c.warning === 1 ? "warning" : "warnings"}</span><span data-on={c.unknown > 0} className="u">{c.unknown} unknown</span><span data-on={v.measurements.length > 0} className="m">{v.measurements.length} measured</span></button>}{l.view === 'fabrication' && base && lid && <div className="seg" role="group" aria-label="What to show"><button aria-pressed={!cad} onClick={() => setCad(false)}>Design</button><button aria-pressed={cad} onClick={() => setCad(true)}>Exported model</button></div>}</div>
      {table && title && <div className="foot"><div className="lens">{l.view === 'exploded' && <label className="slide">Separation<input type="range" min={0} max={100} value={Math.round(l.t * 100)} onChange={(e) => change({ t: Number(e.target.value) / 100 })} /></label>}<label className="slide">Turn<input type="range" min={12} max={62} value={Math.round(l.yaw)} onChange={(e) => change({ yaw: Number(e.target.value) })} /></label><button className="btn sm" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom / 1.35))}>−</button><button className="btn sm" aria-label="Zoom in" disabled={zoom > 3.2} onClick={() => setZoom(zoom * 1.35)}>+</button>{zoom > 1 && <button className="btn sm" onClick={() => setZoom(1)}>Show all</button>}</div></div>}
      {(title || !table) && <p className="honest"><strong>{kind}.</strong> {says}{scene.left > 0 ? ` ${scene.left} more parts are not drawn.` : ''}</p>}
      <Crew box={box} ground={ground} scene={scene} project={card.id} quiet={mode === 'focus'} picked={pick?.kind === 'engineer' ? (pick.id as EngineerId) : null} onPick={(id) => choose(pick?.kind === 'engineer' && pick.id === id ? null : { kind: 'engineer', id })} replay={replay} onReplayEnd={endReplay} epoch={`${l.view}${showCad}${l.tool}${mode}${l.side}`} />{replay && <div className="replay" role="status">Replay of recorded jobs. Nothing is running. <button className="btn sm" onClick={endReplay}>Stop</button></div>}
      {!l.side && <button className="btn sm reopen" onClick={() => change({ side: true })}>Inspector</button>}</section>
      {l.side && <><Grip dir="x" value={l.sideW} lo={260} hi={560} label="Inspector width" onChange={(sideW) => change({ sideW })} /><aside className="side" style={{ width: l.sideW }} aria-label="Inspector"><button className="btn plain sm shut" onClick={() => (pick ? setPick(null) : change({ side: false }))}>{pick ? 'Back' : 'Hide'}</button>
        {!pick && l.view === 'fabrication' && doc.enclosure ? <EnclosurePanel s={seen} /> : !pick ? <Overview s={seen} view={l.view} parts={scene.parts} /> : pick.kind === 'part' ? <PartPanel key={pick.id} id={pick.id} scene={scene.parts.find((p) => p.id === pick.id)} s={seen} /> : pick.kind === 'block' ? <BlockPanel id={pick.id} s={seen} /> : pick.kind === 'wire' ? <WirePanel id={pick.id} s={seen} /> : pick.kind === 'enclosure' ? <EnclosurePanel s={seen} /> : pick.kind === 'unknown' ? <UnknownPanel id={pick.id} s={seen} /> : pick.kind === 'engineer' && ENGINEER_IDS.includes(pick.id as EngineerId) ? <EngineerPanel key={pick.id} id={pick.id as EngineerId} scene={scene} project={card.id} onEvidence={setEv} onPart={onTable} /> : null}</aside></>}</div>
    {l.tool && <Grip dir="y" value={l.toolH} lo={140} hi={620} label="Instrument panel height" onChange={(toolH) => change({ toolH })} />}<Dock tool={l.tool} height={l.toolH} onTool={tool} s={seen} scene={scene} part={partOf} onEvidence={setEv} onReplay={setReplay} replaying={!!replay} pick={choose} />
    {ev && <EvidenceDialog id={ev} onClose={() => setEv(null)} />}
  </div>;
}

