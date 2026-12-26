import { useState } from 'react';
import { fail, post, toast, type ProjectView } from '../api.ts';
import { Empty, useBusy, when } from './kit.tsx';

const KINDS: Record<string, string> = { observation: 'Observation', diagnostic: 'Fault and diagnosis', decision: 'Decision', lesson: 'Lesson' };
export const NoteList = ({ v }: { v: ProjectView }) => v.notes.length ? <ul className="list">{v.notes.map((n) => <li key={n.id} className="stack tight"><div className="row"><strong className="grow">{n.title}</strong><span className="small dim">{KINDS[n.kind] ?? n.kind}, {when(n.created)}</span></div><p style={{ whiteSpace: 'pre-wrap' }}>{n.body}</p></li>)}</ul> : <Empty>Write down what you saw, what you decided and why. You will want it at the next revision.</Empty>;
export function NoteForm({ id, rows = 6, about }: { id: string; rows?: number; about?: string | null }) {
  const [f, set] = useState({ kind: 'observation', title: '', body: '' }); const [busy, run] = useBusy();
  const save = () => run(async () => { try { await post(`/projects/${id}/notes`, about ? { ...f, title: `${about}: ${f.title}`.slice(0, 300) } : f); set({ ...f, title: '', body: '' }); toast('Written down.', 'good'); } catch (x) { fail(x); } });
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}><label className="f">Kind<select value={f.kind} onChange={(e) => set({ ...f, kind: e.target.value })}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><label className="f">Title{about ? `, about ${about}` : ''}<input required maxLength={280} value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} /></label><label className="f">What happened?<textarea rows={rows} maxLength={20000} value={f.body} onChange={(e) => set({ ...f, body: e.target.value })} /></label><button className="btn go" disabled={busy || !f.title.trim()}>Write it down</button></form>;
}
