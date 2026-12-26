import { useId, useRef, useState, type PointerEvent } from 'react';
import type { Series, SimResult } from '../../core/sim.ts';
import { si } from '../../core/units.ts';

// Checked with a colour-blindness validator on this surface.
const INKS = ['#1fa3b3', '#e07a3f'];
const PW = 760; const L = 62; const R = 16; const T = 14; const B = 40;
function ticks(lo: number, hi: number, n: number): number[] { const span = hi - lo || 1; const raw = span / n; const p = 10 ** Math.floor(Math.log10(raw)); const s = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw)!; const out: number[] = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v); return out; }
const fmt = (v: number, u: string) => (u ? si(v, u, 3) : String(Number(v.toPrecision(3))));

/** One axis per panel. Series with different units, and on/off signals, each get their own panel. */
export function Plot({ r }: { r: SimResult }) {
  const groups: Series[][] = []; for (const s of r.series) { const g = s.step ? undefined : groups.find((x) => !x[0]!.step && x[0]!.unit === s.unit); if (g) g.push(s); else groups.push([s]); }
  return <div className="stack">{groups.map((g, i) => <Panel key={i} g={g} from={i} r={r} />)}<details><summary className="small soft">Show the numbers as a table</summary><div className="scroll" style={{ maxHeight: 260 }}><table><thead><tr><th>{r.xLabel}</th>{r.series.map((s) => <th key={s.name} className="r">{s.name}</th>)}</tr></thead><tbody>{(r.series[0]?.points ?? []).filter((_, i, a) => i % Math.ceil(a.length / 40) === 0 || i === a.length - 1).map(([x], i) => <tr key={i}><td className="num">{fmt(x, r.xUnit)}</td>{r.series.map((s) => <td key={s.name} className="r">{fmt(at(s, x)?.[1] ?? NaN, s.unit)}</td>)}</tr>)}</tbody></table></div></details></div>;
}
const at = (s: Series, x: number) => { let best: [number, number] | undefined; for (const p of s.points) { if (s.step) { if (p[0] <= x + 1e-15) best = p; } else if (!best || Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p; } return best ?? s.points[0]; };
function Panel({ g, r, from }: { g: Series[]; r: SimResult; from: number }) {
  const step = g[0]!.step; const H = step ? 130 : 280; const id = useId(); const svg = useRef<SVGSVGElement>(null); const [hx, set] = useState<number | null>(null);
  const xs = r.series.flatMap((s) => s.points.map((p) => p[0])); const ys = g.flatMap((s) => s.points.map((p) => p[1])); const x0 = Math.min(...xs); const x1 = Math.max(...xs); let y0 = Math.min(0, ...ys); let y1 = Math.max(...ys); if (y1 === y0) y1 = y0 + 1; const pad = (y1 - y0) * 0.06; y1 += pad; if (y0 < 0) y0 -= pad;
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (PW - L - R); const Y = (v: number) => H - B - ((v - y0) / (y1 - y0)) * (H - B - T);
  const path = (s: Series) => s.points.map(([x, y], i) => (i === 0 ? `M${X(x).toFixed(1)} ${Y(y).toFixed(1)}` : s.step ? `H${X(x).toFixed(1)}V${Y(y).toFixed(1)}` : `L${X(x).toFixed(1)} ${Y(y).toFixed(1)}`)).join('');
  const move = (e: PointerEvent) => { const b = svg.current!.getBoundingClientRect(); const v = x0 + (((e.clientX - b.left) / b.width) * PW - L) / (PW - L - R) * (x1 - x0); set(Math.min(x1, Math.max(x0, v))); };
  const yt = step ? [0, 1].filter((v) => v <= y1) : ticks(y0, y1, 5);
  return <figure style={{ background: '#12111d', padding: '10px 8px 4px' }}>
    <figcaption className="row small" style={{ paddingLeft: 10, gap: 18 }}>{g.map((s, i) => <span key={s.name} className="row" style={{ gap: 7 }}><svg width="18" height="8" aria-hidden="true"><path d="M0 4H18" stroke={INKS[(from + i) % 2]} strokeWidth="3" /></svg>{s.name}{hx !== null && <strong className="num">{fmt(at(s, hx)?.[1] ?? NaN, s.unit)}</strong>}</span>)}{hx !== null && <span className="dim num">at {fmt(hx, r.xUnit)}</span>}</figcaption>
    <svg ref={svg} viewBox={`0 0 ${PW} ${H}`} role="img" aria-labelledby={id} style={{ width: '100%', display: 'block', touchAction: 'pan-y' }} onPointerMove={move} onPointerLeave={() => set(null)}>
      <title id={id}>{`${g.map((s) => s.name).join(' and ')} against ${r.xLabel.toLowerCase()}`}</title>
      {yt.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${PW - R}`} stroke="#2b2647" /><text x={L - 9} y={Y(v) + 4} textAnchor="end" fontSize="12.5" fill="#9a94bb">{step ? (v ? 'high' : 'low') : fmt(v, g[0]!.unit)}</text></g>)}
      {ticks(x0, x1, 6).map((v) => <text key={v} x={X(v)} y={H - 20} textAnchor="middle" fontSize="12.5" fill="#9a94bb">{fmt(v, r.xUnit)}</text>)}
      <text x={(L + PW - R) / 2} y={H - 3} textAnchor="middle" fontSize="12.5" fill="#bdb8d8">{r.xLabel}</text>
      {g.map((s, i) => <path key={s.name} d={path(s)} fill="none" stroke={INKS[(from + i) % 2]} strokeWidth="2" strokeLinejoin="round" />)}
      {hx !== null && <g pointerEvents="none"><path d={`M${X(hx)} ${T}V${H - B}`} stroke="#bdb8d8" strokeDasharray="3 3" />{g.map((s, i) => { const p = at(s, hx); return p && <circle key={s.name} cx={s.step ? X(hx) : X(p[0])} cy={Y(p[1])} r="4.5" fill={INKS[(from + i) % 2]} stroke="#12111d" strokeWidth="2" />; })}</g>}
    </svg></figure>;
}
