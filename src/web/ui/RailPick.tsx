import { editProject, useProject } from '../api.ts';
import { A } from './kit.tsx';

/** Which supply feeds a part. Used wherever a part can be seen, so that nobody has to look for the parts table. */
export function RailPick({ projectId, refId }: { projectId: string; refId: string }) {
  const { view: v } = useProject(projectId); const d = v?.project.doc; const p = d?.parts.find((x) => x.ref === refId); if (!v || !d || !p) return null;
  if (!d.rails.length) return <A to={`/projects/${v.project.slug}/parts`}>Plan a supply first</A>;
  return <select className="slim" aria-label={`Supply of ${refId}`} value={p.railId ?? ''} onChange={(e) => { const to = e.target.value; void editProject(projectId, (x) => { const q = x.parts.find((y) => y.ref === refId)!; if (to) q.railId = to; else delete q.railId; }); }}><option value="">Not chosen</option>{d.rails.map((r) => <option key={r.id} value={r.id}>{r.name}, {r.volts} V</option>)}</select>;
}
