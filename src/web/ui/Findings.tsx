import type { CheckReport, Finding, RuleState } from '../../core/checks.ts';
import { RULES } from '../../core/checks.ts';
import type { FindingDiff } from '../../core/diff.ts';
import type { ElectricalModel } from '../../core/electrical.ts';
import { VERDICTS } from '../../core/verdict.ts';
import { BasisTag, Ext, Status } from './kit.tsx';

/** Always in the same order: what was found, why it matters, what it rests on, what to do, and what stays unknown. */
export function FindingBody({ f }: { f: Finding }) {
  const r = RULES[f.rule];
  return <div className="stack tight small"><p>{f.explain}</p>{r && <p><strong>Why it matters: </strong>{r.why}</p>}{(f.calc || f.inputs.length > 0) && <div><strong>Based on</strong>{f.calc && <p><code>{f.calc}</code></p>}{f.inputs.length > 0 && <dl className="facts small">{f.inputs.map((i, k) => <div key={k} style={{ display: 'contents' }}><dt>{i.label}</dt><dd className="row" style={{ gap: 8 }}>{i.value} <BasisTag b={i.basis} /></dd></div>)}</dl>}</div>}{f.assumptions.length > 0 && <p className="soft">Assumes: {f.assumptions.join(' ')}</p>}<p><strong>Do this: </strong>{f.action}</p>{r && <p className="dim"><strong>What this rule cannot tell: </strong>{r.blind} <span title={r.how}>Rule: {r.name}.</span></p>}</div>;
}
const SAYS: Record<RuleState, string> = { error: 'Error', warning: 'Warning', unknown: 'Unknown', passed: 'Passed', 'not checked': 'Not checked', 'not applicable': 'Nothing to check' };
/** What became of every rule, so that silence is never mistaken for a pass. */
export function Coverage({ r }: { r: CheckReport }) {
  if (!r.coverage) return null; // recorded before version 1.0
  const n = (s: RuleState) => r.coverage.filter((c) => c.state === s).length; const order: RuleState[] = ['error', 'warning', 'unknown', 'not checked', 'passed', 'not applicable'];
  return <details className="coverage"><summary>All {r.coverage.length} rules: {n('passed')} passed, {n('not checked') + n('unknown')} without an answer, {n('not applicable')} with nothing to check</summary>
    <div className="scroll"><table className="small"><thead><tr><th>Rule</th><th>Result</th><th className="r">Compared</th><th>What it cannot see</th></tr></thead><tbody>{[...r.coverage].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state)).map((c) => <tr key={c.rule}><td title={RULES[c.rule]?.how}>{RULES[c.rule]?.name ?? c.rule}</td><td>{c.limited ? 'No pass' : SAYS[c.state]}{c.limited ? <span className="dim">. {c.limited}</span> : null}{c.skipped.length ? <span className="dim">, not {c.skipped.join(', ')}</span> : null}{c.assumed.length ? <span className="dim">, on an assumed rating for {c.assumed.join(', ')}</span> : null}</td><td className="r">{c.checked}</td><td className="soft">{RULES[c.rule]?.blind}</td></tr>)}</tbody></table></div>
    <h3>No rule looks at these</h3><ul className="small soft">{r.notCovered.map((x) => <li key={x}>{x}</li>)}</ul></details>;
}
/** What a change does to the findings. "No longer reported" is not the same as solved: sometimes nothing is left to check. */
export function FindingChanges({ f }: { f: FindingDiff }) {
  if (!f.added.length && !f.still.length && !f.gone.length) return null; const who = (x: Finding) => x.refs.join(', ') || 'no part';
  return <ul className="small stack tight">{f.added.map((x) => <li key={x.id}><Status s={x.severity} label="New" /> {x.title}</li>)}{f.still.map(({ was, now }) => <li key={now.id}><Status s={now.severity} label="Still open" /> {now.title}{who(was) !== who(now) && <span className="soft">. Before: {who(was)}. Afterwards: {who(now)}.</span>}</li>)}{f.gone.map((x) => <li key={x.id}><Status s="skipped" label="No longer reported" /> {x.title}</li>)}</ul>;
}
export interface Places { m: ElectricalModel; onPin: (p: { ref: string; pin: string }) => void; onWire: (id: string) => void }
/** From a finding to the pins, the nets and the documents it speaks of. */
function Where({ f, at }: { f: Finding; at: Places }) {
  const x = at.m.findings.find((y) => y.id === f.id); if (!x) return null; const pins = x.pins.flatMap((i) => at.m.pins.find((p) => p.id === i) ?? []); const nets = x.nets.flatMap((i) => at.m.nets.find((n) => n.id === i) ?? []); const docs = x.evidence.flatMap((i) => at.m.evidence[i] ?? []).filter((e) => e.url || e.quote);
  return <div className="stack tight small"><p><strong>{VERDICTS[x.kind].label}.</strong> <span className="soft">{VERDICTS[x.kind].says}</span></p>{pins.length > 0 && <div className="row"><span className="soft">Pins</span>{pins.slice(0, 12).map((p) => <button key={p.id} className="btn sm" onClick={() => at.onPin({ ref: p.ref, pin: p.name })}>{p.ref} {p.name}</button>)}{pins.length > 12 && <span className="soft">and {pins.length - 12} more</span>}</div>}{nets.length > 0 && <div className="row"><span className="soft">Nets</span>{nets.slice(0, 8).map((n) => <button key={n.id} className="btn sm" onClick={() => at.onWire(n.wires[0]!)}>{n.name}</button>)}{nets.length > 8 && <span className="soft">and {nets.length - 8} more</span>}</div>}{docs.length > 0 && <ul className="soft">{docs.map((e) => <li key={e.id}>{e.url ? <Ext href={e.url}>{e.title || 'Document'}</Ext> : e.title || 'Document'}{e.where && `, ${e.where}`}</li>)}</ul>}</div>;
}
export function Findings({ r, onPick, picked, at }: { r: CheckReport; onPick?: (f: Finding) => void; picked?: string | null; at?: Places }) {
  if (!r.findings.length) { const n = r.coverage?.filter((c) => c.state === 'passed').length ?? 0; return <div className="stack"><div className={n ? 'note good' : 'note'}><p>{n ? `Nothing was found by the ${n} rules that had something to compare.` : 'There is nothing to compare yet, so nothing was checked.'} That does not mean the circuit is safe. {r.limits}</p></div><Coverage r={r} /></div>; }
  return <div className="stack tight">{r.findings.map((f) => <details key={f.id} open={picked === f.id} className="finding"><summary style={{ cursor: 'pointer' }} onClick={(e) => { if (picked !== undefined) e.preventDefault(); onPick?.(f); }}><span className="row" style={{ display: 'inline-flex', gap: 8, maxWidth: 'calc(100% - 20px)', verticalAlign: 'top' }}><Status s={f.severity} /><span>{f.title}</span></span></summary><div className="stack tight" style={{ paddingTop: 8 }}><FindingBody f={f} />{at && <Where f={f} at={at} />}</div></details>)}<Coverage r={r} /><p className="small dim">{r.limits}</p></div>;
}
