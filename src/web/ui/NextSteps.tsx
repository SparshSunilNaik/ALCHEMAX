import { useEffect, useState } from 'react';
import { STATES, type Readiness, type State } from '../../core/readiness.ts';
import { api, type ProjectView } from '../api.ts';
import { follow } from '../visit.ts';
import { Status } from './kit.tsx';

/** Worked out by the server from the stored records. Asked again whenever one of them changes. */
export function useReadiness(v: ProjectView | null): Readiness | null {
  const [r, set] = useState<Readiness | null>(null); const id = v?.project.id; const key = v ? [v.project.version, v.evidence[0]?.id, v.measurements.length, v.assembly.length, v.proposals.filter((p) => p.status === 'open').length].join() : '';
  useEffect(() => { if (!id) return; let on = true; api<Readiness>(`/projects/${id}/readiness`).then((x) => { if (on) set(x); }).catch(() => { /* the rest of the page still works */ }); return () => { on = false; }; }, [id, key]);
  return r;
}
export function NextSteps({ v, r, few = 3 }: { v: ProjectView; r: Readiness | null; few?: number }) {
  const [all, set] = useState(false); if (!r) return <p className="small soft">Reading the project...</p>; const list = all ? r.next : r.next.slice(0, few);
  return <div className="stack tight">{list.length ? <ol className="next">{list.map((x) => <li key={x.id}><button className="link" onClick={() => follow(v.project, x.at)}>{x.title}</button><p className="small soft">{x.why}</p></li>)}</ol> : <p className="small soft">Nothing in the records asks for attention.</p>}{r.next.length > few && <button className="link small" onClick={() => set(!all)}>{all ? 'Show fewer' : `Show all ${r.next.length}`}</button>}{v.undo.undo && <p className="small dim">Your last change: {v.undo.undo}</p>}</div>;
}
const MARK: Record<State, string> = { done: 'pass', open: 'unknown', blocked: 'error', empty: 'pending' };
/** Area by area, in words. There is no total, because the areas do not add up to one. */
export function Standing({ v, r }: { v: ProjectView; r: Readiness | null }) {
  if (!r) return <p className="soft">Reading the project...</p>;
  return <div className="stack">{r.blockers.length > 0 && <div className="note warn"><div><strong>Settle this before you build:</strong><ul className="small">{r.blockers.map((b) => <li key={b}>{b}</li>)}</ul></div></div>}<ul className="list standing">{r.areas.map((a) => <li key={a.id}><button className="link quiet" onClick={() => follow(v.project, a.at)}>{a.title}</button><span className="small soft">{a.says}</span><Status s={MARK[a.state]} label={STATES[a.state]} /></li>)}</ul></div>;
}
