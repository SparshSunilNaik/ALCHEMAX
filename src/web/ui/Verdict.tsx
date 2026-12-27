import type { WireVerdict } from '../../core/proposal.ts';
import { VERDICTS, type VerdictKind } from '../../core/verdict.ts';
import { Status } from './kit.tsx';

/** The passing mark is not used on purpose. "Nothing was found" is no approval. */
const LOOKS: Record<VerdictKind, string> = { incompatible: 'error', possible: 'warning', missing: 'unknown', note: 'info', clear: 'recorded' };
export const VerdictTag = ({ k }: { k: VerdictKind }) => <span title={VERDICTS[k].says}><Status s={LOOKS[k]} label={VERDICTS[k].label} /></span>;
/** What is known about every wire that would be added, also when no rule said anything. */
export function Wires({ l }: { l: WireVerdict[] }) {
  if (!l.length) return null;
  return <div className="stack tight"><h4>New wires</h4><ul className="small stack tight">{l.map((w) => <li key={w.id}><VerdictTag k={w.kind} /> {w.title}{w.findings.length > 0 && <span className="soft">. {w.findings.join('. ')}</span>}{w.open.length > 0 && <span className="soft">. {w.open.join(' ')}</span>}</li>)}</ul>{l.some((w) => w.kind === 'clear') && <p className="small dim">{VERDICTS.clear.says}</p>}</div>;
}
