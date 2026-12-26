import { useBox } from '../api.ts';
import { detail, DETAILS, setDetail } from '../visit.ts';
export function DetailPicker({ labelledby }: { labelledby: string }) { const d = useBox(detail); return <div className="seg" role="group" aria-labelledby={labelledby}>{DETAILS.map(([k, n, says]) => <button key={k} title={says} aria-pressed={d === k} onClick={() => setDetail(k)}>{n}</button>)}</div>; }
