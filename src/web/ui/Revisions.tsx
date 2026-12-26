import { useEffect, useState } from 'react';
import { AREAS, type Area } from '../../core/diff.ts';
import { api, fail, type Comparison, type ProjectView } from '../api.ts';
import { Empty, Status, when } from './kit.tsx';

const SAY = { added: 'New', removed: 'Gone', changed: 'Changed' } as const;
/** What differs between two stored states of the design, and which findings came or went. */
export function Revisions({ v, onPart }: { v: ProjectView; onPart?: (ref: string) => void }) {
  const revs = v.revisions; const [from, setFrom] = useState<string>(String(revs[0]?.number ?? '')); const [to, setTo] = useState('now'); const [c, set] = useState<Comparison | null>(null); const id = v.project.id;
  useEffect(() => { let on = true; if (!from) return; api<Comparison>(`/projects/${id}/compare?from=${from}&to=${to}`).then((r) => { if (on) set(r); }).catch(fail); return () => { on = false; }; }, [id, from, to, v.project.version]);
  if (!revs.length) return <Empty>No revision has been sealed yet. Seal one from the project page, change the design, and compare the two here.</Empty>;
  const options = <><option value="now">The design as it is now</option>{revs.map((r) => <option key={r.number} value={r.number}>Revision {r.number}, {r.label}, {when(r.created)}</option>)}</>; const areas = c ? ([...new Set(c.changes.map((x) => x.area))] as Area[]) : []; const refs = new Set(v.project.doc.parts.map((p) => p.ref));
  return <div className="stack"><div className="row"><label className="row small soft">From<select className="slim" value={from} onChange={(e) => setFrom(e.target.value)}>{options}</select></label><label className="row small soft">To<select className="slim" value={to} onChange={(e) => setTo(e.target.value)}>{options}</select></label></div>
    {!c ? <p className="soft">Comparing...</p> : <div className="cols two"><div className="stack">{c.changes.length ? areas.map((a) => <section key={a} className="stack tight"><h3>{AREAS[a]}</h3><ul className="list small">{c.changes.filter((x) => x.area === a).map((x) => <li key={`${x.kind}${x.id}`}><div><strong className={`d-${x.kind}`}>{SAY[x.kind]}</strong> {onPart && a === 'parts' && refs.has(x.id) ? <button className="link" onClick={() => onPart(x.id)}>{x.title}</button> : x.title}</div>{x.fields.map((f) => <div key={f.name} className="soft">{f.name}: <del>{f.from}</del> to <ins>{f.to}</ins></div>)}</li>)}</ul></section>) : <p className="soft">The two are the same.</p>}</div>
      <div className="stack"><section className="stack tight"><h3>New findings</h3>{c.findings.added.length ? <ul className="list small">{c.findings.added.map((f) => <li key={f.id}><Status s={f.severity} label="" /> {f.title}</li>)}</ul> : <p className="small soft">None.</p>}</section><section className="stack tight"><h3>Findings that went away</h3>{c.findings.resolved.length ? <ul className="list small">{c.findings.resolved.map((f) => <li key={f.id}><Status s={f.severity} label="" /> {f.title}</li>)}</ul> : <p className="small soft">None.</p>}</section><p className="small dim">{c.findings.same} findings are in both. {c.limits}</p></div></div>}</div>;
}
