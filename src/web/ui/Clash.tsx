// Asks before a change by hand brings something into the design that the values on record exclude. The server refuses such a change until somebody has read it.
import { useState } from 'react';
import { VERDICTS } from '../../core/verdict.ts';
import { clash, useBox } from '../api.ts';
import { Dialog } from './kit.tsx';

export function ClashDialog() { const c = useBox(clash); return c && <Ask key={c.id} c={c} />; }
function Ask({ c }: { c: NonNullable<typeof clash.v> }) {
  const [read, setRead] = useState(false); const end = (yes: boolean) => { clash.set(null); c.answer(yes); };
  return <Dialog title="This does not go together" onClose={() => end(false)}>
    <p><strong>{VERDICTS.incompatible.label}.</strong> The values on record say that this does not work, and it can destroy parts. Nothing has been changed yet.</p>
    <ul className="small stack tight">{c.stops.map((f) => <li key={f.key}><strong>{f.title}.</strong> {f.explain} {f.action}</li>)}</ul>
    <label className="check"><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} /><span>I have read this and want it in the plan anyway. It stays marked as incompatible.</span></label>
    <div className="row"><button className="btn primary" onClick={() => end(false)}>Leave the design as it was</button><button className="btn" disabled={!read} onClick={() => end(true)}>Change it anyway</button></div>
  </Dialog>;
}
