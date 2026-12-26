import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FAMILIES } from '../../core/catalog.ts';
import { LEVELS } from '../../core/project.ts';
import type { SimResult } from '../../core/sim.ts';
import { si } from '../../core/units.ts';
import { buildNets, netVolts } from '../../core/wiring.ts';
import { api, catalog, fail, job, post, toast, useBox, type EvidenceFull, type EvidenceRow } from '../api.ts';
import { Budget } from '../ui/Budget.tsx';
import { Findings } from '../ui/Findings.tsx';
import { A, BasisTag, Empty, Source, Status, useBusy, when } from '../ui/kit.tsx';
import { NoteForm, NoteList } from '../ui/Notes.tsx';
import { Compare, Documents, Pins, Ratings } from '../ui/PartFacts.tsx';
import { Plot } from '../ui/Plot.tsx';
import { Revisions } from '../ui/Revisions.tsx';
import type { ToolProps } from './Dock.tsx';
import type { ToolId } from './layout.ts';

const Run = ({ path, label, body }: { path: string; label: string; body?: unknown }) => { const [busy, run] = useBusy(); return <button className="btn sm" disabled={busy} onClick={() => run(async () => { await job(path, body); })}>{busy ? 'Working...' : label}</button>; };

/** The part an instrument looks at: the one picked on the table, or one chosen here. */
function Choose({ p, children }: { p: ToolProps; children: (ref: string) => ReactNode }) {
  const d = p.s.v.project.doc; const ref = d.parts.some((x) => x.ref === p.part) ? p.part! : null;
  if (!d.parts.length) return <Empty action={<A to="/components" className="btn sm">Add parts</A>}>This project has no parts yet.</Empty>;
  return <div className="stack"><label className="row small soft">Part<select className="slim" value={ref ?? ''} onChange={(e) => p.pick(e.target.value ? { kind: 'part', id: e.target.value } : null)}><option value="">Choose one, or pick it on the table</option>{d.parts.map((x) => <option key={x.ref} value={x.ref}>{x.ref}, {x.name}</option>)}</select></label>{ref && children(ref)}</div>;
}
const NoSpec = ({ r }: { r: string }) => <p className="soft">{r} is not tied to a catalogue part, so nothing is documented about it. Choose an exact part under <A to="/components">Components</A>.</p>;

function Power({ s, part }: ToolProps) {
  if (!s.a) return <p className="soft">Calculating...</p>; const mine = s.v.project.doc.parts.find((x) => x.ref === part)?.railId; const rails = [...s.a.rails].sort((a, b) => Number(b.rail.id === mine) - Number(a.rail.id === mine));
  return <div className="stack"><div className="row"><Source kind="Calculated">From published and entered currents. Not a measurement.</Source><Run path={`/projects/${s.v.project.id}/budget`} label="Record as evidence" /></div><div className="spread"><Budget rails={rails} /></div></div>;
}
function Volts({ s, part, pick }: ToolProps) {
  const d = s.v.project.doc; const nets = useMemo(() => buildNets(d, s.spec), [d, s.spec]); const list = nets.filter((n) => !part || n.pins.some((p) => p.ref === part)); const read = s.v.measurements.filter((m) => m.unit === 'V');
  return <div className="cols gearing"><div className="stack"><Source kind="Documented">The voltage each net should carry, from the pins that feed it. Nothing here was measured.</Source>{list.length ? <div className="scroll"><table><thead><tr><th>Net</th><th className="r">Should be</th><th>Fed by</th><th>Pins</th></tr></thead><tbody>{list.map((n) => { const v = netVolts(n); return <tr key={n.id}><td>{n.name}</td><td className="r">{n.kind === 'ground' ? '0 V' : v.length ? [...new Set(v.map((x) => `${x.volts} V`))].join(', ') : <span className="dim">{n.kind === 'signal' ? 'a signal' : 'unknown'}</span>}</td><td className="small">{v.map((x) => x.from).join(', ') || (n.kind === 'power' ? 'no documented source pin' : '')}</td><td className="small">{n.pins.map((p, i) => <span key={`${p.ref}.${p.pin}`}>{i > 0 && ', '}<button className="link" onClick={() => pick({ kind: 'part', id: p.ref })}>{p.ref}</button> {p.pin}</span>)}</td></tr>; })}</tbody></table></div> : <Empty>{part ? `Nothing is wired to ${part} yet.` : 'Nothing is wired yet.'}</Empty>}</div>
    <div className="stack"><Source kind="Measured">Readings you took yourself.</Source>{read.length ? <ul className="list small">{read.map((m) => <li key={m.id}><strong>{m.value} V</strong> {m.name}<div className="dim">{m.expected === null ? 'No expected value given' : `Expected ${m.expected} V`}, {m.instrument}{m.confirmed ? '' : ', not confirmed by you'}</div></li>)}</ul> : <p className="small soft">No voltage has been recorded. The actual voltages are unknown.</p>}<A to="/experiments" className="btn sm">Record a reading</A></div></div>;
}
function Pinout(p: ToolProps) {
  const wires = p.s.v.project.doc.connections;
  return <Choose p={p}>{(r) => { const spec = p.s.spec(p.s.v.project.doc.parts.find((x) => x.ref === r)!.componentId); if (!spec) return <NoSpec r={r} />; return <Pins p={spec} used={(pin) => wires.filter((c) => (c.from.ref === r && c.from.pin === pin) || (c.to.ref === r && c.to.pin === pin)).map((c) => { const o = c.from.ref === r && c.from.pin === pin ? c.to : c.from; return <div key={c.id}><button className="link" onClick={() => p.pick({ kind: 'wire', id: c.id })}>{o.ref} {o.pin}</button></div>; })} />; }}</Choose>;
}
function Datasheet(p: ToolProps) {
  return <Choose p={p}>{(r) => { const spec = p.s.spec(p.s.v.project.doc.parts.find((x) => x.ref === r)!.componentId); if (!spec) return <NoSpec r={r} />; return <div className="cols gearing"><Ratings p={spec} /><div className="stack"><div><strong>{spec.name}</strong><p className="small soft">{spec.manufacturer}, {spec.mpn}</p></div><Documents p={spec} /><p className="small dim">The documents stay on the maker's website and open in a new tab.</p>{spec.notes.length > 0 && <ul className="small stack tight">{spec.notes.map((n) => <li key={n}>{n}</li>)}</ul>}<A to={`/components/${spec.id}`} className="btn sm">Open in Components</A></div></div>; }}</Choose>;
}
function Catalogue({ s, part, pick }: ToolProps) {
  const cat = useBox(catalog); const [q, setQ] = useState(''); const [id, setId] = useState<string | null>(null); const here = s.v.project.doc.parts.find((x) => x.ref === part); const mine = s.spec(here?.componentId);
  const hits = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return (cat?.parts ?? []).filter((x) => (w.length ? w.every((k) => `${x.name} ${x.mpn} ${x.manufacturer} ${FAMILIES[x.family]} ${x.interfaces.join(' ')}`.toLowerCase().includes(k)) : !mine || x.family === mine.family)).slice(0, 40); }, [cat, q, mine]);
  const seen = cat?.parts.find((x) => x.id === id); const pair = [mine, seen].filter((x, i, a): x is NonNullable<typeof x> => !!x && a.indexOf(x) === i);
  return <div className="cols finder"><div className="stack tight"><input aria-label="Search the catalogue" placeholder="Name, part number or function" value={q} onChange={(e) => setQ(e.target.value)} />{!q && mine && <p className="small dim">Showing the same kind of part as {part}.</p>}<ul className="list small">{hits.map((x) => <li key={x.id}><button className="link" aria-pressed={x.id === id} onClick={() => setId(x.id === id ? null : x.id)}>{x.name}</button><div className="dim">{x.manufacturer}, {x.mpn}</div></li>)}</ul>{!hits.length && <p className="small soft">No part matches.</p>}</div>
    <div className="stack">{pair.length ? <><Source kind="Documented">{pair.length > 1 ? `${part} next to ${seen!.name}.` : `${pair[0]!.name}.`} Every value links to its source under Components.</Source><Compare parts={pair} /><div className="row">{pair.map((x) => <A key={x.id} to={`/components/${x.id}`} className="btn sm">Open {x.name}</A>)}{here && <button className="btn sm" onClick={() => pick(null)}>Clear the selection</button>}</div></> : <p className="soft">Choose a part from the list. Pick one on the table first to compare the two.</p>}</div></div>;
}
function Size({ s, scene, part, pick }: ToolProps) {
  const e = s.v.project.doc.enclosure;
  return <div className="cols gearing"><div className="stack"><Source kind="Documented">Published outlines in millimetres. Measure the real part before you print anything.</Source>{scene.parts.length ? <div className="scroll"><table><thead><tr><th>Part</th><th className="r">Length</th><th className="r">Width</th><th className="r">Height</th><th>Basis</th></tr></thead><tbody>{scene.parts.map((x) => { const d = s.spec(s.v.project.doc.parts.find((q) => q.ref === x.id)?.componentId)?.dims; return <tr key={x.id} aria-selected={x.id === part}><td><button className="link" onClick={() => pick({ kind: 'part', id: x.id })}>{x.id}</button> {x.label}</td>{([x.real?.l, x.real?.w, x.real?.h] as const).map((n, i) => <td key={i} className="r">{n ?? <span className="dim">unknown</span>}</td>)}<td><BasisTag b={x.real ? d?.basis ?? 'user' : 'unknown'} /></td></tr>; })}</tbody></table></div> : <Empty>No parts to measure yet.</Empty>}</div>
    <div className="stack"><Source kind="Your design">The enclosure.</Source>{e ? <><dl className="facts small"><dt>Inside</dt><dd>{e.inner.l} × {e.inner.w} × {e.inner.h} mm</dd><dt>Outside</dt><dd>{+(e.inner.l + 2 * e.wall).toFixed(2)} × {+(e.inner.w + 2 * e.wall).toFixed(2)} × {+(e.inner.h + e.floor + e.lid).toFixed(2)} mm</dd><dt>Fit gap</dt><dd>{e.fitGap} mm <BasisTag b={e.fitGapBasis} short /></dd></dl><div className="row"><button className="btn sm" onClick={() => pick({ kind: 'enclosure', id: 'enclosure' })}>Inspect it</button><A to="/fabrication" className="btn sm">Edit it</A></div></> : <p className="small soft">This project has no enclosure yet. <A to="/fabrication">Design one</A></p>}</div></div>;
}
function Rules({ s, pick }: ToolProps) {
  if (!s.a) return <p className="soft">Checking...</p>; const last = s.v.evidence.find((e) => e.kind === 'validation');
  return <div className="stack"><div className="row"><Source kind="Calculated">{s.a.checks.rulesRun.length} rules, run on the current design. {last ? `Last recorded ${when(last.created)}${last.docVersion === s.v.project.version ? '' : ', for an older version'}.` : 'Never recorded as evidence.'}</Source><Run path={`/projects/${s.v.project.id}/validate`} label="Run and record" /></div><Findings r={s.a.checks} onPick={(f) => { const r = f.refs[0]; if (r) pick({ kind: 'part', id: r }); }} /></div>;
}
const Notes = ({ s, part }: ToolProps) => <div className="cols gearing"><div><NoteList v={s.v} /></div><NoteForm key={part ?? ''} id={s.v.project.id} rows={3} about={s.v.project.doc.parts.some((x) => x.ref === part) ? part : null} /></div>;

/** Loads the full record of the chosen evidence. The newest one is chosen at first. */
function useRecord(list: EvidenceRow[]): [EvidenceFull | null, string | null, (id: string) => void] {
  const [want, setWant] = useState<string | null>(null); const [e, set] = useState<EvidenceFull | null>(null); const id = list.find((x) => x.id === want)?.id ?? list[0]?.id ?? null;
  useEffect(() => { let on = true; if (!id) { set(null); return; } api<EvidenceFull>(`/evidence/${id}`).then((r) => { if (on) set(r); }).catch(fail); return () => { on = false; }; }, [id]);
  return [e?.id === id ? e : null, id, setWant];
}
const Records = ({ list, id, onPick, label }: { list: EvidenceRow[]; id: string | null; onPick: (id: string) => void; label: string }) => <select className="slim" aria-label={label} value={id ?? ''} onChange={(e) => onPick(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.title}, {x.tool}, {when(x.created)}</option>)}</select>;
function Waves({ s, onEvidence }: ToolProps) {
  const list = s.v.evidence.filter((e) => e.kind === 'simulation'); const [e, id, set] = useRecord(list); const r = e?.outputs as unknown as SimResult | undefined;
  if (!list.length) return <Empty action={<A to="/experiments" className="btn sm">Run a simulation</A>}>No simulation has been recorded for this project, so there is nothing to draw.</Empty>;
  return <div className="stack"><div className="row"><Records list={list} id={id} onPick={set} label="Recorded simulation" />{e && <button className="btn sm" onClick={() => onEvidence(e.id)}>Open evidence</button>}</div>{e && r && <div className="cols gearing"><div className="stack tight"><Source kind="Simulated">{e.tool} {e.toolVersion}. {LEVELS[e.level].says}</Source><Plot r={r} /></div><div className="stack"><table><tbody>{r.table.map((t, i) => <tr key={i}><td>{t.label}</td><td className="r">{t.value}</td></tr>)}</tbody></table><div><h3>What it leaves out</h3><ul className="small soft">{r.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div></div></div>}</div>;
}
const STEPS = (lo: number, hi: number) => { const out: number[] = []; for (let e = lo; e <= hi; e++) for (const k of [1, 2, 5]) out.push(Number(`${k}e${e}`)); return out; };
const TB = STEPS(-7, 1); const VD = STEPS(-3, 1); const nice = (all: number[], x: number) => all.find((s) => s >= x * 0.999) ?? all.at(-1)!;
/** Shows recorded voltage signals over time with the controls of an oscilloscope. It never makes up a trace. */
function Scope({ s, onEvidence }: ToolProps) {
  const list = s.v.evidence.filter((e) => e.kind === 'simulation' && ['RC timing', 'Sensor sampling'].includes(e.title)); const [e, id, set] = useRecord(list); const r = e?.outputs as unknown as SimResult | undefined; const waves = r?.xUnit === 's' ? r.series.filter((x) => x.unit === 'V' && x.points.length > 1) : [];
  const end = Math.max(0, ...waves.flatMap((w) => [w.points.at(-1)![0]])); const top = Math.max(0, ...waves.flatMap((w) => w.points.map((p) => p[1]))); const [tb, setTb] = useState<number | null>(null); const [vd, setVd] = useState<number | null>(null); const [x, setX] = useState(35); useEffect(() => { setTb(null); setVd(null); }, [id]);
  const T = tb ?? nice(TB, end / 10); const V = vd ?? nice(VD, top / 6.5); const [W, H] = [600, 320]; const at = (x / 100) * T * 10; const INK = ['#1fa3b3', '#e07a3f'];
  const value = (pts: [number, number][]) => { const i = pts.findIndex((p) => p[0] >= at); if (i < 0) return null; if (i === 0) return pts[0]![1]; const [a, b] = [pts[i - 1]!, pts[i]!]; return a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0] || 1); };
  if (!list.length) return <Empty action={<A to="/experiments" className="btn sm">Simulate a signal</A>}>No signal has been recorded. ALCHEMAX cannot read a real oscilloscope yet, and it never draws a made-up trace. Simulate RC timing or sensor sampling to see one here.</Empty>;
  if (!e || !waves.length) return <p className="soft">Loading the recording...</p>;
  return <div className="screened"><div className="scope"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${waves.map((w) => w.name).join(' and ')}, simulated voltage over time`}><defs><clipPath id="scope-screen"><rect width={W} height={H} /></clipPath></defs>{Array.from({ length: 9 }, (_, i) => <path key={`v${i}`} d={`M${(i + 1) * 60} 0V${H}`} className="grid" />)}{Array.from({ length: 7 }, (_, i) => <path key={`h${i}`} d={`M0 ${(i + 1) * 40}H${W}`} className={i === 6 ? 'grid zero' : 'grid'} />)}<text x={6} y={274}>0 V</text><g clipPath="url(#scope-screen)">{waves.map((w, i) => <path key={w.name} d={w.points.map((p, k) => `${k ? 'L' : 'M'}${((p[0] / T) * 60).toFixed(1)} ${(280 - (p[1] / V) * 40).toFixed(1)}`).join('')} fill="none" stroke={INK[i % 2]} strokeWidth={2} />)}<path d={`M${x * 6} 0V${H}`} className="cursor" /></g></svg></div>
    <div className="stack tight"><Source kind="Simulated">{e.tool} {e.toolVersion}. Not a capture from a real circuit.</Source><Records list={list} id={id} onPick={set} label="Recorded signal" /><div className="row"><label className="f grow">Time per square<select value={T} onChange={(z) => setTb(Number(z.target.value))}>{TB.map((k) => <option key={k} value={k}>{si(k, 's')}</option>)}</select></label><label className="f grow">Volts per square<select value={V} onChange={(z) => setVd(Number(z.target.value))}>{VD.map((k) => <option key={k} value={k}>{si(k, 'V')}</option>)}</select></label></div><label className="slide small">Cursor<input type="range" min={0} max={100} value={x} onChange={(z) => setX(Number(z.target.value))} /></label><dl className="facts small"><dt>At</dt><dd>{si(at, 's')}</dd>{waves.map((w, i) => { const y = value(w.points); return <div key={w.name} style={{ display: 'contents' }}><dt><i className="swatch" style={{ background: INK[i % 2] }} /> {w.name}</dt><dd>{y === null ? 'no data here' : si(y, 'V')}</dd></div>; })}</dl><button className="btn sm" onClick={() => onEvidence(e.id)}>Open evidence</button></div></div>;
}
const BUILDS = ['host-test', 'syntax-check', 'object-compile', 'firmware-build'];
function Compiler({ s, onEvidence }: ToolProps) {
  const list = s.v.evidence.filter((e) => BUILDS.includes(e.kind)); const [e, id, set] = useRecord(list); const pid = s.v.project.id; const [files, setFiles] = useState<number | null>(null); useEffect(() => { let on = true; api<{ files: unknown[] }>(`/projects/${pid}/firmware`).then((r) => { if (on) setFiles(r.files.length); }).catch(fail); return () => { on = false; }; }, [pid]);
  const out = e?.outputs as { log?: string; exitCode?: number | null } | undefined;
  return <div className="stack"><div className="row">{list.length > 0 && <Records list={list} id={id} onPick={set} label="Recorded build" />}{!!files && <Run path={`/projects/${pid}/firmware/build`} body={{ tool: 'host-cc' }} label="Run the logic tests here" />}<A to="/firmware" className="btn sm">Open Firmware</A>{e && <button className="btn sm" onClick={() => onEvidence(e.id)}>Open evidence</button>}</div>
    {e ? <><Source kind="Recorded">{e.title}, {e.tool} {e.toolVersion}. {LEVELS[e.level].says}</Source><p className="row small"><Status s={e.outcome} />{out?.exitCode !== undefined && out.exitCode !== null && <span className="dim">exit code {out.exitCode}</span>}</p><pre className="log">{out?.log || 'The tool printed nothing.'}</pre></> : <Empty>{files ? 'Nothing has been compiled or tested yet.' : 'This project has no firmware yet. Set it up under Firmware.'}</Empty>}</div>;
}
interface Scan { ports: { path: string; hint: string }[]; usb: { name: string; vendor: string; likely: string | null }[]; note: string }
function Serial({ s, onEvidence }: ToolProps) {
  const [r, set] = useState<Scan | null>(null); const [busy, run] = useBusy(); const list = s.v.evidence.filter((e) => e.kind === 'simulation' && e.title === 'Serial command dialogue'); const [e, id, pick] = useRecord(list); const sim = e?.outputs as unknown as SimResult | undefined;
  const scan = () => run(async () => { try { const x = await post<{ scan: Scan }>('/devices/scan'); set(x.scan); toast('Listed. Nothing was opened.', 'good'); } catch (x) { fail(x); } });
  return <div className="cols gearing"><div className="stack"><Source kind="Simulated">A pretend device that answers commands. No board is involved.</Source>{sim && e ? <><div className="row"><Records list={list} id={id} onPick={pick} label="Recorded dialogue" /><button className="btn sm" onClick={() => onEvidence(e.id)}>Open evidence</button></div><div className="term" role="region" aria-label="Simulated dialogue" tabIndex={0}>{sim.table.map((t, i) => <p key={i}><span className="dim">{t.label}</span> {t.value}</p>)}</div></> : <Empty action={<A to="/experiments" className="btn sm">Simulate a dialogue</A>}>No dialogue has been simulated for this project.</Empty>}</div>
    <div className="stack"><Source kind="Recorded">Devices on this computer. ALCHEMAX lists ports but does not open them, so it cannot show live serial output yet.</Source><button className="btn sm" disabled={busy} onClick={scan}>{busy ? 'Looking...' : 'List connected devices'}</button>{r && <ul className="list small">{[...r.ports.map((x) => [x.path, x.hint]), ...r.usb.map((x) => [x.name, x.likely ?? x.vendor])].map(([a, b], i) => <li key={i}><strong>{a}</strong><div className="dim">{b}</div></li>)}{!r.ports.length && !r.usb.length && <li>{r.note || 'Nothing is connected.'}</li>}</ul>}</div></div>;
}

const ALL: Partial<Record<ToolId, (p: ToolProps) => ReactNode>> = { power: Power, volts: Volts, pins: Pinout, datasheet: Datasheet, parts: Catalogue, size: Size, rules: Rules, scope: Scope, waves: Waves, compiler: Compiler, serial: Serial, notes: Notes, compare: ({ s, pick }) => <Revisions v={s.v} onPart={(id) => pick({ kind: 'part', id })} /> };
/** One instrument by name. Loaded the first time an instrument is opened. */
export default function Instrument({ tool, ...p }: ToolProps & { tool: ToolId }) { const T = ALL[tool]; return T ? <T key={tool} {...p} /> : null; }
