import { useEffect, useMemo, useState } from 'react';
import { inventionPlan } from '../../core/inventplan.ts';
import type { OwnedRow } from '../../core/owned.ts';
import type { ProjectDoc } from '../../core/project.ts';
import type { DraftView } from '../../server/drafts.ts';
import { api, catalog, fail, loadState, post, useBox } from '../api.ts';
import { BasisTag, Status, useBusy } from '../ui/kit.tsx';
import { PartPic } from '../ui/PartPic.tsx';
import { visit } from '../visit.ts';
import { loadRoom } from './store.ts';

const Fold = ({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) => <details className="fold" open={open}><summary>{title}</summary>{children}</details>;
/** The plan across the workbenches for a design that is still a draft. It is worked out here from the same records as everywhere else, and it changes nothing. A warning stands outside its fold, so that it is read also when the fold is closed. */
export function PlanView({ doc }: { doc: ProjectDoc }) {
  const lib = useBox(catalog); const [owned, setOwned] = useState<OwnedRow[]>([]); useEffect(() => { let live = true; api<{ items: OwnedRow[] }>('/owned').then((x) => { if (live) setOwned(x.items); }, () => {}); return () => { live = false; }; }, []);
  const plan = useMemo(() => { if (!lib) return null; const by = new Map(lib.parts.map((p) => [p.id, p])); try { return inventionPlan(doc, (id) => (id ? by.get(id) : undefined), owned, { all: lib.parts }); } catch { return null; } }, [doc, lib, owned]);
  if (!plan) return <p className="small soft" role="status">The plan across the workbenches cannot be shown yet.</p>;
  return <section className="stack tight" aria-label="The plan across the workbenches"><h4>The whole plan, for you to look at</h4><p className="small soft">Worked out by rules from the records. Nothing of it is in a project yet, and nothing was built or measured. {plan.items.length > 0 && `After you create the project, it can be prepared as ${plan.items.length} items that you decide one by one: say "Complete the plan".`}</p>
    {/* The open questions of the design stand beside this plan already, on the card and on the review page. Here only what the plan adds to them is listed, so nothing is said twice. */ plan.sections.map((s) => (s.id !== 'questions' ? s : { ...s, lines: s.lines.filter((x) => !doc.unknowns.some((u) => x === u.text || x.startsWith(u.text))) })).filter((s) => s.lines.length > 0 || s.warn.length > 0).map((s) => <div key={s.id} className="stack tight"><Fold title={`${s.title}${s.warn.length ? `, ${s.warn.length} to mind` : ''}`} open={s.id === 'questions'}><p className="small dim">{s.basis}</p><ul className="marks">{s.lines.map((x, i) => <li key={i}>{x}</li>)}</ul></Fold>{s.warn.length > 0 && <ul className="marks" aria-label={`To mind: ${s.title}`}>{s.warn.map((x, i) => <li key={i} data-tone="open">{x}</li>)}</ul>}</div>)}
    {plan.left.length > 0 && <p className="small t-unknown">Not in the plan, because it could not be applied: {plan.left.join('; ')}</p>}</section>;
}
/** An invention that is only an idea so far. It becomes a project with a button, never by itself. */
export function DraftCard({ id, busy }: { id: string; busy: boolean }) {
  const [d, set] = useState<DraftView | null>(null); const [gone, setGone] = useState(false); const [name, setName] = useState(''); const [working, run] = useBusy();
  useEffect(() => { let live = true; api<DraftView>(`/drafts/${id}`).then((x) => { if (live) { set(x); setName(x.name); } }, () => { if (live) setGone(true); }); return () => { live = false; }; }, [id]);
  if (gone) return <p className="small soft">This draft is not kept any more. Describe the idea again to get a new one.</p>; if (!d) return <p className="small soft" role="status">Loading the draft</p>;
  const { doc } = d; const wires = doc.connections.length; const open = doc.unknowns.length;
  const create = () => run(async () => { try { const p = await post<{ id: string; slug: string; thread: string }>(`/drafts/${id}/create`, { name }); await loadState(); await Promise.all([loadRoom(p.id, p.thread), loadRoom(null)]); visit(p, { then: 'talk' }); } catch (e) { fail(e); } });
  return <section className="card draft" aria-label="Draft for your decision"><header className="stack tight"><h3>{d.project ? d.project.name : d.name}</h3><p className="small soft">{d.project ? 'This draft is a project now.' : 'A concept, worked out by rules. No project exists yet.'}</p></header>
    <ul className="kit">{doc.parts.map((p) => <li key={p.ref} data-open={p.componentId ? undefined : ''}><PartPic id={p.componentId ?? null} width={64} /><div><strong>{p.name}{p.qty > 1 ? `, ${p.qty} pieces` : ''}</strong><span className="small soft">{p.ref}, {p.role}</span><span className="small">{d.owned.includes(p.ref) || p.basis === 'user' ? <span className="t-pass">You named it or have it</span> : p.componentId ? <span className="soft">Suggested from the library</span> : <span className="t-unknown">Open, nothing chosen</span>}</span></div></li>)}</ul>
    <p className="row small"><Status s={d.counts.error ? 'error' : 'pass'} label={d.counts.error ? `${d.counts.error} errors` : 'No error seen by the rules'} />{d.counts.unknown > 0 && <Status s="unknown" label={`${d.counts.unknown} could not be decided`} />}</p>
    {open > 0 && <Fold title={`Open questions, ${open}`} open><ul className="marks">{doc.unknowns.map((u) => <li key={u.id} data-tone="open">{u.text}</li>)}</ul></Fold>}
    <Fold title={`Requirements, ${doc.requirements.length}`}><ul className="marks">{doc.requirements.map((r) => <li key={r.id}>{r.text} <BasisTag b={r.basis} short />{r.note && <span className="small soft"> {r.note}</span>}</li>)}</ul></Fold>
    <Fold title={wires ? `Planned wires, ${wires}` : 'Planned wires, none yet'}>{wires ? <ul className="marks">{doc.connections.map((c) => <li key={c.id}>{c.from.ref} {c.from.pin} to {c.to.ref} {c.to.pin}<span className="small soft"> {c.net ?? c.signal}</span></li>)}</ul> : <p className="small soft">Wires are only planned where the pins of both parts are documented.</p>}<p className="small dim">Provisional. Do not connect anything by this list before the pins are checked on the real boards.</p></Fold>
    {!d.project && <PlanView doc={doc} />}
    {d.project ? <div className="row"><button className="btn sm go" onClick={() => visit(d.project!, { then: 'talk' })}>Open it</button></div> : <form className="row make" onSubmit={(e) => { e.preventDefault(); void create(); }}><label className="f grow">Name of the project<input value={name} maxLength={120} required onChange={(e) => setName(e.target.value)} /></label><button className="btn go" disabled={busy || working || !name.trim()}>Create this project</button></form>}
  </section>;
}
