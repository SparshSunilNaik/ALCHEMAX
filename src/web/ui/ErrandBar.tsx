import { useEffect, useState } from 'react';
import { ambiguity } from '../../core/identity.ts';
import { shortName } from '../../core/replace.ts';
import { go, useBox, useProject, useRoute } from '../api.ts';
import { errand, lookFor, setErrand, writeDown } from '../errand.ts';

const STEPS = ['Exact model', 'Documents', 'Comparison', 'Your decision'];
/** Where a replacement stands, on every page it leads through. */
export function ErrandBar() {
  const x = useBox(errand); const path = useRoute(); const v = useProject(x?.projectId ?? '-').view; const [busy, set] = useState(false); const now = v?.project.doc.parts.find((p) => p.ref === x?.ref);
  // Decided, taken out of the project, or replaced in another window: the errand is over.
  useEffect(() => { if (x && v && (!now || (now.componentId ?? null) !== x.had)) setErrand(null); }, [x, v, now]);
  if (!x || !v || !now) return null; const [, , a, b, c] = path.split('/'); const vague = !!ambiguity(x.want); const at = a === 'replace' && b === x.ref ? (c ? 2 : 0) : vague ? 0 : 1; const home = `/components/replace/${x.ref}`;
  const to = [() => go(home), vague ? null : () => lookFor(x.want), null, null];
  return <section className="errand" aria-label="Replacement in progress"><p><strong>{x.want}</strong> instead of {x.ref}, {shortName(x.name)}</p><ol>{STEPS.map((s, i) => { const f = i < at ? to[i] : null; return <li key={s} aria-current={i === at ? 'step' : undefined} data-past={i < at ? '' : undefined}>{f ? <button className="link quiet" onClick={f}>{s}</button> : s}</li>; })}</ol>
    <span className="row">{x.own && <button className="btn sm" disabled={busy} onClick={() => { set(true); void writeDown(x.want).then((ok) => { set(false); if (ok) setErrand({ ...x, own: false }); }); }}>Add it to the parts you own</button>}<button className="btn plain sm" onClick={() => setErrand(null)}>Stop</button></span></section>;
}
