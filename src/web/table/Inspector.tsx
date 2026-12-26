import type { ReactNode } from 'react';
import { ratingText, isController, type CatalogPart, type RatingKey } from '../../core/catalog.ts';
import type { Finding } from '../../core/checks.ts';
import type { ScenePart } from '../../core/scene.ts';
import { SIGNAL_NAME } from '../ui/Wiring.tsx';
import type { Analysis, ProjectView } from '../api.ts';
import { Budget } from '../ui/Budget.tsx';
import { FindingBody } from '../ui/Findings.tsx';
import { A, BasisTag, Ext, Status } from '../ui/kit.tsx';
import type { ToolId, ViewId } from './layout.ts';

export type Pick = { kind: 'part' | 'block' | 'wire' | 'engineer' | 'unknown'; id: string } | { kind: 'enclosure'; id: 'enclosure' };
export interface Seen { v: ProjectView; a: Analysis | null; spec: (id: string | undefined) => CatalogPart | undefined; pick: (p: Pick | null) => void; tool: (t: ToolId) => void }

/** What is not known about a part, and what would settle it. */
const GAPS: [RatingKey, string, string][] = [
  ['supplyV', 'Supply voltage range', 'The recommended operating conditions in the maker\'s datasheet.'],
  ['logicV', 'Logic level', 'The input and output levels in the maker\'s datasheet.'],
  ['supplyMa', 'Own current draw', 'A published figure, or your own reading with a meter in series.'],
];
export function gapsOf(part: { componentId?: string | undefined; typMa?: number | undefined; peakMa?: number | undefined }, spec: CatalogPart | undefined): { what: string; how: string }[] {
  if (!spec) return [{ what: 'The exact part', how: 'Choose a catalogue part or enter your own. Ratings belong to one exact variant.' }];
  if (['passive', 'button', 'encoder', 'led', 'connector'].includes(spec.family)) return [];
  const known = (k: RatingKey) => { const r = spec.ratings[k]; return !!r && r.basis !== 'unknown'; };
  return [...GAPS.filter(([k]) => !known(k) && !(k === 'supplyMa' && (part.typMa !== undefined || part.peakMa !== undefined)) && !(spec.family === 'power' && k !== 'supplyV') && !(spec.family === 'fan' && k === 'logicV')).map(([, what, how]) => ({ what, how })), ...(!spec.dims || spec.dims.basis === 'unknown' ? [{ what: 'Outline', how: 'The mechanical drawing, or your own calipers.' }] : [])];
}
const Section = ({ title, children, open = true, n }: { title: string; children: ReactNode; open?: boolean; n?: number }) => <details className="fold" open={open}><summary>{title}{n !== undefined && <span className="dim num"> {n}</span>}</summary><div className="stack tight">{children}</div></details>;
export { Section };
const FindingRow = ({ f }: { f: Finding }) => <details className="find"><summary><Status s={f.severity} label="" /><span>{f.title}</span></summary><FindingBody f={f} /></details>;

export function PartPanel({ id, scene, s }: { id: string; scene: ScenePart | undefined; s: Seen }) {
  const d = s.v.project.doc; const p = d.parts.find((x) => x.ref === id); if (!p) return <p className="soft">{id} is no longer in this project.</p>;
  const spec = s.spec(p.componentId); const rail = d.rails.find((r) => r.id === p.railId); const wires = d.connections.filter((c) => c.from.ref === id || c.to.ref === id); const finds = s.a?.checks.findings.filter((f) => f.refs.includes(id)) ?? []; const gaps = gapsOf(p, spec); const boot = isController(spec);
  const facts = (['supplyV', 'logicV', 'ioMaxV', 'supplyMa', 'outputV', 'outputMaxMa', 'forwardV', 'forwardMa', 'resistanceOhm', 'powerW'] as RatingKey[]).filter((k) => spec?.ratings[k]); const NAME: Partial<Record<RatingKey, string>> = { supplyV: 'Supply', logicV: 'Logic level', ioMaxV: 'Highest pin voltage', supplyMa: 'Own current', outputV: 'Output', outputMaxMa: 'Output limit', forwardV: 'Forward voltage', forwardMa: 'Forward current', resistanceOhm: 'Resistance', powerW: 'Power rating' };
  return <div className="stack">
    <header className="stack tight"><h2>{scene?.label ?? p.name}</h2><p className="soft small">{p.ref}, {p.name}{p.qty > 1 ? `, ${p.qty} of them` : ''}</p>{p.status !== 'accepted' && <p className="small dim">{p.status === 'proposed' ? 'Proposed. You have not accepted this part yet.' : p.status}</p>}</header>
    <div className="row acts"><button className="btn sm" onClick={() => s.tool('datasheet')}>Datasheet</button><button className="btn sm" onClick={() => s.tool('pins')}>Pins</button><A to="/electronics" className="btn sm">Wiring</A>{boot && <A to="/firmware" className="btn sm">Firmware</A>}</div>
    <Section title="Electrical"><dl className="facts small"><dt>Rail</dt><dd>{rail ? `${rail.name}, ${rail.volts} V` : 'none assigned'}</dd>{(p.typMa !== undefined || p.peakMa !== undefined) && <><dt>Current here</dt><dd>{p.typMa ?? '?'} mA typical, {p.peakMa ?? '?'} mA peak <BasisTag b={p.currentBasis} short /></dd></>}{facts.map((k) => <div key={k} style={{ display: 'contents' }}><dt>{NAME[k]}</dt><dd>{ratingText(k, spec!.ratings[k])} <BasisTag b={spec!.ratings[k]!.basis} short /></dd></div>)}</dl></Section>
    {(gaps.length > 0 || finds.length > 0) && <Section title="Open questions" n={gaps.length + finds.length}>{finds.map((f) => <FindingRow key={f.id} f={f} />)}{gaps.map((g) => <details key={g.what} className="find"><summary><Status s="unknown" label="" /><span>{g.what} is not documented here</span></summary><p className="small">What would settle it: {g.how}</p></details>)}</Section>}
    <Section title="Connections" n={wires.length} open={wires.length > 0 && wires.length < 9}>{wires.length ? <ul className="list small">{wires.map((c) => { const [me, you] = c.from.ref === id ? [c.from, c.to] : [c.to, c.from]; return <li key={c.id}><button className="link" onClick={() => s.pick({ kind: 'wire', id: c.id })}>{me.pin} to {you.ref} {you.pin}</button> <span className="dim">{SIGNAL_NAME[c.signal]}</span></li>; })}</ul> : <p className="small soft">Nothing is wired to it yet.</p>}</Section>
    <Section title="This drawing" open={false}><p className="small">{scene?.real ? <>The outline follows a published size of {scene.real.l} × {scene.real.w}{scene.real.h ? ` × ${scene.real.h}` : ''} mm. {scene.outlineSrc && <Ext href={scene.outlineSrc}>Where that comes from</Ext>}</> : 'No document gives its size, so a stand-in outline is shown with dashed edges.'}{scene && scene.grow > 1.05 ? ` It is drawn ${scene.grow.toFixed(1)} times larger than life so you can see it.` : ''}{scene?.real && !scene.real.h ? ' Its height is not published, so the height is a stand-in.' : ''} The details on it are illustrative.</p></Section>
  </div>;
}
export function BlockPanel({ id, s }: { id: string; s: Seen }) {
  const d = s.v.project.doc; const b = d.blocks.find((x) => x.id === id); if (!b) return <p className="soft">This block is no longer in the project.</p>; const links = d.links.filter((l) => l.from === id || l.to === id); const name = (k: string) => d.blocks.find((x) => x.id === k)?.label ?? k;
  return <div className="stack"><header className="stack tight"><h2>{b.label}</h2><p className="small soft">System block, {b.kind}</p></header><p className="small">No physical part stands for this block yet, so it has no ratings and nothing to draw on the table.</p><Section title="Links" n={links.length}><ul className="list small">{links.map((l) => <li key={l.id}><button className="link" onClick={() => { const o = l.from === id ? l.to : l.from; const r = d.blocks.find((x) => x.id === o)?.partRef; s.pick(r ? { kind: 'part', id: r } : { kind: 'block', id: o }); }}>{name(l.from === id ? l.to : l.from)}</button> <span className="dim">{l.kind}{l.label ? `, ${l.label}` : ''}</span></li>)}</ul></Section><A to={`/projects/${s.v.project.slug}/architecture`} className="btn sm">Edit the architecture</A></div>;
}
export function WirePanel({ id, s }: { id: string; s: Seen }) {
  const c = s.v.project.doc.connections.find((x) => x.id === id); if (!c) return <p className="soft">This connection is no longer in the project.</p>; const finds = s.a?.checks.findings.filter((f) => f.connections.includes(id)) ?? []; const net = s.a?.nets.find((n) => n.connections.includes(id));
  return <div className="stack"><header className="stack tight"><h2>{SIGNAL_NAME[c.signal]} connection</h2><p className="small soft">{c.status === 'provisional' ? 'Provisional. Review it before you build it.' : 'You reviewed this connection.'}</p></header><dl className="facts small">{[c.from, c.to].map((e, i) => <div key={i} style={{ display: 'contents' }}><dt>{i ? 'To' : 'From'}</dt><dd><button className="link" onClick={() => s.pick({ kind: 'part', id: e.ref })}>{e.ref}</button> {e.pin}</dd></div>)}{net && <><dt>Net</dt><dd>{net.name}, {net.pins.length} pins</dd></>}</dl>{finds.length ? <Section title="Findings" n={finds.length}>{finds.map((f) => <FindingRow key={f.id} f={f} />)}</Section> : <p className="small soft">No rule has anything to say about this connection. That is not proof that it works.</p>}<A to="/electronics" className="btn sm">Edit the wiring</A></div>;
}
export function EnclosurePanel({ s }: { s: Seen }) {
  const e = s.v.project.doc.enclosure; if (!e) return <p className="soft">This project has no enclosure yet.</p>; const last = s.v.evidence.find((x) => x.kind === 'enclosure'); const files = last ? s.v.artifacts.filter((a) => a.evidenceId === last.id) : [];
  return <div className="stack"><header className="stack tight"><h2>Enclosure</h2><p className="small soft">Your parametric design. Edit it under Fabrication.</p></header><dl className="facts small"><dt>Inside</dt><dd>{e.inner.l} × {e.inner.w} × {e.inner.h} mm</dd><dt>Wall, floor, lid</dt><dd>{e.wall}, {e.floor}, {e.lid} mm</dd><dt>Fit gap</dt><dd>{e.fitGap} mm <BasisTag b={e.fitGapBasis} short /></dd><dt>Boards</dt><dd>{e.boards.map((b) => b.name).join(', ') || 'none placed'}</dd><dt>Openings</dt><dd>{e.cutouts.map((c) => c.name).join(', ') || 'none'}</dd></dl>
    <Section title="Exported files" n={files.length}>{files.length ? <><p className="small soft">{last!.docVersion === s.v.project.version ? 'Built from the current design.' : 'Built from an older version of the design.'} Geometry only: nothing has been printed or measured.</p><ul className="list small">{files.map((f) => <li key={f.id}><a href={`/api/artifacts/${f.id}`}>{f.path.split('/').pop()}</a></li>)}</ul></> : <p className="small soft">No model has been exported yet.</p>}</Section><div className="row acts"><A to="/fabrication" className="btn sm">Open Fabrication</A><button className="btn sm" onClick={() => s.tool('size')}>Dimensions</button></div></div>;
}
export function UnknownPanel({ id, s }: { id: string; s: Seen }) {
  const u = s.v.project.doc.unknowns.find((x) => x.id === id); if (!u) return <p className="soft">This question is no longer open.</p>; const note = (u as { note?: string }).note;
  const t = u.text.toLowerCase(); const how = /temperature|heat|thermal|warm/.test(t) ? 'A temperature reading taken after the time and load the question names. A calculation can only narrow it down.' : /\bcurrent\b|\bdraws?\b|\bdrawn\b/.test(t) ? 'A figure from the maker, or a current reading that you take on the bench while the part does the work in question. Enter it under Experiments, with the instrument and the conditions.' : /budget|price|cost/.test(t) ? 'Prices you looked up, with the date. ALCHEMAX does not fetch prices.' : /which|choose|whether/.test(t) ? 'A decision or a trial by you. Note the reason in the notebook, so it can be found later.' : 'A maker\'s document, or a reading or trial of your own.';
  return <div className="stack"><header className="stack tight"><h2>Open question</h2><BasisTag b={u.basis} /></header><p>{u.text}</p>{note && <p className="small soft">{note}</p>}<Section title="What evidence is missing"><p className="small">{how}</p><p className="small soft">Until then the rules and budgets leave it out and say so.</p></Section><A to={`/projects/${s.v.project.slug}/requirements`} className="btn sm">Open the list</A></div>;
}
/** Nothing picked: what the project as a whole has to say in this perspective. */
export function Overview({ s, view, parts }: { s: Seen; view: ViewId; parts: { id: string; label: string }[] }) {
  const d = s.v.project.doc; const c = s.a?.checks; const open = d.checks.filter((x) => x.status === 'pending'); const failed = [...d.checks.filter((x) => x.status === 'fail').map((x) => x.text), ...s.v.evidence.filter((e) => e.outcome === 'fail').slice(0, 5).map((e) => e.title)];
  const name = (id: string) => parts.find((p) => p.id === id)?.label ?? id;
  return <div className="stack"><header className="stack tight"><h2>{view === 'electrical' ? 'Power and rules' : view === 'diagnostics' ? 'What is proven' : view === 'fabrication' ? 'Fabrication' : 'This project'}</h2>{view !== 'electrical' && view !== 'diagnostics' && <p className="small soft">{d.summary}</p>}</header>
    {view === 'electrical' && s.a && <Budget rails={s.a.rails} />}
    {(view === 'electrical' || view === 'diagnostics') && c && <Section title="Rule findings" n={c.findings.length}>{c.findings.length ? c.findings.map((f) => <FindingRow key={f.id} f={f} />) : <p className="small soft">No rule was broken in {c.rulesRun.length} rules. {c.limits}</p>}</Section>}
    {failed.length > 0 && <Section title="Failed" n={failed.length}><ul className="list small">{failed.map((x, i) => <li key={i} className="row" style={{ flexWrap: 'nowrap' }}><Status s="fail" label="" />{x}</li>)}</ul></Section>}
    {view === 'diagnostics' && <Section title="Measured by you" n={s.v.measurements.length}>{s.v.measurements.length ? <ul className="list small">{s.v.measurements.slice(0, 8).map((m) => <li key={m.id}><Status s={m.verdict} label="" /> {m.name}: <strong className="num">{m.value} {m.unit}</strong></li>)}</ul> : <p className="small soft">Nothing yet. Every statement about the real device is still a prediction.</p>}</Section>}
    <Section title="Open questions" n={d.unknowns.length}>{d.unknowns.length ? <ul className="list small">{d.unknowns.map((u) => <li key={u.id}><button className="link quiet" onClick={() => s.pick({ kind: 'unknown', id: u.id })}>{u.text}</button></li>)}</ul> : <p className="small soft">None written down.</p>}</Section>
    <Section title="Checks still to do" n={open.length} open={view === 'diagnostics'}>{open.length ? <ul className="list small">{open.slice(0, 12).map((x) => <li key={x.id}>{x.text}</li>)}</ul> : <p className="small soft">No open checks.</p>}</Section>
    {view !== 'diagnostics' && view !== 'electrical' && <Section title="Parts" n={d.parts.length} open={false}><ul className="list small">{d.parts.map((p) => <li key={p.ref}><button className="link quiet" onClick={() => s.pick({ kind: 'part', id: p.ref })}>{name(p.ref)} <span className="dim">{p.ref}</span></button></li>)}</ul></Section>}
  </div>;
}
