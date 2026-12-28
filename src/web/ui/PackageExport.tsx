// The card that makes the invention package: what goes in, what is left out and why, and the button that saves it.
import { useCallback, useEffect, useState } from 'react';
import { api, fail, onEvent } from '../api.ts';
import { useBusy } from './kit.tsx';

interface Listed { path: string; bytes: number; origin: 'generated' | 'stored' | 'owner'; docVersion?: number | null; note?: string }
interface Contents { name: string; revision: number | null; designVersion: number; origins: Record<Listed['origin'], string>; files: Listed[]; left: { path: string; why: string }[]; bytes: number }
const size = (n: number) => (n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1000).toFixed(1)} kB` : `${(n / 1e6).toFixed(1)} MB`);

export function PackageExport({ id }: { id: string }) {
  const [c, setC] = useState<Contents | null>(null); const [busy, run] = useBusy();
  const load = useCallback(() => { api<Contents>(`/projects/${id}/package/contents`).then(setC).catch(fail); }, [id]); useEffect(() => { load(); return onEvent(() => load()); }, [load]);
  if (!c) return <p className="soft">Looking at what this design has...</p>;
  return <section className="stack" aria-label="Invention package">
    <div className="row"><h2 className="grow">The whole invention as one file</h2><a className="btn go" href={`/api/projects/${id}/package`} download={c.name} aria-disabled={busy} onClick={() => void run(async () => { await new Promise((r) => setTimeout(r, 400)); })}>Save the package</a></div>
    <p className="small">A plain tar file, {size(c.bytes)}, for design version {c.designVersion}{c.revision === null ? '' : `, revision ${c.revision}`}. It holds only what this design really has, and a list of every file with its checksum. Nothing is sent anywhere. Nothing in it was built or measured by ALCHEMAX.</p>
    <table><caption className="small soft" style={{ textAlign: 'left' }}>What goes in</caption><thead><tr><th scope="col">File</th><th scope="col">Size</th><th scope="col">Where it comes from</th></tr></thead>
      <tbody>{c.files.map((f) => <tr key={f.path}><td>{f.path}{f.note && <div className="small soft">{f.note}</div>}</td><td className="num">{size(f.bytes)}</td><td>{c.origins[f.origin]}</td></tr>)}</tbody></table>
    {c.left.length > 0 && <div className="note" role="note"><p><strong>Left out:</strong></p><ul className="small">{c.left.map((l, i) => <li key={`${l.path}-${i}`}>{l.path}: {l.why}</li>)}</ul></div>}
  </section>;
}
