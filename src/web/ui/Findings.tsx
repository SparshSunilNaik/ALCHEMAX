import type { CheckReport, Finding } from '../../core/checks.ts';
import { RULES } from '../../core/checks.ts';
import { BasisTag, Status } from './kit.tsx';

export function FindingBody({ f }: { f: Finding }) {
  return <div className="stack tight small"><p>{f.explain}</p>{f.calc && <p><code>{f.calc}</code></p>}{f.inputs.length > 0 && <dl className="facts small">{f.inputs.map((i, k) => <div key={k} style={{ display: 'contents' }}><dt>{i.label}</dt><dd className="row" style={{ gap: 8 }}>{i.value} <BasisTag b={i.basis} /></dd></div>)}</dl>}{f.assumptions.length > 0 && <p className="soft">Assumes: {f.assumptions.join(' ')}</p>}<p><strong>Do this: </strong>{f.action}</p><p className="dim">Rule: {RULES[f.rule]?.name}. {RULES[f.rule]?.how}</p></div>;
}
export function Findings({ r, onPick, picked }: { r: CheckReport; onPick?: (f: Finding) => void; picked?: string | null }) {
  if (!r.findings.length) return <div className="note good"><p>No rule was broken in {r.rulesRun.length} rules. {r.limits}</p></div>;
  return <div className="stack tight">{r.findings.map((f) => <details key={f.id} open={picked === f.id} style={{ background: '#ffffff05', padding: '9px 12px' }}><summary style={{ cursor: 'pointer' }} onClick={() => onPick?.(f)}><span className="row" style={{ display: 'inline-flex', gap: 8, maxWidth: 'calc(100% - 20px)', verticalAlign: 'top' }}><Status s={f.severity} /><span>{f.title}</span></span></summary><div style={{ paddingTop: 8 }}><FindingBody f={f} /></div></details>)}<p className="small dim">{r.limits}</p></div>;
}
