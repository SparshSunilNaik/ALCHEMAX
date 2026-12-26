import { useState } from 'react';
import { NOTE_KINDS, type Annotation, type NoteKind } from '../../core/project.ts';
import { editProject, type ProjectView } from '../api.ts';
import { BasisTag, uid } from '../ui/kit.tsx';

type On = Pick<Annotation, 'on' | 'target'>;
const same = (a: On, b: On) => a.on === b.on && (a.target ?? '') === (b.target ?? '');
/** Notes pinned to one thing on the table. They belong to the design, so every revision keeps them. */
export function Pinned({ v, on }: { v: ProjectView; on: On }) {
  const [text, setText] = useState(''); const [kind, setKind] = useState<NoteKind>('note'); const id = v.project.id; const list = v.project.doc.annotations.filter((a) => same(a, on)); const edit = (n: string, f: (a: Annotation) => void) => void editProject(id, (d) => { const a = d.annotations.find((x) => x.id === n); if (a) f(a); });
  const add = () => { const t = text.trim(); if (!t) return; void editProject(id, (d) => { d.annotations.push({ id: uid('a'), kind, text: t, on: on.on, ...(on.target ? { target: on.target } : {}), status: 'open', created: new Date().toISOString(), basis: 'user' }); }); setText(''); };
  return <div className="stack tight">{list.length > 0 && <ul className="list small pinned">{list.map((a) => <li key={a.id} data-done={a.status === 'resolved' ? '' : undefined}><p>{a.text}</p><div className="row dim"><span>{NOTE_KINDS[a.kind]}{a.status === 'resolved' ? ', settled' : ''}</span>{a.basis !== 'user' && <BasisTag b={a.basis} short />}<button className="link end" onClick={() => edit(a.id, (x) => { x.status = x.status === 'open' ? 'resolved' : 'open'; })}>{a.status === 'open' ? 'Settle' : 'Reopen'}</button><button className="link" onClick={() => void editProject(id, (d) => { d.annotations = d.annotations.filter((x) => x.id !== a.id); })}>Remove</button></div></li>)}</ul>}
    <form className="stack tight" onSubmit={(e) => { e.preventDefault(); add(); }}><textarea aria-label="New note" rows={2} maxLength={2000} placeholder="What should you remember here?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); } }} /><div className="row" style={{ flexWrap: 'nowrap' }}><select className="slim" aria-label="Kind of note" value={kind} onChange={(e) => setKind(e.target.value as NoteKind)}>{Object.entries(NOTE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn sm" disabled={!text.trim()}>Pin it</button></div></form></div>;
}
