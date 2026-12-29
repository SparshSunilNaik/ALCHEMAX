// Two cards of the unified model: the thirteen stages of an invention, and where every part appears across the workbenches. Both only show what the server read from the records.
import { useEffect, useState } from 'react';
import type { Identity, Stage, Stages, Unverified } from '../../core/unified.ts';
import { api, fail, onEvent } from '../api.ts';
import { follow, type Where } from '../visit.ts';

const WORD: Record<Stage['state'], string> = { done: 'Records are there', partly: 'Begun', 'not started': 'Not started', blocked: 'Something is in the way' }; const TONE: Record<Stage['state'], string> = { done: 't-pass', partly: 't-warning', 'not started': 'dim', blocked: 't-error' };
/** Loads again when something in the project changes. */
function useUnified<T>(p: Where, what: string): T | null { const [v, setV] = useState<T | null>(null); useEffect(() => { let on = true; const load = () => api<T>(`/projects/${p.id}/unified/${what}`).then((x) => { if (on) setV(x); }).catch(fail); void load(); let t: ReturnType<typeof setTimeout> | undefined; const off = onEvent((e) => { if (e.projectId !== p.id) return; clearTimeout(t); t = setTimeout(() => void load(), 400); }); return () => { on = false; clearTimeout(t); off(); }; }, [p.id, what]); return v; }

/** The thirteen stages, each with what is there, what is missing and where to go. There is no percentage on purpose. */
export function UnifiedStages({ project }: { project: Where }) {
  const s = useUnified<Omit<Stages, 'readiness'>>(project, 'stages'); const [open, setOpen] = useState<string | null>(null);
  if (!s) return <section className="panel stack" aria-busy="true"><h2>Where this invention stands</h2><p className="soft">Reading the records...</p></section>;
  return <section className="panel stack" aria-labelledby="unified-stages"><h2 id="unified-stages">Where this invention stands</h2><p>{s.says}</p>
    <ol className="stack tight" style={{ listStyle: 'none', padding: 0, margin: 0 }}>{s.stages.map((x, i) => { const on = open === x.id || (open === null && x.id === s.at); return <li key={x.id}>
      <button type="button" className="btn plain" style={{ width: '100%', textAlign: 'left', display: 'flex', gap: 8, alignItems: 'baseline' }} aria-expanded={on} aria-controls={`stage-${x.id}`} onClick={() => setOpen(on ? '' : x.id)}><span className="dim" style={{ minWidth: '1.6em' }}>{i + 1}</span><span className="grow">{x.title}</span><span className={`small ${TONE[x.state]}`}>{WORD[x.state]}</span></button>
      {on && <div id={`stage-${x.id}`} className="stack tight small" style={{ padding: '4px 0 10px 2.2em' }}>
        {x.conflicts.map((m) => <p key={m} className="t-error">In the way: {m}</p>)}{x.missing.map((m) => <p key={m} className="t-warning">Missing: {m}</p>)}{x.complete.map((m) => <p key={m}>There: {m}</p>)}{x.unverified.map((m) => <p key={m} className="soft">Not verified: {m}</p>)}
        {x.next && <p><button type="button" className="btn sm" onClick={() => follow(project, x.next!.at)}>{x.next.title}</button></p>}
      </div>}</li>; })}</ol>
    <p className="small soft">{s.limit}</p></section>;
}

/** What is not verified, by workbench. */
export function UnifiedUnverified({ project }: { project: Where }) {
  const u = useUnified<Unverified>(project, 'unverified'); if (!u) return <section className="panel stack" aria-busy="true"><h2>Not verified yet</h2><p className="soft">Reading the records...</p></section>;
  return <section className="panel stack" aria-labelledby="unified-open"><h2 id="unified-open">Not verified yet</h2><p>{u.says}</p>{u.groups.map((g) => <div key={g.bench} className="stack tight"><h3><button type="button" className="btn plain" onClick={() => follow(project, g.at)}>{g.bench}</button></h3><ul className="stack tight small">{g.lines.map((l) => <li key={l}>{l}</li>)}</ul></div>)}<p className="small soft">{u.limit}</p></section>;
}

/** Every part, and what each workbench knows about it. Places where they disagree come first. */
export function UnifiedIdentity({ project }: { project: Where }) {
  const d = useUnified<Identity>(project, 'identity'); const [ref, setRef] = useState<string>('');
  if (!d) return <section className="panel stack" aria-busy="true"><h2>One part, every workbench</h2><p className="soft">Reading the records...</p></section>;
  const part = d.parts.find((p) => p.ref === ref) ?? d.parts.find((p) => !p.out) ?? d.parts[0];
  return <section className="panel stack" aria-labelledby="unified-identity"><h2 id="unified-identity">One part, every workbench</h2><p>{d.says}</p>
    {d.strays.length > 0 && <ul className="stack tight small" aria-label="Places where the workbenches disagree">{d.strays.slice(0, 12).map((s) => <li key={s.says} className="t-warning">{s.says}</li>)}</ul>}
    {part ? <>
      <label className="stack tight"><span className="small soft">Part</span><select value={part.ref} onChange={(e) => setRef(e.target.value)}>{d.parts.map((p) => <option key={p.ref} value={p.ref}>{p.ref} {p.variant ?? p.name}{p.out ? ' (left out)' : ''}</option>)}</select></label>
      <table className="small"><caption className="sr">Where {part.ref} appears</caption><thead><tr><th scope="col">Workbench</th><th scope="col">There</th><th scope="col">What it says</th></tr></thead><tbody>{part.where.map((w) => <tr key={w.bench}><th scope="row" style={{ textTransform: 'capitalize', fontWeight: 400 }}>{w.bench}</th><td className={w.there ? 't-pass' : 'dim'}>{w.there ? 'Yes' : 'No'}</td><td>{w.says}</td></tr>)}</tbody></table>
    </> : <p className="soft">This design has no parts yet.</p>}
  </section>;
}
