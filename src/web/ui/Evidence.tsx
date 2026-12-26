import { useEffect, useState } from 'react';
import type { CheckReport } from '../../core/checks.ts';
import { LEVELS } from '../../core/project.ts';
import type { ImageReport } from '../../core/image.ts';
import type { MeshReport } from '../../core/mesh.ts';
import type { SimResult } from '../../core/sim.ts';
import { api, fail, type EvidenceFull } from '../api.ts';
import { Findings } from './Findings.tsx';
import { Dialog, Status } from './kit.tsx';
import { Plot } from './Plot.tsx';

const flat = (o: Record<string, unknown>) => Object.entries(o).filter(([, v]) => v !== null && ['string', 'number', 'boolean'].includes(typeof v)) as [string, string | number | boolean][];
const kb1 = (n: number) => `${(n / 1024).toFixed(1)} kB`;
/** What was read out of the finished image, which is more than the word of the build tool. */
function Image({ r, files }: { r: ImageReport & { sdk: string; reproducible: boolean; buildDate: string }; files: { name: string; sha256: string }[] }) {
  return <><dl className="facts"><dt>Built for</dt><dd>{r.board}, {r.chip}</dd><dt>SDK</dt><dd>Pico SDK {r.sdk}</dd><dt>Flash</dt><dd>{kb1(r.flashBytes)} of {kb1(r.flashLimit)}</dd><dt>Memory at start</dt><dd>{kb1(r.ramBytes)} of {kb1(r.ramLimit)}</dd><dt>Start address</dt><dd><code>{r.reset}</code>, stack at <code>{r.stack}</code></dd><dt>Structure</dt><dd>{r.ok ? 'Target, addresses and boot checks are right, and the files agree' : r.problems.join('. ')}</dd><dt>Reproducible</dt><dd>{r.reproducible ? 'Yes. A second build gave the same file' : 'No. A second build gave a different file'}</dd><dt>Build date inside</dt><dd>{r.buildDate}</dd><dt>On a board</dt><dd>Never flashed, never run</dd></dl><ul className="list small">{files.map((f) => <li key={f.name}>{f.name}<div className="dim" style={{ overflowWrap: 'anywhere' }}>SHA-256 {f.sha256}</div></li>)}</ul></>;
}
type Twin = MeshReport & { ours: { sizeMm: number[]; volumeMm3: number }; agrees: boolean };
const Solids = ({ o }: { o: { base: Twin; lid: Twin } }) => <div className="scroll"><table><thead><tr><th>Part</th><th>Program</th><th className="r">Outside size, mm</th><th className="r">Volume, cm³</th><th>Same?</th></tr></thead><tbody>{(['base', 'lid'] as const).flatMap((k) => [['OpenSCAD', o[k].sizeMm, o[k].volumeMm3], ['ALCHEMAX', o[k].ours.sizeMm, o[k].ours.volumeMm3]].map(([n, s, vol], i) => <tr key={`${k}${i}`}><td>{i ? '' : k === 'base' ? 'Base' : 'Lid'}</td><td>{n as string}</td><td className="r">{(s as number[]).join(' × ')}</td><td className="r">{((vol as number) / 1000).toFixed(2)}</td><td>{i ? '' : <Status s={o[k].agrees ? 'pass' : 'fail'} label={o[k].agrees ? 'Yes' : 'No'} />}</td></tr>))}</tbody></table></div>;
/** Full provenance of one result: what ran, on what, and what came out. */
export function EvidenceDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [e, set] = useState<EvidenceFull | null>(null); useEffect(() => { api<EvidenceFull>(`/evidence/${id}`).then(set).catch((x) => { fail(x); onClose(); }); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null; const o = e.outputs; const sim = e.kind === 'simulation' ? (o as unknown as SimResult) : null; const rows = (o as { rows?: Record<string, unknown>[] }).rows; const diags = (o as { diagnostics?: { file: string; line: number | null; severity: string; message: string; help: string | null }[] }).diagnostics;
  return <Dialog title={e.title} onClose={onClose}><div className="note"><p><strong>{LEVELS[e.level].label}. </strong>{LEVELS[e.level].says}</p></div>
    <dl className="facts"><dt>Outcome</dt><dd><Status s={e.outcome} /></dd><dt>Tool</dt><dd>{e.tool} {e.toolVersion}</dd><dt>When</dt><dd>{new Date(e.created).toLocaleString()}</dd>{e.docVersion && <><dt>Design version</dt><dd>{e.docVersion}</dd></>}{flat(e.inputs).filter(([k]) => k !== 'docVersion' && k !== 'netlist').map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k[0]!.toUpperCase() + k.slice(1)}</dt><dd>{String(v)}</dd></div>)}</dl>
    {e.kind === 'validation' && <Findings r={o as unknown as CheckReport} />}
    {sim && <><Plot r={sim} /><table><tbody>{sim.table.map((t, i) => <tr key={i}><td>{t.label}</td><td className="r">{t.value}</td></tr>)}</tbody></table>{typeof e.inputs.netlist === 'string' && <details><summary>Netlist given to ngspice</summary><pre className="log">{e.inputs.netlist}</pre></details>}</>}
    {rows && <div className="scroll"><table><thead><tr>{Object.keys(rows[0] ?? {}).filter((k) => k !== 'missing').map((k) => <th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{Object.entries(r).filter(([k]) => k !== 'missing').map(([k, v]) => <td key={k}>{String(v ?? '')}</td>)}</tr>)}</tbody></table></div>}
    {'image' in o && <Image r={o.image as never} files={(o.artifacts ?? []) as never} />}{e.kind === 'openscad' && 'base' in o && <Solids o={o as never} />}
    {diags && diags.length > 0 && <ul className="list small">{diags.slice(0, 20).map((d, i) => <li key={i}><Status s={d.severity} /> <code>{d.file}{d.line ? `:${d.line}` : ''}</code><p>{d.message}</p>{d.help && <p className="soft">{d.help}</p>}</li>)}</ul>}
    {typeof o.log === 'string' && ('image' in o || e.kind === 'openscad' ? <details><summary>Output of the tools</summary><pre className="log">{o.log}</pre></details> : <pre className="log">{o.log}</pre>)}
    {!sim && !rows && !o.log && e.kind !== 'validation' && <pre className="log">{JSON.stringify(o, null, 2)}</pre>}</Dialog>;
}
