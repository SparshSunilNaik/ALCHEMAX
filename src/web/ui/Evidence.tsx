import { useEffect, useState } from 'react';
import type { CheckReport } from '../../core/checks.ts';
import { LEVELS } from '../../core/project.ts';
import type { SimResult } from '../../core/sim.ts';
import { api, fail, type EvidenceFull } from '../api.ts';
import { Findings } from './Findings.tsx';
import { Dialog, Status } from './kit.tsx';
import { Plot } from './Plot.tsx';

const flat = (o: Record<string, unknown>) => Object.entries(o).filter(([, v]) => v !== null && ['string', 'number', 'boolean'].includes(typeof v)) as [string, string | number | boolean][];
/** Full provenance of one result: what ran, on what, and what came out. */
export function EvidenceDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [e, set] = useState<EvidenceFull | null>(null); useEffect(() => { api<EvidenceFull>(`/evidence/${id}`).then(set).catch((x) => { fail(x); onClose(); }); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null; const o = e.outputs; const sim = e.kind === 'simulation' ? (o as unknown as SimResult) : null; const rows = (o as { rows?: Record<string, unknown>[] }).rows; const diags = (o as { diagnostics?: { file: string; line: number | null; severity: string; message: string; help: string | null }[] }).diagnostics;
  return <Dialog title={e.title} onClose={onClose}><div className="note"><p><strong>{LEVELS[e.level].label}. </strong>{LEVELS[e.level].says}</p></div>
    <dl className="facts"><dt>Outcome</dt><dd><Status s={e.outcome} /></dd><dt>Tool</dt><dd>{e.tool} {e.toolVersion}</dd><dt>When</dt><dd>{new Date(e.created).toLocaleString()}</dd>{e.docVersion && <><dt>Design version</dt><dd>{e.docVersion}</dd></>}{flat(e.inputs).filter(([k]) => k !== 'docVersion' && k !== 'netlist').map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k[0]!.toUpperCase() + k.slice(1)}</dt><dd>{String(v)}</dd></div>)}</dl>
    {e.kind === 'validation' && <Findings r={o as unknown as CheckReport} />}
    {sim && <><Plot r={sim} /><table><tbody>{sim.table.map((t, i) => <tr key={i}><td>{t.label}</td><td className="r">{t.value}</td></tr>)}</tbody></table>{typeof e.inputs.netlist === 'string' && <details><summary>Netlist given to ngspice</summary><pre className="log">{e.inputs.netlist}</pre></details>}</>}
    {rows && <div className="scroll"><table><thead><tr>{Object.keys(rows[0] ?? {}).filter((k) => k !== 'missing').map((k) => <th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{Object.entries(r).filter(([k]) => k !== 'missing').map(([k, v]) => <td key={k}>{String(v ?? '')}</td>)}</tr>)}</tbody></table></div>}
    {diags && diags.length > 0 && <ul className="list small">{diags.slice(0, 20).map((d, i) => <li key={i}><Status s={d.severity} /> <code>{d.file}{d.line ? `:${d.line}` : ''}</code><p>{d.message}</p>{d.help && <p className="soft">{d.help}</p>}</li>)}</ul>}
    {typeof o.log === 'string' && <pre className="log">{o.log}</pre>}
    {!sim && !rows && !o.log && e.kind !== 'validation' && <pre className="log">{JSON.stringify(o, null, 2)}</pre>}</Dialog>;
}
