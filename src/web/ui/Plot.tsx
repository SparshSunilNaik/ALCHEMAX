import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { Series, SimResult } from '../../core/sim.ts';
import { si } from '../../core/units.ts';
import { TELEMETRY_ORIGINS, type Session } from '../../core/telemetry.ts';

// Checked with a colour-blindness validator on this surface.
const INKS = ['#1fa3b3', '#e07a3f', '#9a86e8', '#5aa65a'];
const L = 62; const R = 16; const T = 14; const B = 40;
function ticks(lo: number, hi: number, n: number): number[] { const span = hi - lo || 1; const raw = span / n; const p = 10 ** Math.floor(Math.log10(raw)); const s = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw)!; const out: number[] = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v); return out; }
/** Powers of ten, and not more than eight of them. */
function tens(lo: number, hi: number): number[] { const a = Math.ceil(Math.log10(lo) - 1e-9); const b = Math.floor(Math.log10(hi) + 1e-9); const k = Math.max(1, Math.ceil((b - a + 1) / 8)); const out: number[] = []; for (let i = a; i <= b; i += k) out.push(10 ** i); return out; }
const plain = (u: string) => u === 'dB' || u === '°'; const fmt = (v: number, u: string) => (plain(u) ? `${Number(v.toPrecision(3))} ${u}` : u ? si(v, u, 3) : String(Number(v.toPrecision(3))));

/** One axis per panel. Series with different units, and on/off signals, each get their own panel. More than four curves are split, so that no colour stands for two things. */
export function Plot({ r }: { r: SimResult }) {
  const groups: Series[][] = []; for (const s of r.series) { const g = s.step ? undefined : groups.find((x) => !x[0]!.step && x[0]!.unit === s.unit && x.length < INKS.length); if (g) g.push(s); else groups.push([s]); }
  return <div className="stack">{groups.map((g, i) => <Panel key={i} g={g} from={i} r={r} />)}<details><summary className="small soft">Show the numbers as a table</summary><div className="scroll" style={{ maxHeight: 260 }}><table><thead><tr><th>{r.xLabel}</th>{r.series.map((s) => <th key={s.name} className="r">{s.name}</th>)}</tr></thead><tbody>{(r.series[0]?.points ?? []).filter((_, i, a) => i % Math.ceil(a.length / 40) === 0 || i === a.length - 1).map(([x], i) => <tr key={i}><td className="num">{fmt(x, r.xUnit)}</td>{r.series.map((s) => <td key={s.name} className="r">{fmt(at(s, x)?.[1] ?? NaN, s.unit)}</td>)}</tr>)}</tbody></table></div></details></div>;
}
const at = (s: Series, x: number) => { let best: [number, number] | undefined; for (const p of s.points) { if (s.step) { if (p[0] <= x + 1e-15) best = p; } else if (!best || Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p; } return best ?? s.points[0]; };
function Panel({ g, r, from }: { g: Series[]; r: SimResult; from: number }) {
  const step = g[0]!.step; const H = step ? 130 : 280; const id = useId(); const svg = useRef<SVGSVGElement>(null);
  // One unit is one pixel, so the numbers stay readable on a small screen.
  const [PW, setPW] = useState(760); useLayoutEffect(() => { const e = svg.current; if (!e) return; const o = new ResizeObserver(() => { if (e.clientWidth > 0) setPW(Math.max(260, Math.round(e.clientWidth))); }); o.observe(e); return () => o.disconnect(); }, []);
  const [hx, set] = useState<number | null>(null);
  const xs = r.series.flatMap((s) => s.points.map((p) => p[0])); const ys = g.flatMap((s) => s.points.map((p) => p[1])); const x0 = Math.min(...xs); const x1 = Math.max(...xs); let y0 = Math.min(0, ...ys); let y1 = Math.max(...ys); if (y1 === y0) y1 = y0 + 1; const pad = (y1 - y0) * 0.06; y1 += pad; if (y0 < 0) y0 -= pad;
  const log = !!r.xLog && x0 > 0; const X = (v: number) => L + (log ? Math.log(v / x0) / (Math.log(x1 / x0) || 1) : (v - x0) / (x1 - x0 || 1)) * (PW - L - R); const Y = (v: number) => H - B - ((v - y0) / (y1 - y0)) * (H - B - T);
  const path = (s: Series) => s.points.map(([x, y], i) => (i === 0 ? `M${X(x).toFixed(1)} ${Y(y).toFixed(1)}` : s.step ? `H${X(x).toFixed(1)}V${Y(y).toFixed(1)}` : `L${X(x).toFixed(1)} ${Y(y).toFixed(1)}`)).join('');
  const move = (e: PointerEvent) => { const b = svg.current!.getBoundingClientRect(); const w = (((e.clientX - b.left) / b.width) * PW - L) / (PW - L - R); const v = log ? x0 * (x1 / x0) ** w : x0 + w * (x1 - x0); set(Math.min(x1, Math.max(x0, v))); };
  const yt = step ? [0, 1].filter((v) => v <= y1) : ticks(y0, y1, 5);
  return <figure style={{ background: '#0e1119', padding: '10px 8px 4px' }}>
    <figcaption className="row small" style={{ paddingLeft: 10, gap: 18 }}>{g.map((s, i) => <span key={s.name} className="row" style={{ gap: 7 }}><svg width="18" height="8" aria-hidden="true"><path d="M0 4H18" stroke={INKS[(step ? from + i : i) % INKS.length]} strokeWidth="3" /></svg>{s.name}{hx !== null && <strong className="num">{fmt(at(s, hx)?.[1] ?? NaN, s.unit)}</strong>}</span>)}{hx !== null && <span className="dim num">at {fmt(hx, r.xUnit)}</span>}</figcaption>
    <svg ref={svg} viewBox={`0 0 ${PW} ${H}`} role="img" aria-labelledby={id} style={{ width: '100%', display: 'block', touchAction: 'pan-y' }} onPointerMove={move} onPointerLeave={() => set(null)}>
      <title id={id}>{`${g.map((s) => s.name).join(' and ')} against ${r.xLabel.toLowerCase()}`}</title>
      {yt.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${PW - R}`} stroke="#232a3b" /><text x={L - 9} y={Y(v) + 4} textAnchor="end" fontSize="12.5" fill="#929bb1">{step ? (v ? 'high' : 'low') : fmt(v, g[0]!.unit)}</text></g>)}
      {(log ? tens(x0, x1) : ticks(x0, x1, PW < 480 ? 3 : 6)).map((v) => <text key={v} x={X(v)} y={H - 20} textAnchor={X(v) > PW - R - 22 ? 'end' : 'middle'} fontSize="12.5" fill="#929bb1">{fmt(v, r.xUnit)}</text>)}
      <text x={(L + PW - R) / 2} y={H - 3} textAnchor="middle" fontSize="12.5" fill="#b4bcce">{r.xLabel}</text>
      {g.map((s, i) => <path key={s.name} d={path(s)} fill="none" stroke={INKS[(step ? from + i : i) % INKS.length]} strokeWidth="2" strokeLinejoin="round" />)}
      {hx !== null && <g pointerEvents="none"><path d={`M${X(hx)} ${T}V${H - B}`} stroke="#b4bcce" strokeDasharray="3 3" />{g.map((s, i) => { const p = at(s, hx); return p && <circle key={s.name} cx={s.step ? X(hx) : X(p[0])} cy={Y(p[1])} r="4.5" fill={INKS[(step ? from + i : i) % INKS.length]} stroke="#0e1119" strokeWidth="2" />; })}</g>}
    </svg></figure>;
}

/** A telemetry session as curves over time. The line above the plot says where the numbers came from, so a made-up curve cannot be taken for a recorded one. `until` shows only the beginning, for a replay. */
export function SessionPlot({ s, until }: { s: Session; until?: number }) {
  const shown = s.samples.filter((x) => until === undefined || x.t <= until); const series: Series[] = s.channels.map((c) => ({ name: c.key, unit: c.unit === 'C' ? '°C' : c.unit, points: shown.filter((x) => x.v[c.key] !== undefined).map((x): [number, number] => [x.t / 1000, x.v[c.key]!]) })).filter((x) => x.points.length > 0);
  const o = TELEMETRY_ORIGINS[s.origin]; const marks = s.thresholds.map((t) => `${t.channel} ${t.lo !== undefined ? `not below ${t.lo}` : ''}${t.lo !== undefined && t.hi !== undefined ? ' and ' : ''}${t.hi !== undefined ? `not above ${t.hi}` : ''}`);
  return <div className="stack tight"><div className={`note ${s.origin === 'synthetic' ? 'warn' : ''}`} role="note"><p><strong>{o.label}.</strong> {o.says} {s.source}</p></div>{series.length ? <Plot r={{ series, xLabel: 'Time since the first line', xUnit: 's', table: [], explain: '', assumptions: [] }} /> : <p className="soft">Nothing to draw yet.</p>}{marks.length > 0 && <p className="small soft">Thresholds: {marks.join('; ')}.</p>}</div>;
}

