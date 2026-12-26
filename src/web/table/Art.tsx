// Original drawings for the table. One drawing per kind of part, sized by the part itself, never by the project it is in.
// A part is a stack of boxes and cylinders. Each visible face is flat SVG laid into place by one matrix.
import { memo, type ReactNode } from 'react';
import type { ScenePart, Size, V3 } from '../../core/scene.ts';
import { dot, frame, hull, lay, local, mix, paintOrder, pathOf, pose, project, shade, solid, type Cam, type Frame } from './iso.ts';

interface Box { a: number; b: number; c: number; l: number; w: number; h: number; fill: string; top?: ReactNode; front?: ReactNode; side?: ReactNode; ghost?: boolean }
interface Tube { a: number; b: number; c: number; r: number; h: number; fill: string; top?: ReactNode; glass?: boolean }
type Piece = Box | Tube;
const isTube = (p: Piece): p is Tube => 'r' in p;

const METAL = '#a9b4c8'; const DARK = '#1a2030'; const GOLD = '#d9b56c'; const SILK = '#dfe6f4';
const PCB = { sbc: '#1c5a50', mcu: '#26365c', add: '#2b2f58', sensor: '#4b3a7e', plain: '#2a3a52' };
const STEP = 5;
const range = (n: number) => Array.from({ length: Math.max(0, Math.floor(n)) }, (_, i) => i);
/** Many small rectangles as one path, which keeps the page light. */
const dots = (n: number, x: number, y: number, dx: number, s: number) => range(n).map((i) => `M${(x + i * dx).toFixed(2)} ${y}h${s}v${s}h${-s}z`).join('');
const Silk = ({ x, y, s, children, fill = SILK }: { x: number; y: number; s: number; children: ReactNode; fill?: string }) => <text x={x} y={y} fontSize={s} fill={fill} fontFamily="var(--code)" fontWeight={600} opacity={0.85}>{children}</text>;
const holes = (l: number, w: number, r = 1.7, m = 3.6) => <>{[[m, m], [l - m, m], [m, w - m], [l - m, w - m]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r={r + 0.9} fill={GOLD} opacity={0.75} /><circle cx={x} cy={y} r={r} fill="#0b0d14" /></g>)}</>;
const traces = (l: number, w: number, c: string) => <path d={`M${l * 0.12} ${w * 0.3}h${l * 0.16}l${w * 0.12} ${w * 0.12}h${l * 0.18}M${l * 0.12} ${w * 0.38}h${l * 0.13}l${w * 0.12} ${w * 0.12}h${l * 0.2}M${l * 0.6} ${w * 0.72}h${l * 0.12}l${w * 0.1} ${-w * 0.1}h${l * 0.1}M${l * 0.2} ${w * 0.8}h${l * 0.2}l${w * 0.08} ${-w * 0.08}`} fill="none" stroke={c} strokeWidth={0.7} opacity={0.7} />;

/** Colour bands for a resistor value, four-band code with a 5 % gold band. */
export function bands(ohms: number | null): string[] {
  const C = ['#15171f', '#7a4a2c', '#d9434e', '#ee8a3c', '#f0cf4d', '#4fa871', '#4b7fd1', '#9a6fd6', '#8b93a5', '#eef1f7'];
  if (!ohms || !Number.isFinite(ohms) || ohms < 10) return []; const e = Math.floor(Math.log10(ohms)) - 1; const d = Math.round(ohms / 10 ** e); return [C[Math.floor(d / 10) % 10]!, C[d % 10]!, C[Math.min(9, e)]!, GOLD];
}

function pieces(p: ScenePart): Piece[] {
  const { l, w, h } = p.size; const k = p.grow; const ref = <Silk x={2.4 * k} y={w - 2.6 * k} s={Math.min(6.5, w * 0.17)}>{p.id}</Silk>;
  const pcb = (fill: string, t = 1.6 * k, top?: ReactNode): Box => ({ a: 0, b: 0, c: 0, l, w, h: Math.min(t, h), fill, top });
  switch (p.shape) {
    case 'sbc': {
      const t = 1.6; const n = Math.min(20, Math.floor((l * 0.62) / 2.54)); const usb = (b: number, bw: number, hh: number): Box => ({ a: l - l * 0.2, b, c: t, l: l * 0.22, w: bw, h: hh, fill: METAL, side: <><rect x={bw * 0.14} y={hh * 0.14} width={bw * 0.72} height={hh * 0.3} fill="#10131d" /><rect x={bw * 0.14} y={hh * 0.56} width={bw * 0.72} height={hh * 0.3} fill="#10131d" /></> });
      return [pcb(PCB.sbc, t, <>{traces(l, w, '#4fa792')}{holes(l, w)}{ref}</>),
        { a: l * 0.09, b: w - 6.4, c: t, l: n * 2.54, w: 5, h: 6, fill: DARK, top: <path d={dots(n, 0.8, 1, 2.54, 1) + dots(n, 0.8, 3.1, 2.54, 1)} fill={GOLD} /> },
        usb(w * 0.7, w * 0.25, h * 0.8), usb(w * 0.38, w * 0.25, h * 0.8), { a: l * 0.78, b: w * 0.05, c: t, l: l * 0.24, w: w * 0.28, h: h * 0.7, fill: METAL, side: <rect x={w * 0.05} y={h * 0.16} width={w * 0.18} height={h * 0.42} fill="#10131d" /> },
        { a: l * 0.29, b: w * 0.36, c: t, l: w * 0.31, w: w * 0.31, h: 2.4, fill: '#c3ccdb', top: <><rect x={1.4} y={1.4} width={w * 0.31 - 2.8} height={w * 0.31 - 2.8} fill="none" stroke="#8793aa" strokeWidth={0.5} /><path d={`M${w * 0.09} ${w * 0.12}h${w * 0.13}M${w * 0.09} ${w * 0.17}h${w * 0.09}`} stroke="#6f7b92" strokeWidth={0.9} /></> },
        { a: l * 0.54, b: w * 0.38, c: t, l: w * 0.18, w: w * 0.25, h: 1.6, fill: DARK }, { a: l * 0.11, b: w * 0.4, c: t, l: w * 0.12, w: w * 0.12, h: 1.4, fill: DARK },
        { a: l * 0.1, b: -1, c: t, l: 9, w: 7, h: 3.2, fill: METAL, front: <rect x={1} y={0.8} width={7} height={1.7} rx={0.8} fill="#10131d" /> }, { a: l * 0.27, b: -1, c: t, l: 7, w: 7, h: 3, fill: METAL, front: <rect x={1} y={0.8} width={5} height={1.4} fill="#10131d" /> }, { a: l * 0.43, b: -1, c: t, l: 7, w: 7, h: 3, fill: METAL, front: <rect x={1} y={0.8} width={5} height={1.4} fill="#10131d" /> }];
    }
    case 'mcu': {
      const t = 1.6 * k; const n = Math.max(4, Math.min(22, Math.round((p.pins || 30) / 2))); const dx = (l * 0.9) / n; const row = (b: number): Box => ({ a: l * 0.05, b, c: t, l: l * 0.9, w: 2.5 * k, h: 2.6 * k, fill: DARK, top: <path d={dots(n, dx * 0.3, 0.7 * k, dx, Math.min(1.1 * k, dx * 0.5))} fill={GOLD} /> });
      return [pcb(PCB.mcu, t, <>{traces(l, w, '#5f7fc2')}{ref}</>), row(w - 2.9 * k), row(0.4 * k),
        ...(p.wireless ? [{ a: l * 0.02, b: w * 0.2, c: t, l: l * 0.4, w: w * 0.6, h: 3 * k, fill: '#b7c1d3', top: <><rect width={l * 0.13} height={w * 0.6} fill="#1a2238" /><path d={`M${l * 0.03} ${w * 0.08}h${l * 0.07}v${w * 0.1}h${-l * 0.07}v${w * 0.1}h${l * 0.07}v${w * 0.1}h${-l * 0.07}v${w * 0.1}h${l * 0.07}`} fill="none" stroke={GOLD} strokeWidth={0.8 * k} /><path d={`M${l * 0.17} ${w * 0.18}h${l * 0.17}M${l * 0.17} ${w * 0.28}h${l * 0.11}`} stroke="#77839b" strokeWidth={0.9 * k} /></> } satisfies Box] : [{ a: l * 0.3, b: w * 0.32, c: t, l: w * 0.36, w: w * 0.36, h: 1.6 * k, fill: DARK } satisfies Box]),
        { a: l * 0.52, b: w * 0.42, c: t, l: w * 0.18, w: w * 0.18, h: 1.3 * k, fill: DARK }, { a: l - 6.4 * k, b: w * 0.36, c: t, l: 7 * k, w: w * 0.28, h: 2.8 * k, fill: METAL, side: <rect x={w * 0.04} y={0.8 * k} width={w * 0.2} height={1.3 * k} fill="#10131d" /> },
        ...[0.2, 0.68].map((y): Box => ({ a: l * 0.74, b: w * y, c: t, l: 3.4 * k, w: 3 * k, h: 1.7 * k, fill: METAL, top: <circle cx={1.7 * k} cy={1.5 * k} r={0.9 * k} fill={DARK} /> }))];
    }
    case 'screen': {
      const big = l >= 90; const m = big ? 6 : 2.6 * k; const glass = <><rect x={m} y={m} width={l - 2 * m} height={w - 2 * m - (big ? 0 : w * 0.14)} rx={big ? 1.5 : 0.8} fill="#070a12" /><path d={`M${l * 0.16} ${m}h${l * 0.2}L${l * 0.2} ${w - m - (big ? 0 : w * 0.14)}H${m}V${w * 0.55}z`} fill="#8fd8e8" opacity={0.07} /><path d={`M${l * 0.42} ${m}h${l * 0.05}L${l * 0.31} ${w - m - (big ? 0 : w * 0.14)}h${-l * 0.05}z`} fill="#8fd8e8" opacity={0.05} /><g transform={`translate(${l / 2} ${w / 2 - (big ? 0 : w * 0.05)}) scale(${big ? 1.15 : 0.42 * k})`} opacity={0.5}><path d="M-3 -9h6v2h-1v5l5 7v3H-7v-3l5 -7v-5h-1z" fill="none" stroke="#72d6e8" strokeWidth={1.2} /><path d="M-4 3h8l2 3v1H-6v-1z" fill="#72d6e8" /></g></>;
      return big ? [{ a: 0, b: 0, c: 0, l, w, h, fill: '#2c3650', top: <><rect x={1.2} y={1.2} width={l - 2.4} height={w - 2.4} rx={3} fill="#141a29" />{glass}</> }] : [pcb(PCB.add, 1.6 * k, <path d={dots(5, l * 0.3, w - 2.6 * k, l * 0.09, 1.2 * k)} fill={GOLD} />), { a: l * 0.03, b: w * 0.14, c: 1.6 * k, l: l * 0.94, w: w * 0.84, h: Math.max(1.4 * k, h * 0.35), fill: '#1d2436', top: <g transform={`scale(.94 .84)`}>{glass}</g> }];
    }
    case 'keyboard': {
      const rows = 5; const m = 5; const kh = (w - 2 * m) / rows; const widths = [[...Array(13).fill(1), 2], [1.5, ...Array(12).fill(1), 1.5], [1.8, ...Array(11).fill(1), 2.2], [2.3, ...Array(10).fill(1), 1.7, 1], [1.3, 1.3, 1.3, 5.6, 1.3, 1.2, 1, 1, 1]] as number[][]; const cap: [number, number, number, number, number][] = [];
      widths.forEach((r, j) => { const u = (l - 2 * m) / r.reduce((a, b) => a + b, 0); let x = m; r.forEach((v, i) => { cap.push([x + 0.8, m + j * kh + 0.8, v * u - 1.6, kh - 1.6, j === 0 && i === 0 ? 1 : j === 2 && i === r.length - 1 ? 2 : 0]); x += v * u; }); });
      const d = (kind: number, y = 0) => cap.filter((c) => c[4] === kind || kind < 0).map(([x, yy, cw, ch]) => `M${x.toFixed(1)} ${(yy + y).toFixed(1)}h${cw.toFixed(1)}v${ch.toFixed(1)}h${(-cw).toFixed(1)}z`).join('');
      return [{ a: 0, b: 0, c: 0, l, w, h, fill: '#2b344b', top: <><rect x={2.4} y={2.4} width={l - 4.8} height={w - 4.8} rx={2} fill="#121724" /><path d={d(-1, 1.7)} fill="#0a0d15" /><path d={d(0)} fill="#465372" /><path d={d(1)} fill="#a899ef" /><path d={d(2)} fill="#72d6e8" /><path d={cap.map(([x, y, cw]) => `M${(x + 1).toFixed(1)} ${(y + 1.3).toFixed(1)}h${(cw - 2).toFixed(1)}`).join('')} stroke="#7385ab" strokeWidth={0.7} /></>, front: <rect x={l * 0.46} y={h * 0.4} width={l * 0.08} height={h * 0.2} rx={1} fill="#10131d" /> }];
    }
    case 'storage': return [pcb(PCB.add, 1.6, <>{holes(l, w)}{traces(l, w, '#6f74c9')}{ref}</>), { a: l * 0.1, b: w * 0.3, c: 1.6, l: l * 0.8, w: Math.min(22, w * 0.42), h: Math.max(2.4, h * 0.36), fill: '#171c2a', top: <><rect x={l * 0.1} y={2.5} width={l * 0.44} height={Math.min(22, w * 0.42) - 5} rx={0.8} fill="#a899ef" opacity={0.9} /><path d={`M${l * 0.13} 7h${l * 0.26}M${l * 0.13} 10.5h${l * 0.18}`} stroke="#231c45" strokeWidth={1.4} /><rect x={l * 0.6} y={4} width={l * 0.12} height={Math.min(22, w * 0.42) - 8} fill="#262e42" /></> }, { a: l * 0.3, b: w - 6, c: 1.6, l: l * 0.4, w: 4, h: Math.max(3, h * 0.6), fill: DARK }];
    case 'cooler': {
      const n = 13; const fh = h * 0.62; const fins = range(n).map((i): Box => ({ a: 0, b: (i * w) / n + 0.6, c: h * 0.3, l: l * 0.46, w: (w / n) * 0.5, h: fh, fill: '#b8c2d4' }));
      return [{ a: 0, b: 0, c: 0, l, w, h: h * 0.3, fill: '#97a3ba' }, ...fins, { a: l * 0.72, b: w * 0.5, c: h * 0.3, r: Math.min(l * 0.25, w * 0.43), h: fh, fill: '#28324a', top: <Blades r={Math.min(l * 0.25, w * 0.43)} /> }];
    }
    case 'fan': return [{ a: 0, b: 0, c: 0, l, w, h, fill: '#2b3650', top: <>{holes(l, w, 1.6 * k, 3.4 * k)}<circle cx={l / 2} cy={w / 2} r={Math.min(l, w) * 0.45} fill="#0b0e17" /><g transform={`translate(${l / 2} ${w / 2})`}><Blades r={Math.min(l, w) * 0.45} /></g></> }];
    case 'supply': return [{ a: 0, b: 0, c: 0, l, w, h, fill: '#38435e', top: <><rect x={3} y={3} width={l - 6} height={w - 6} rx={3} fill="none" stroke="#53617f" strokeWidth={0.9} /><path d={`M${l * 0.53} ${w * 0.24}l${-l * 0.16} ${w * 0.3}h${l * 0.12}l${-l * 0.04} ${w * 0.23}l${l * 0.18} ${-w * 0.32}h${-l * 0.13}l${l * 0.07} ${-w * 0.21}z`} fill="#e8b96f" /></>, front: <><rect x={l * 0.36} y={h * 0.38} width={l * 0.28} height={h * 0.2} rx={h * 0.1} fill="#10131d" /><path d={`M4 ${h * 0.84}h${l - 8}`} stroke="#2b3449" strokeWidth={1} /></>, side: <path d={`M${w * 0.2} ${h * 0.3}v${h * 0.4}M${w * 0.32} ${h * 0.3}v${h * 0.4}M${w * 0.44} ${h * 0.3}v${h * 0.4}`} stroke="#1a2131" strokeWidth={1.4} /> }];
    case 'sensor': return [pcb(PCB.sensor, 1.6 * k, <>{holes(l, w, 1.1 * k, 2.4 * k)}<path d={dots(5, l * 0.28, w - 2.4 * k, l * 0.1, 1.2 * k)} fill={GOLD} /></>), { a: l * 0.38, b: w * 0.42, c: 1.6 * k, l: Math.min(l, w) * 0.34, w: Math.min(l, w) * 0.34, h: 1.6 * k, fill: METAL, top: <circle cx={Math.min(l, w) * 0.17} cy={Math.min(l, w) * 0.17} r={0.7 * k} fill="#0b0d14" /> }, { a: l * 0.18, b: w * 0.5, c: 1.6 * k, l: 2.2 * k, w: 1.4 * k, h: 1 * k, fill: DARK }, { a: l * 0.72, b: w * 0.46, c: 1.6 * k, l: 2.6 * k, w: 2.6 * k, h: 1 * k, fill: DARK }];
    case 'knob': { const r = Math.min(l, w) * 0.4; return [{ a: 0, b: 0, c: 0, l, w, h: h * 0.3, fill: METAL }, { a: l / 2, b: w / 2, c: h * 0.3, r: r * 0.62, h: h * 0.16, fill: '#7f8ba3' }, { a: l / 2, b: w / 2, c: h * 0.46, r, h: h * 0.54, fill: '#3a4766', top: <><circle r={r * 0.8} fill="#45547a" /><path d={`M0 ${-r * 0.72}V${-r * 0.2}`} stroke="#72d6e8" strokeWidth={r * 0.17} strokeLinecap="round" /></> }]; }
    case 'button': return [{ a: 0, b: 0, c: 0, l, w, h: h * 0.52, fill: '#2a3145', top: <><circle cx={l * 0.13} cy={w * 0.13} r={l * 0.05} fill={METAL} /><circle cx={l * 0.87} cy={w * 0.13} r={l * 0.05} fill={METAL} /><circle cx={l * 0.13} cy={w * 0.87} r={l * 0.05} fill={METAL} /><circle cx={l * 0.87} cy={w * 0.87} r={l * 0.05} fill={METAL} /></> }, { a: l / 2, b: w / 2, c: h * 0.52, r: Math.min(l, w) * 0.33, h: h * 0.48, fill: '#e39a6c' }];
    case 'led': { const r = Math.min(l, w) * 0.42; return [{ a: l / 2, b: w / 2, c: 0, r: r * 1.12, h: h * 0.16, fill: '#83c7aa', glass: true }, { a: l / 2, b: w / 2, c: h * 0.16, r, h: h * 0.62, fill: '#83c7aa', glass: true, top: <><circle r={r} fill="#b4e6d0" opacity={0.6} /><circle cx={-r * 0.25} cy={-r * 0.3} r={r * 0.3} fill="#f0fff8" opacity={0.8} /></> }]; }
    case 'resistor': { const b = bands(p.ohms); const band = (y: number) => b.map((c, i) => <rect key={i} x={l * (0.27 + i * 0.13)} y={0} width={l * 0.055} height={y} fill={c} />); return [{ a: 0, b: w * 0.42, c: h * 0.35, l: l * 0.2, w: w * 0.16, h: h * 0.16, fill: METAL }, { a: l * 0.18, b: 0, c: 0, l: l * 0.64, w, h, fill: '#cdb48a', top: <g transform={`translate(${-l * 0.18})`}>{band(w)}</g>, front: <g transform={`translate(${-l * 0.18})`} opacity={0.86}>{band(h)}</g> }, { a: l * 0.82, b: w * 0.42, c: h * 0.35, l: l * 0.18, w: w * 0.16, h: h * 0.16, fill: METAL }]; }
    case 'capacitor': { const r = Math.min(l, w) * 0.48; return [{ a: l / 2, b: w / 2, c: 0, r, h, fill: '#3c4b73', top: <><circle r={r * 0.86} fill="#b8c2d4" /><path d={`M${-r * 0.5} 0H${r * 0.5}M0 ${-r * 0.5}V${r * 0.5}`} stroke="#8490a8" strokeWidth={r * 0.1} /></> }]; }
    case 'chip': { const n = Math.max(3, Math.min(14, Math.round((p.pins || 16) / 2))); return [{ a: l * 0.03, b: -w * 0.1, c: 0, l: l * 0.94, w: w * 1.2, h: h * 0.25, fill: '#10131d', top: <path d={dots(n, l * 0.02, 0, (l * 0.92) / n, w * 0.1) + dots(n, l * 0.02, w * 1.1, (l * 0.92) / n, w * 0.1)} fill={METAL} /> }, { a: 0, b: 0, c: h * 0.25, l, w, h: h * 0.75, fill: '#222a3c', top: <><circle cx={w * 0.2} cy={w * 0.78} r={w * 0.07} fill="#5b6785" /><Silk x={l * 0.24} y={w * 0.62} s={w * 0.36}>{p.id}</Silk></> }]; }
    case 'regulator': return [pcb(PCB.plain, 1.6 * k, <path d={dots(3, l * 0.08, w * 0.08, l * 0.12, 1.5 * k) + dots(3, l * 0.58, w * 0.08, l * 0.12, 1.5 * k)} fill={GOLD} />), { a: l * 0.36, b: w * 0.3, c: 1.6 * k, l: w * 0.48, w: w * 0.48, h: Math.max(2, h - 1.6 * k), fill: '#6d7890' }, { a: l * 0.12, b: w * 0.4, c: 1.6 * k, l: l * 0.13, w: w * 0.26, h: 1.4 * k, fill: DARK }, { a: l * 0.82, b: w * 0.55, c: 1.6 * k, r: w * 0.12, h: 2.4 * k, fill: '#c9a469' }];
    case 'motor': return [{ a: 0, b: 0, c: 0, l, w, h: h * 0.72, fill: '#34538a', front: <Silk x={l * 0.1} y={h * 0.46} s={h * 0.2}>{p.id}</Silk> }, { a: l * 0.3, b: w / 2, c: h * 0.72, r: w * 0.42, h: h * 0.14, fill: '#2a4371' }, { a: l * 0.3, b: w / 2, c: h * 0.86, r: w * 0.16, h: h * 0.14, fill: '#eef1f7' }];
    case 'connector': { const n = Math.max(2, Math.min(8, p.pins || 2)); return [{ a: 0, b: 0, c: 0, l, w, h, fill: '#3f7f74', top: <>{range(n).map((i) => <circle key={i} cx={((i + 0.5) * l) / n} cy={w / 2} r={Math.min(l / n, w) * 0.32} fill={METAL} />)}</>, front: <>{range(n).map((i) => <rect key={i} x={((i + 0.22) * l) / n} y={h * 0.45} width={(l / n) * 0.56} height={h * 0.38} fill="#10131d" />)}</> }]; }
    case 'hub': return [{ a: 0, b: 0, c: 0, l, w, h, fill: '#36425e', front: <>{range(3).map((i) => <rect key={i} x={l * (0.1 + i * 0.28)} y={h * 0.3} width={l * 0.22} height={h * 0.38} rx={0.8} fill="#10131d" />)}</> }];
    // No drawing exists for this kind of part. An open box says so better than a picture of something else would.
    case 'generic': return [{ a: 0, b: 0, c: 0, l, w, h, fill: '#3a4766', ghost: true, top: <><path d={`M0 0L${l} ${w}M${l} 0L0 ${w}`} stroke="#5b6785" strokeWidth={0.6} strokeDasharray="3 2" /><Silk x={l * 0.08} y={w * 0.9} s={Math.min(8, w * 0.24)}>{p.id}</Silk></> }];
  }
}
const Blades = ({ r }: { r: number }) => <><path d={range(7).map((i) => { const a = (i * Math.PI * 2) / 7; const q = (t: number, m: number) => `${(Math.cos(a + t) * r * m).toFixed(2)} ${(Math.sin(a + t) * r * m).toFixed(2)}`; return `M${q(0, 0.26)}Q${q(0.1, 0.65)} ${q(0.42, 0.92)}L${q(0.95, 0.9)}Q${q(0.6, 0.6)} ${q(0.55, 0.26)}z`; }).join('')} fill="#56658a" /><circle r={r * 0.3} fill="#38445f" /></>;

const EDGE = { vectorEffect: 'non-scaling-stroke' as const, strokeWidth: 0.75 };
function BoxArt({ b, o, f, c, eye, dash }: { b: Box; o: V3; f: Frame; c: Cam; eye: V3; dash: boolean }) {
  const at = (x: number, y: number, z: number) => mix(o, local(f, b.a + x, b.b + y, b.c + z), 1); const neg = (v: V3): V3 => ({ x: -v.x, y: -v.y, z: -v.z }); const op = b.ghost ? 0.32 : 1; const sd = dash || b.ghost ? '3 3' : undefined;
  const face = (key: string, m: string, l: number, w: number, k: number, kid?: ReactNode) => <g key={key} transform={m}><rect width={l} height={w} fill={shade(b.fill, k)} fillOpacity={op} stroke={shade(b.fill, Math.min(1.45, k + 0.42))} strokeDasharray={sd} {...EDGE} />{kid}</g>;
  return <>{eye.y < 0 ? face('f', lay(c, at(0, 0, b.h), f.u, neg(f.w)), b.l, b.h, 0.72, b.front) : face('k', lay(c, at(0, b.w, b.h), f.u, neg(f.w)), b.l, b.h, 0.9)}{eye.x > 0 ? face('s', lay(c, at(b.l, 0, b.h), f.v, neg(f.w)), b.w, b.h, 0.52, b.side) : face('q', lay(c, at(0, 0, b.h), f.v, neg(f.w)), b.w, b.h, 0.6)}{eye.z > 0 ? face('t', lay(c, at(0, b.w, b.h), f.u, neg(f.v)), b.l, b.w, 1, b.top) : face('u', lay(c, at(0, b.w, 0), f.u, neg(f.v)), b.l, b.w, 0.6)}</>;
}
function TubeArt({ b, o, f, c }: { b: Tube; o: V3; f: Frame; c: Cam }) {
  const ring = (z: number) => range(28).map((i) => { const a = (i * Math.PI * 2) / 28; return project(c, mix(o, local(f, b.a + Math.cos(a) * b.r, b.b + Math.sin(a) * b.r, b.c + z), 1)); }); const lo = ring(0); const hi = ring(b.h); const line = shade(b.fill, 1.3);
  return <g fillOpacity={b.glass ? 0.7 : 1}><path d={pathOf(hull([...lo, ...hi]))} fill={shade(b.fill, 0.62)} stroke={line} strokeWidth={0.5} /><path d={pathOf(hull([...lo, ...hi].filter((_, i) => i % 28 > 14 || i % 28 === 0)))} fill={shade(b.fill, 0.8)} opacity={0.55} /><path d={pathOf(hi)} fill={b.fill} stroke={line} strokeWidth={0.6} />{b.top && <g transform={lay(c, mix(o, local(f, b.a, b.b, b.c + b.h), 1), f.u, { x: -f.v.x, y: -f.v.y, z: -f.v.z })}>{b.top}</g>}</g>;
}
/** Draws one part where it stands when assembled. Taking it apart only moves the finished drawing, which is cheap. */
export const PartArt = memo(function PartArt({ p, cam }: { p: ScenePart; cam: Cam }) {
  const { f, o } = pose(p); const eye: V3 = { x: dot(cam.eye, f.u), y: dot(cam.eye, f.v), z: dot(cam.eye, f.w) }; const flat = frame(); const list = pieces(p);
  const size = (q: Piece): [V3, Size] => (isTube(q) ? [{ x: q.a - q.r, y: q.b - q.r, z: q.c }, { l: 2 * q.r, w: 2 * q.r, h: q.h }] : [{ x: q.a, y: q.b, z: q.c }, q]);
  const order = p.tilt ? list.map((_, i) => String(i)) : paintOrder(list.map((q, i) => solid(String(i), ...size(q), flat)), eye);
  return <>{order.map((k) => { const q = list[+k]!; return isTube(q) ? <TubeArt key={k} b={q} o={o} f={f} c={cam} /> : <BoxArt key={k} b={q} o={o} f={f} c={cam} eye={eye} dash={p.outline === 'unknown'} />; })}</>;
});

const quad = (c: Cam, ps: [number, number, number][]) => pathOf(ps.map(([x, y, z]) => project(c, { x, y, z })));
/** The open tray of the enclosure. The far half is painted before its contents, the near half after them. */
export const Tray = memo(function Tray({ size, wall: t, cam: c, half }: { size: Size; wall: number; cam: Cam; half: 'far' | 'near' }) {
  const { l, w, h } = size; const f = 3; const S = { stroke: '#6f80a6', strokeWidth: 0.8, strokeLinejoin: 'round' as const };
  if (half === 'far') return <g {...S}><path d={quad(c, [[t, t, f], [l - t, t, f], [l - t, w - t, f], [t, w - t, f]])} fill="#1a2133" /><g transform={lay(c, { x: t, y: w - t, z: f }, { x: 1, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })} stroke="none" fill="#2c3752">{[[10, 10], [l - 2 * t - 10, 10], [10, w - 2 * t - 10], [l - 2 * t - 10, w - 2 * t - 10]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.4} stroke="#6f80a6" strokeWidth={0.7} />)}</g>
    <path d={quad(c, [[t, w - t, f], [l - t, w - t, f], [l - t, w - t, h], [t, w - t, h]])} fill="#232d45" /><path d={quad(c, [[t, t, f], [t, w - t, f], [t, w - t, h], [t, t, h]])} fill="#1e273c" /><path d={quad(c, [[0, w, h], [l, w, h], [l - t, w - t, h], [t, w - t, h]])} fill="#43527a" /><path d={quad(c, [[0, 0, h], [0, w, h], [t, w - t, h], [t, t, h]])} fill="#3d4b70" /></g>;
  return <g {...S}><path d={quad(c, [[0, 0, 0], [l, 0, 0], [l, 0, h], [0, 0, h]])} fill="#33405f" fillOpacity={0.62} /><path d={quad(c, [[l, 0, 0], [l, w, 0], [l, w, h], [l, 0, h]])} fill="#27314b" fillOpacity={0.7} /><path d={quad(c, [[0, 0, h], [l, 0, h], [l - t, t, h], [t, t, h]])} fill="#506190" /><path d={quad(c, [[l, 0, h], [l, w, h], [l - t, w - t, h], [l - t, t, h]])} fill="#43527a" /></g>;
});
export const Plate = memo(function Plate({ at, size, cam }: { at: V3; size: Size; cam: Cam }) { return <BoxArt b={{ a: 0, b: 0, c: 0, ...size, fill: '#2f3b58', top: <>{holes(size.l, size.w, 1.8, 5)}<rect x={STEP * 0.5} y={STEP * 0.5} width={size.l - STEP} height={size.w - STEP} rx={2} fill="none" stroke="#4c5c84" strokeWidth={0.6} /></> }} o={at} f={frame()} c={cam} eye={cam.eye} dash={false} />; });
