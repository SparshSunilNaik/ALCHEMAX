// Draws the facility. Still parts are painted once into a buffer; only lamps, screens and machines are painted per frame.
import { ROOM_IDS, type RoomId } from '../../core/events.ts';
import type { Actor, Director } from './director.ts';
import { FLOOR_Y, H, LAYOUT, LIFT_W, LIFT_X, ROOM_W, W } from './map.ts';
import { sprite, SPRITE_H, SPRITE_W } from './sprites.ts';

type Ctx = CanvasRenderingContext2D;
type R = (x: number, y: number, w: number, h: number, c: string) => void;
const rect = (g: Ctx): R => (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const RH = 100; // room top to floor line

const THEME: Record<RoomId, { wall: string; panel: string; trim: string; lamp: string; floor: string }> = {
  archive: { wall: '#2a2a48', panel: '#313257', trim: '#6fcf97', lamp: '#ffe9b0', floor: '#4a3b52' },
  intelligence: { wall: '#2c2150', panel: '#352863', trim: '#d878b0', lamp: '#e3b5ff', floor: '#3b2f62' },
  simulation: { wall: '#1f2a52', panel: '#263463', trim: '#7fa8ff', lamp: '#b5d2ff', floor: '#2f3a68' },
  vault: { wall: '#2b2747', panel: '#363157', trim: '#f4bd4f', lamp: '#ffe2a0', floor: '#443c5e' },
  electronics: { wall: '#2b2548', panel: '#352d58', trim: '#f4bd4f', lamp: '#fff0c4', floor: '#46395f' },
  embedded: { wall: '#1d2d4c', panel: '#24375c', trim: '#5fdbe6', lamp: '#c4f6ff', floor: '#2f4163' },
  fabrication: { wall: '#33253f', panel: '#40304d', trim: '#f08a4b', lamp: '#ffd9b0', floor: '#4d3d50' },
  robotics: { wall: '#22304a', panel: '#2a3b59', trim: '#5fcf97', lamp: '#c9ffe2', floor: '#36465f' },
};
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

const GLYPH: Record<string, string[]> = { A: ['.##.', '#..#', '####', '#..#', '#..#'], L: ['#...', '#...', '#...', '#...', '####'], C: ['.###', '#...', '#...', '#...', '.###'], H: ['#..#', '#..#', '####', '#..#', '#..#'], E: ['####', '#...', '###.', '#...', '####'], M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], X: ['#..#', '#..#', '.##.', '#..#', '#..#'] };
const signLetters = 'ALCHEMAX'.split('');
function sign(r: R, x: number, y: number, s: number, lit: (i: number) => string) { let cx = x; signLetters.forEach((ch, i) => { const m = GLYPH[ch]!; m.forEach((row, j) => { for (let k = 0; k < row.length; k++) if (row[k] === '#') r(cx + k * s, y + j * s, s, s, lit(i)); }); cx += (m[0]!.length + 1) * s; }); }

export function paintStatic(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; const r = rect(g);
  // Night over the city
  const bands = ['#0f1020', '#12132a', '#171634', '#1d1a3f', '#251f4b', '#2f2657', '#3c2c62']; bands.forEach((b, i) => r(0, i * 13, W, 14, b));
  for (let i = 0; i < 110; i++) { const x = hash(i) * W; const y = hash(i + 500) * 62; r(x, y, 1, 1, hash(i + 900) > 0.8 ? '#ffffff' : '#7f7ab8'); }
  r(604, 9, 16, 16, '#efe6ff'); r(602, 12, 20, 10, '#efe6ff'); r(607, 7, 10, 20, '#efe6ff'); r(609, 12, 4, 3, '#cfc2ea'); r(614, 18, 3, 3, '#cfc2ea'); r(606, 19, 2, 2, '#cfc2ea');
  for (const [seed, base, col, win] of [[1, 40, '#1c1838', '#51457f'], [40, 26, '#151229', '#8a6a4f']] as const) { let x = -4; let i = seed; while (x < W) { const w = 14 + Math.floor(hash(i) * 26); const h = Math.floor(base * (0.35 + hash(i + 60) * 0.75)); r(x, 82 - h, w, h, col); if (hash(i + 7) > 0.6) r(x + w / 2, 82 - h - 6, 1, 6, col); for (let a = x + 3; a < x + w - 3; a += 4) for (let b = 82 - h + 4; b < 80; b += 5) if (hash(a * 3 + b * 7 + seed) > 0.68) r(a, b, 2, 2, win); x += w + Math.floor(hash(i + 3) * 6); i++; } }
  // Ground
  r(0, 82, W, H - 82, '#13111f'); r(0, 304, W, 32, '#191527');
  for (let i = 0; i < 90; i++) r(hash(i + 20) * W, 308 + hash(i + 77) * 26, 2 + hash(i) * 5, 1 + hash(i + 9) * 2, '#251f38');
  // Shell
  r(6, 72, W - 12, 232, '#3c3763'); r(6, 72, W - 12, 2, '#6a62a3'); r(6, 74, 2, 230, '#524b85'); r(W - 8, 74, 2, 230, '#2a2549'); r(4, 68, W - 8, 5, '#4b447b'); r(4, 68, W - 8, 1, '#8078bd'); r(6, 184, W - 12, 8, '#3c3763'); r(6, 184, W - 12, 1, '#5d5695');
  for (let x = 14; x < W - 14; x += 22) { r(x, 187, 2, 2, '#24203f'); r(x, 70, 2, 1, '#2e294f'); }
  // Roof furniture
  r(40, 58, 34, 10, '#4b447b'); r(40, 58, 34, 1, '#8078bd'); for (let i = 0; i < 7; i++) r(43 + i * 4, 61, 2, 5, '#2a2549');
  r(98, 38, 2, 30, '#6a62a3'); r(92, 44, 14, 1, '#6a62a3'); r(94, 50, 10, 1, '#6a62a3');
  r(640, 46, 26, 22, '#4b447b'); r(640, 46, 26, 2, '#8078bd'); r(643, 52, 20, 1, '#37315e'); r(643, 58, 20, 1, '#37315e'); r(643, 66, 3, 3, '#2a2549'); r(660, 66, 3, 3, '#2a2549');
  r(560, 60, 4, 8, '#6a62a3'); g.fillStyle = '#b9b2e6'; for (let i = 0; i < 12; i++) r(553 + i, 60 - Math.round(Math.sqrt(Math.max(0, 36 - (i - 6) ** 2)) * 0.8), 2, 2, '#b9b2e6'); r(558, 50, 1, 6, '#6a62a3');
  r(312, 60, 2, 8, '#6a62a3'); r(416, 60, 2, 8, '#6a62a3'); r(296, 33, 138, 28, '#1a1630'); r(296, 33, 138, 1, '#6a62a3'); r(296, 60, 138, 1, '#37315e');
  // Conduits under the floor
  r(0, 314, W, 4, '#332c55'); r(0, 314, W, 1, '#5d5695'); r(0, 324, W, 3, '#2a2447'); for (let x = 30; x < W; x += 64) { r(x, 312, 5, 8, '#4b447b'); r(x + 30, 322, 4, 7, '#3c3763'); }
  // Lift shaft
  const lx = LIFT_X - LIFT_W / 2 + 1; r(lx, 78, LIFT_W - 2, 222, '#17142a'); r(lx, 78, 1, 222, '#524b85'); r(lx + LIFT_W - 3, 78, 1, 222, '#524b85'); for (let y = 82; y < 298; y += 8) { r(lx + 2, y, 2, 4, '#262142'); r(lx + LIFT_W - 6, y, 2, 4, '#262142'); }
  for (const id of ROOM_IDS) roomShell(r, id);
  archive(r); intelligence(r); simulation(r); vault(r); electronics(r); embedded(r); fabrication(r); robotics(r);
  return c;
}

function roomShell(r: R, id: RoomId) {
  const { x, y } = LAYOUT[id]; const t = THEME[id];
  r(x, y, ROOM_W, RH + 6, t.wall);
  for (let i = 0; i < 5; i++) { r(x + 2 + i * 33, y + 10, 30, 62, t.panel); r(x + 2 + i * 33, y + 10, 30, 1, lighten(t.panel, 16)); r(x + 4 + i * 33, y + 12, 1, 1, lighten(t.panel, 30)); r(x + 29 + i * 33, y + 12, 1, 1, lighten(t.panel, 30)); }
  r(x, y + 74, ROOM_W, 2, t.trim + '66'); r(x, y + 76, ROOM_W, 24, darken(t.wall, 10));
  r(x, y, ROOM_W, 5, '#4b447b'); r(x, y + 5, ROOM_W, 1, '#211d3a'); for (let i = 0; i < 6; i++) r(x + 8 + i * 28, y + 1, 12, 2, '#37315e');
  r(x, y + RH, ROOM_W, 6, t.floor); r(x, y + RH, ROOM_W, 1, lighten(t.floor, 28)); for (let i = 0; i < 9; i++) r(x + 10 + i * 18, y + RH + 2, 8, 1, darken(t.floor, 14));
  // Doorways on both sides. Outer walls stay closed.
  const inner = (side: 0 | 1) => { const c = LAYOUT[id].col; return side ? c !== 3 : c !== 0; };
  for (const side of [0, 1] as const) if (inner(side)) { const dx = side ? x + ROOM_W - 1 : x - 6; r(dx, y + 60, 7, 40, '#201b38'); r(dx, y + 57, 7, 3, t.trim); r(dx, y + 100, 7, 6, '#5d5695'); }
  // Lamps
  for (const lx of [36, 118]) { r(x + lx, y + 5, 14, 3, '#6a62a3'); r(x + lx + 1, y + 8, 12, 1, t.lamp); }
}
const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const shiftCol = (c: string, d: number) => `#${[1, 3, 5].map((i) => hex2(parseInt(c.slice(i, i + 2), 16) + d)).join('')}`;
const lighten = (c: string, d: number) => shiftCol(c, d); const darken = (c: string, d: number) => shiftCol(c, -d);
const at = (id: RoomId) => LAYOUT[id];
const table = (r: R, x: number, floor: number, w: number, h: number, top: string, leg = '#2a2549') => { r(x, floor - h, w, 3, top); r(x, floor - h, w, 1, lighten(top, 40)); r(x, floor - h + 3, w, 1, '#1a1630'); r(x + 2, floor - h + 4, 3, h - 4, leg); r(x + w - 5, floor - h + 4, 3, h - 4, leg); };
const monitor = (r: R, x: number, y: number, w: number, h: number) => { r(x, y, w, h, '#14121f'); r(x, y, w, 1, '#8c86bd'); r(x, y, 1, h, '#5d5695'); r(x + w - 1, y, 1, h, '#3c3763'); r(x, y + h - 1, w, 1, '#3c3763'); };

function archive(r: R) {
  const { x, y } = at('archive'); const f = y + RH; const books = ['#d878b0', '#5fdbe6', '#f4bd4f', '#6fcf97', '#a99bf5', '#f08a4b', '#e8e4ff', '#5b8fd6'];
  for (const [sx, w] of [[6, 58], [112, 46]] as const) { r(x + sx, y + 16, w, 84, '#5a3d4b'); r(x + sx, y + 16, w, 2, '#8a6070'); r(x + sx + 2, y + 18, w - 4, 80, '#2a1f33'); for (let s = 0; s < 5; s++) { const by = y + 32 + s * 16; r(x + sx + 2, by, w - 4, 2, '#7a5464'); let bx = x + sx + 3; let k = s * 13 + sx; while (bx < x + sx + w - 6) { const bw = 2 + Math.floor(hash(k) * 3); const bh = 8 + Math.floor(hash(k + 5) * 5); if (hash(k + 11) > 0.14) { const c = books[Math.floor(hash(k + 3) * books.length)]!; r(bx, by - bh, bw, bh, darken(c, 36)); r(bx, by - bh, 1, bh, darken(c, 8)); if (bw > 2) r(bx + 1, by - bh + 2, bw - 1, 1, '#ffffff66'); } bx += bw + (hash(k + 9) > 0.85 ? 3 : 0); k++; } } }
  table(r, x + 70, f, 38, 20, '#8a6070'); r(x + 74, f - 24, 14, 3, '#e8e4ff'); r(x + 75, f - 25, 12, 1, '#b9b2d3'); r(x + 92, f - 23, 10, 2, '#5b8fd6'); r(x + 92, f - 25, 9, 2, '#d878b0');
  r(x + 102, f - 32, 1, 12, '#c8cede'); r(x + 97, f - 34, 7, 3, '#6fcf97'); r(x + 98, f - 31, 5, 1, '#fff2c0');
  r(x + 72, y + 18, 34, 24, '#14121f'); r(x + 72, y + 18, 34, 1, '#8c86bd'); r(x + 75, y + 21, 13, 18, '#e8e4ff'); r(x + 77, y + 24, 9, 1, '#8a85ab'); r(x + 77, y + 27, 7, 1, '#8a85ab'); r(x + 77, y + 30, 9, 1, '#8a85ab'); r(x + 77, y + 33, 5, 1, '#8a85ab'); r(x + 91, y + 22, 12, 7, '#5b8fd6'); r(x + 91, y + 31, 12, 7, '#d878b0');
  r(x + 60, y + 30, 2, 70, '#a87c5f'); r(x + 66, y + 30, 2, 70, '#a87c5f'); for (let i = 0; i < 8; i++) r(x + 61, y + 36 + i * 8, 6, 1, '#c99d7c');
}
function intelligence(r: R) {
  const { x, y } = at('intelligence'); const f = y + RH;
  for (const sx of [6, 24, 130, 146]) { r(x + sx, f - 62, 15, 62, '#1b1730'); r(x + sx, f - 62, 15, 1, '#6a62a3'); r(x + sx, f - 62, 1, 62, '#4b447b'); for (let i = 0; i < 8; i++) r(x + sx + 2, f - 58 + i * 7, 11, 5, '#2a2447'); }
  r(x + 60, f - 10, 44, 10, '#3c3763'); r(x + 60, f - 10, 44, 1, '#8c86bd'); r(x + 66, f - 14, 32, 4, '#4b447b'); r(x + 66, y + 9, 32, 5, '#4b447b'); r(x + 70, y + 14, 24, 2, '#6a62a3'); r(x + 68, y + 18, 2, 68, '#8c86bd55'); r(x + 94, y + 18, 2, 68, '#8c86bd55');
  table(r, x + 104, f, 24, 18, '#5a4a8a'); monitor(r, x + 107, f - 32, 18, 13); r(x + 115, f - 19, 2, 1, '#8c86bd');
  table(r, x + 41, f, 18, 18, '#5a4a8a'); r(x + 44, f - 22, 6, 4, '#e8e4ff'); r(x + 50, f - 21, 2, 2, '#e8e4ff');
}
function simulation(r: R) {
  const { x, y } = at('simulation'); const f = y + RH;
  monitor(r, x + 10, y + 14, 92, 44); r(x + 52, y + 58, 6, 3, '#3c3763');
  r(x + 8, f - 20, 98, 20, '#2d3a70'); r(x + 8, f - 20, 98, 2, '#7fa8ff'); for (let i = 0; i < 4; i++) { r(x + 12 + i * 24, f - 15, 20, 11, '#1c2550'); r(x + 15 + i * 24, f - 12, 4, 4, '#4a5ea8'); r(x + 21 + i * 24, f - 12, 4, 4, '#4a5ea8'); }
  r(x + 122, y + 26, 34, 74, '#8fb4ff22'); r(x + 120, y + 22, 38, 5, '#5b6fb5'); r(x + 120, f - 5, 38, 5, '#5b6fb5'); r(x + 121, y + 27, 1, 68, '#b5d2ff88'); r(x + 157, y + 27, 1, 68, '#b5d2ff88'); r(x + 132, f - 16, 14, 11, '#4b447b'); r(x + 132, f - 16, 14, 1, '#8c86bd');
}
function vault(r: R) {
  const { x, y } = at('vault'); const f = y + RH;
  r(x + 6, y + 14, 152, 86, '#221d3b'); r(x + 6, y + 14, 152, 1, '#6a62a3'); for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) { const cx = x + 10 + k * 37; const cy = y + 18 + i * 41; r(cx, cy, 33, 37, '#15122a'); r(cx, cy, 33, 1, '#524b85'); r(cx, cy + 33, 33, 4, '#4b447b'); r(cx, cy + 33, 33, 1, '#8c86bd'); }
}
function electronics(r: R) {
  const { x, y } = at('electronics'); const f = y + RH;
  // tool wall
  r(x + 6, y + 13, 48, 32, '#3d3563'); for (let i = 0; i < 11; i++) for (let k = 0; k < 7; k++) r(x + 8 + i * 4, y + 15 + k * 4, 1, 1, '#2a2447'); r(x + 11, y + 18, 2, 14, '#c8cede'); r(x + 10, y + 30, 4, 7, '#e8604f'); r(x + 19, y + 18, 2, 9, '#c8cede'); r(x + 18, y + 26, 4, 9, '#f4bd4f'); r(x + 27, y + 18, 9, 3, '#c8cede'); r(x + 30, y + 21, 3, 14, '#5b8fd6'); r(x + 41, y + 18, 3, 7, '#c8cede'); r(x + 39, y + 25, 3, 10, '#6fcf97'); r(x + 43, y + 25, 3, 10, '#6fcf97');
  table(r, x + 6, f, 104, 22, '#c98f5a', '#4b3a55'); r(x + 10, f - 40, 34, 18, '#d6d2ea'); r(x + 10, f - 40, 34, 1, '#ffffff'); r(x + 12, f - 38, 20, 13, '#0f2a22'); r(x + 35, f - 37, 3, 3, '#5b6fb5'); r(x + 40, f - 37, 3, 3, '#5b6fb5'); r(x + 35, f - 32, 3, 3, '#e8604f'); r(x + 40, f - 32, 3, 3, '#f4bd4f'); r(x + 12, f - 23, 30, 1, '#8a85ab');
  r(x + 50, f - 34, 26, 12, '#4b447b'); r(x + 50, f - 34, 26, 1, '#8c86bd'); r(x + 53, f - 31, 9, 5, '#14121f'); r(x + 64, f - 31, 9, 5, '#14121f'); r(x + 54, f - 25, 2, 2, '#e8604f'); r(x + 58, f - 25, 2, 2, '#1a1630'); r(x + 65, f - 25, 2, 2, '#e8604f'); r(x + 69, f - 25, 2, 2, '#1a1630');
  r(x + 80, f - 25, 26, 3, '#f1eee4'); r(x + 82, f - 27, 5, 2, '#1d2438'); r(x + 91, f - 26, 2, 1, '#e8604f'); r(x + 95, f - 27, 3, 2, '#5fdbe6'); r(x + 100, f - 26, 3, 1, '#6fcf97');
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const c = ['#5b8fd6', '#e8604f', '#f4bd4f', '#6fcf97'][(i + k) % 4]!; r(x + 120 + i * 10, y + 16 + k * 9, 8, 7, darken(c, 60)); r(x + 120 + i * 10, y + 16 + k * 9, 8, 1, darken(c, 20)); r(x + 123 + i * 10, y + 19 + k * 9, 2, 1, '#ffffffaa'); }
  table(r, x + 118, f, 40, 18, '#6f63a8'); r(x + 122, f - 21, 18, 3, '#2f8f63'); r(x + 124, f - 22, 4, 1, '#14121f'); r(x + 131, f - 22, 3, 1, '#14121f'); r(x + 146, f - 30, 8, 12, '#c8cede'); r(x + 148, f - 28, 4, 4, '#1d2438');
}
function embedded(r: R) {
  const { x, y } = at('embedded'); const f = y + RH;
  table(r, x + 8, f, 92, 22, '#4f7fae', '#24375c'); monitor(r, x + 14, f - 52, 38, 27); r(x + 31, f - 25, 4, 3, '#8c86bd'); monitor(r, x + 56, f - 48, 30, 22); r(x + 69, f - 26, 4, 4, '#8c86bd'); r(x + 26, f - 24, 18, 2, '#d6d2ea'); r(x + 90, f - 28, 6, 6, '#e8604f'); r(x + 96, f - 27, 2, 3, '#e8604f');
  r(x + 10, y + 14, 88, 22, '#17243f'); r(x + 10, y + 14, 88, 1, '#5fdbe6aa'); for (let i = 0; i < 5; i++) { r(x + 14 + i * 17, y + 19, 13, 12, '#1f7a5a'); r(x + 17 + i * 17, y + 22, 6, 5, '#14121f'); for (let k = 0; k < 5; k++) { r(x + 15 + i * 17 + k * 2.4, y + 18, 1, 1, '#f4bd4f'); r(x + 15 + i * 17 + k * 2.4, y + 31, 1, 1, '#f4bd4f'); } }
  r(x + 110, f - 60, 46, 60, '#24375c'); r(x + 110, f - 60, 46, 1, '#5fdbe6aa'); r(x + 113, f - 56, 40, 22, '#14121f'); r(x + 113, f - 30, 40, 12, '#1a2947'); for (let i = 0; i < 4; i++) { r(x + 116 + i * 10, f - 27, 6, 6, '#2f4f80'); } r(x + 113, f - 14, 18, 10, '#1a2947'); r(x + 135, f - 14, 18, 10, '#1a2947');
}
function fabrication(r: R) {
  const { x, y } = at('fabrication'); const f = y + RH;
  // printer
  r(x + 72, f - 58, 44, 58, '#5a4a5f'); r(x + 72, f - 58, 44, 2, '#8d7a92'); r(x + 76, f - 52, 36, 32, '#1b1527'); r(x + 76, f - 22, 36, 2, '#c8cede'); r(x + 76, f - 14, 14, 8, '#14121f'); r(x + 104, f - 12, 5, 5, '#f08a4b');
  // mill
  r(x + 8, f - 16, 52, 16, '#6b5a4d'); r(x + 8, f - 16, 52, 2, '#a38a74'); r(x + 14, f - 60, 8, 44, '#4b447b'); r(x + 14, f - 60, 36, 8, '#5d5695'); r(x + 14, f - 60, 36, 1, '#8c86bd'); r(x + 18, f - 19, 36, 3, '#c8cede');
  table(r, x + 122, f, 36, 20, '#c98f5a', '#4b3a55'); r(x + 126, f - 30, 16, 10, '#f08a4b'); r(x + 126, f - 30, 16, 2, '#ffb27d'); r(x + 129, f - 26, 5, 3, '#33253f'); r(x + 146, f - 23, 9, 3, '#c8cede');
  for (let i = 0; i < 4; i++) { const c = ['#f08a4b', '#5fdbe6', '#d878b0', '#e8e4ff'][i]!; const sx = x + 124 + i * 9; r(sx, y + 18, 7, 9, darken(c, 30)); r(sx + 1, y + 20, 5, 5, c); r(sx + 3, y + 22, 1, 1, '#1b1527'); } r(x + 122, y + 28, 38, 2, '#8d7a92');
  r(x + 64, y + 60, 5, 5, '#f4bd4f'); r(x + 66, y + 61, 1, 2, '#1b1527');
}
function robotics(r: R) {
  const { x, y } = at('robotics'); const f = y + RH;
  r(x + 8, f - 12, 92, 12, '#3a4d6e'); r(x + 8, f - 12, 92, 2, '#6fa0b8'); for (let i = 0; i < 9; i++) r(x + 12 + i * 10, f - 8, 5, 4, i % 2 ? '#f4bd4f' : '#1d2438');
  r(x + 104, y + 14, 54, 34, '#17243f'); r(x + 104, y + 14, 54, 1, '#5fcf97aa'); r(x + 109, y + 20, 14, 14, '#2a3b59'); r(x + 112, y + 23, 8, 8, '#c8cede'); r(x + 115, y + 26, 2, 2, '#1d2438'); r(x + 128, y + 22, 24, 3, '#c8cede'); r(x + 128, y + 28, 18, 3, '#8fa3c8'); r(x + 128, y + 34, 21, 3, '#8fa3c8'); r(x + 109, y + 39, 30, 3, '#5fcf97');
  r(x + 122, f - 26, 34, 26, '#4a3b52'); r(x + 122, f - 26, 34, 2, '#8a6070'); r(x + 126, f - 20, 26, 7, '#2a1f33'); r(x + 126, f - 10, 26, 7, '#2a1f33'); r(x + 136, f - 17, 6, 1, '#c8cede'); r(x + 136, f - 7, 6, 1, '#c8cede');
}

export interface SceneInfo { projects: { name: string; stage: string }[]; busy: Set<RoomId>; hover: RoomId | null; replay: boolean }
const CODE = [5, 9, 3, 11, 7, 0, 8, 12, 4, 6, 10, 0, 7, 5]; const STAGE_COL: Record<string, string> = { idea: '#a99bf5', requirements: '#5b8fd6', architecture: '#5fdbe6', design: '#6fcf97', validation: '#f4bd4f', assembly: '#f08a4b', testing: '#d878b0', revision: '#e8e4ff' };

export function paint(g: Ctx, back: HTMLCanvasElement, d: Director, s: SceneInfo, still: boolean) {
  const r = rect(g); const t = still ? 0 : d.now; const tick = Math.floor(t / 120); const on = (id: RoomId) => s.busy.has(id);
  g.drawImage(back, 0, 0);
  // Sky
  for (let i = 0; i < 10; i++) if ((tick + i * 7) % 40 < 3) r(hash(i * 3) * W, hash(i * 5 + 1) * 50, 1, 1, '#ffffff');
  if (!still) { const px = ((t / 38) % (W + 200)) - 100; r(px, 22, 9, 3, '#5d5695'); r(px + 2, 20, 4, 2, '#8c86bd'); if (tick % 8 < 4) r(px - 1, 23, 1, 1, '#ff8f8f'); r(px + 9, 23, 1, 1, '#fff2c0'); }
  if (tick % 12 < 6) r(98, 36, 2, 2, '#ff7a7a');
  const flick = !still && tick % 97 === 5 ? 3 : -1; sign(r, 306, 41, 3, () => '#3a2150'); sign(r, 305, 40, 3, (i) => (i === flick ? '#5a3d73' : i < 5 ? '#8ff0f6' : '#f0a0cf'));
  // Conduit pulse: moves only while recorded work is running somewhere.
  if (s.busy.size && !still) for (let i = 0; i < 6; i++) r((t / 9 + i * 130) % W, 315, 10, 1, '#5fdbe6'); else for (let i = 0; i < 6; i++) r(60 + i * 128, 315, 4, 1, '#4b6f95');
  // Lift
  const ly = FLOOR_Y[0] + d.liftY * (FLOOR_Y[1] - FLOOR_Y[0]); const lx = LIFT_X - 13; r(LIFT_X, 80, 1, Math.max(0, ly - 124), '#8c86bd'); r(lx, ly - 44, 26, 46, '#2f2955'); r(lx, ly - 44, 26, 2, '#8c86bd'); r(lx, ly, 26, 2, '#8c86bd'); r(lx + 2, ly - 41, 22, 40, '#423a72'); r(lx + 6, ly - 41, 14, 1, '#fff0c4'); r(lx + 21, ly - 24, 2, 5, '#5fdbe6');
  drawArchive(r, on('archive'), tick); drawCore(r, on('intelligence'), t, tick); drawSim(r, on('simulation'), t, tick); drawVault(r, on('vault'), tick, s.projects); drawElectronics(r, on('electronics'), t, tick); drawEmbedded(r, on('embedded'), tick); drawFab(r, on('fabrication'), t, tick); drawRobotics(r, on('robotics'), t, tick);
  for (const id of ROOM_IDS) { const q = LAYOUT[id]; if (on(id)) { r(q.x, q.y + 5, ROOM_W, 1, THEME[id].trim); for (const l of [36, 118]) for (let k = 0; k < 4; k++) r(q.x + l - k * 3, q.y + 9 + k * 7, 14 + k * 6, 7, `${THEME[id].lamp}${['18', '12', '0c', '07'][k]}`); } if (s.hover === id) { r(q.x, q.y, ROOM_W, 1, '#ffffff'); r(q.x, q.y + RH + 5, ROOM_W, 1, '#ffffff'); r(q.x, q.y, 1, RH + 6, '#ffffff'); r(q.x + ROOM_W - 1, q.y, 1, RH + 6, '#ffffff'); } }
  for (const a of [...d.actors].sort((p, q) => Number(!!p.job) - Number(!!q.job))) drawActor(g, r, a, t, still, d.now);
  if (s.replay) { r(0, 0, W, 2, '#f4bd4f'); r(0, H - 2, W, 2, '#f4bd4f'); }
}
function drawActor(g: Ctx, r: R, a: Actor, t: number, still: boolean, now: number) {
  const y = FLOOR_Y[0] + a.y * (FLOOR_Y[1] - FLOOR_Y[0]); const speed = a.mood === 'walk' ? (a.job ? 90 : 140) : a.mood === 'success' ? 130 : a.mood === 'work' ? 170 : 420; const off = a.id.charCodeAt(0) * 37; const frame = still ? 0 : Math.floor((t + off) / speed) % 4;
  const im = sprite(a.id, { mood: a.mood === 'ride' ? 'idle' : a.mood, frame, face: a.face, blink: !still && a.mood === 'idle' && (t + off * 9) % 3700 < 130 });
  r(a.x - 7, y - 1, 14, 2, '#00000055'); g.drawImage(im, Math.round(a.x - SPRITE_W / 2), Math.round(y - SPRITE_H + 2));
  const top = Math.round(y - 34); const X = Math.round(a.x);
  if (a.mood === 'success' && !still) for (let i = 0; i < 6; i++) { const p = ((now - a.since) / 900 + i / 6) % 1; const an = i * 1.05; r(X + Math.cos(an) * (6 + p * 12), top + 8 - p * 14 + Math.sin(an) * 4, 1 + (i % 2), 1 + (i % 2), ['#ffe08a', '#8dffc6', '#ffffff'][i % 3]!); }
  if (a.job?.phase === 'queued' && !a.goal) { r(X - 5, top - 9, 11, 11, '#efeaf8'); r(X - 1, top + 2, 3, 2, '#efeaf8'); r(X - 2, top - 7, 5, 1, '#5a4a8a'); r(X - 1, top - 6, 3, 2, '#f4bd4f'); r(X, top - 4, 1, 1, '#5a4a8a'); r(X - 1, top - 3, 3, 2, '#f4bd4f'); r(X - 2, top - 1, 5, 1, '#5a4a8a'); }
  if (a.mood === 'fail') { r(X - 4, top - 10, 9, 11, '#ff7a7a'); r(X - 1, top + 1, 3, 2, '#ff7a7a'); r(X, top - 8, 2, 5, '#2a1020'); r(X, top - 2, 2, 2, '#2a1020'); }
  if (a.mood === 'cancelled') { r(X - 5, top - 8, 11, 8, '#b9b2d3'); r(X - 3, top - 5, 7, 2, '#3c3763'); }
}
function drawArchive(r: R, on: boolean, tick: number) { const { x, y } = at('archive'); if (on) { const b = tick % 24; r(x + 91, y + 22, 12, 7, b % 6 < 3 ? '#8fc0ff' : '#5b8fd6'); const s = tick % 5; r(x + 8, y + 22 + s * 16, 54, 1, '#6fcf97aa'); r(x + 74, y + 100 - 27 - (tick % 4), 12, 1, '#ffffff'); } else if (tick % 30 < 15) r(x + 104, y + 20, 1, 1, '#6fcf97'); }
function drawCore(r: R, on: boolean, t: number, tick: number) {
  const { x, y } = at('intelligence'); const f = y + RH; const cy = y + 48 + Math.sin(t / 700) * 2;
  const col = on ? ['#ff9fd6', '#d878b0', '#8a4a9a'] : ['#c79be8', '#8f6cc4', '#54408a'];
  for (let i = 0; i < 10; i++) { r(x + 82 - i, cy - 20 + i, i * 2, 1, col[0]!); r(x + 82 - i, cy + 8 - i * 1, i * 2, 1, col[2]!); } for (let i = 0; i < 9; i++) { r(x + 73, cy - 10 + i, 18, 1, col[1]!); } for (let i = 0; i < 6; i++) r(x + 78 - i, cy - 14 + i, 3, 1, '#ffffff77'); r(x + 74, cy - 8, 3, 5, '#ffffff33');
  const sp = on ? 260 : 1600; for (let i = 0; i < 3; i++) { const a = t / sp + (i * Math.PI * 2) / 3; r(x + 82 + Math.cos(a) * 18, cy - 4 + Math.sin(a) * 5, 2, 2, on ? '#ffe08a' : '#8c86bd'); }
  [6, 24, 130, 146].forEach((sx, k) => { for (let i = 0; i < 8; i++) { const v = hash(i + k * 9 + Math.floor(tick / (on ? 1 : 9))); r(x + sx + 3, f - 56 + i * 7, 2, 1, v > 0.5 ? '#6fcf97' : '#2f5a48'); r(x + sx + 7, f - 56 + i * 7, 4, 1, on && v > 0.4 ? '#5fdbe6' : '#33406a'); } });
  for (let i = 0; i < 4; i++) r(x + 109, f - 30 + i * 2.6, on ? 4 + hash(i + tick) * 10 : 5 + hash(i) * 7, 1, i % 2 ? '#d878b0' : '#8c86bd');
}
function drawSim(r: R, on: boolean, t: number, tick: number) {
  const { x, y } = at('simulation'); const f = y + RH; for (let i = 1; i < 8; i++) r(x + 11 + i * 11, y + 15, 1, 42, '#1d2a4d'); for (let i = 1; i < 4; i++) r(x + 11, y + 15 + i * 10, 90, 1, '#1d2a4d');
  if (on) { for (let i = 0; i < 88; i++) { const a = Math.sin((i + t / 26) / 7) * 13; r(x + 12 + i, y + 36 - a, 1, 2, '#7ff0ff'); const b = Math.sin((i + t / 26) / 7 - 0.9) * 7; r(x + 12 + i, y + 36 - b, 1, 1, '#f0a0cf'); } }
  else { r(x + 12, y + 36, 88, 1, '#3f7f9a'); if (tick % 8 < 4) r(x + 98, y + 35, 2, 3, '#7ff0ff'); }
  for (let i = 0; i < 4; i++) { r(x + 28 + i * 24, f - 14, 2, 2, on && (tick + i) % 4 < 2 ? '#ffe08a' : '#6fcf97'); r(x + 13 + i * 24, f - 6, on ? 6 + hash(tick + i) * 11 : 5, 1, '#7fa8ff'); }
  const cy = f - 30 + (on ? Math.sin(t / 200) * 3 : 0); r(x + 134, cy, 10, 8, '#c8cede'); r(x + 136, cy + 2, 6, 4, '#2a2447'); if (on) { for (let i = 0; i < 3; i++) { const p = (t / 700 + i / 3) % 1; r(x + 124, f - 8 - p * 58, 30, 1, `#7ff0ff${hex2((1 - p) * 150)}`); } r(x + 138, cy + 3, 2, 2, '#7ff0ff'); }
}
function drawVault(r: R, on: boolean, tick: number, ps: SceneInfo['projects']) {
  const { x, y } = at('vault');
  for (let i = 0; i < 8; i++) { const cx = x + 10 + (i % 4) * 37; const cy = y + 18 + Math.floor(i / 4) * 41; const p = ps[i]; if (!p) { r(cx + 14, cy + 16, 5, 1, '#37315e'); r(cx + 16, cy + 14, 1, 5, '#37315e'); continue; }
    const c = STAGE_COL[p.stage] ?? '#8c86bd'; for (let k = 0; k < 4; k++) r(cx + 3 + k * 2, cy + 1 + k * 8, 27 - k * 4, 8, `${c}${['2a', '20', '16', '0e'][k]}`); r(cx + 2, cy + 34, 29, 1, c);
    if (/cyberdeck/i.test(p.name)) { r(cx + 6, cy + 8, 21, 13, '#1a1630'); r(cx + 7, cy + 9, 19, 11, '#174a52'); r(cx + 9, cy + 11, 9, 1, '#7ff0ff'); r(cx + 9, cy + 13, 13, 1, '#5fdbe6'); r(cx + 9, cy + 15, 6, 1, '#f0a0cf'); if (tick % 8 < 4) r(cx + 16, cy + 15, 2, 1, '#7ff0ff'); r(cx + 4, cy + 22, 25, 7, '#5d5695'); r(cx + 4, cy + 22, 25, 1, '#a9a2dd'); for (let k = 0; k < 8; k++) { r(cx + 6 + k * 2.6, cy + 24, 2, 1, '#e8e4ff'); r(cx + 6 + k * 2.6, cy + 26, 2, 1, '#c5bfe6'); } r(cx + 26, cy + 24, 2, 2, '#f4bd4f'); }
    else { const h = hash(p.name.length * 7 + p.name.charCodeAt(0)); r(cx + 8, cy + 14, 17, 15, '#5d5695'); r(cx + 8, cy + 14, 17, 1, '#a9a2dd'); r(cx + 10, cy + 17, 8 + h * 5, 5, '#174a52'); r(cx + 11, cy + 18, 4, 1, '#7ff0ff'); r(cx + 10, cy + 25, 2, 2, '#e8604f'); r(cx + 14, cy + 25, 2, 2, '#f4bd4f'); r(cx + 20, cy + 24, 3, 3, '#e8e4ff'); if (h > 0.5) r(cx + 21, cy + 8, 1, 6, '#c8cede'); }
    if (on && tick % 6 < 3) r(cx, cy, 33, 1, c); }
}
function drawElectronics(r: R, on: boolean, t: number, tick: number) {
  const { x, y } = at('electronics'); const f = y + RH; if (on) for (let i = 0; i < 20; i++) r(x + 12 + i, f - 32 + ((Math.floor((i + t / 60) / 5) % 2) * 6 - 3), 1, 2, '#6fffb0'); else r(x + 12, f - 32, 20, 1, '#2f8f63');
  r(x + 54, f - 30, 2, 3, '#ff8f6b'); r(x + 57, f - 30, 2, 3, '#ff8f6b'); r(x + 60, f - 30, 1, 3, '#ff8f6b'); r(x + 65, f - 30, 2, 3, on ? '#6fffb0' : '#2f6f56'); r(x + 68, f - 30, 2, 3, on ? '#6fffb0' : '#2f6f56');
  r(x + 88, f - 28, 2, 2, on && tick % 4 < 2 ? '#ff8f6b' : '#6b2f3a'); if (on) for (let i = 0; i < 3; i++) { const p = (t / 1200 + i / 3) % 1; r(x + 150 + Math.sin(p * 7 + i) * 2, f - 32 - p * 22, 1 + (i % 2), 1, `#e8e4ff${hex2((1 - p) * 170)}`); }
}
function drawEmbedded(r: R, on: boolean, tick: number) {
  const { x, y } = at('embedded'); const f = y + RH; const sc = on ? tick : 0;
  for (let i = 0; i < 9; i++) { const k = CODE[(i + sc) % CODE.length]!; const ind = [0, 2, 4, 4, 2, 0, 2, 4, 2][(i + sc) % 9]!; if (k) r(x + 16 + ind, f - 50 + i * 2.7, k * 2, 1, ['#5fdbe6', '#f0a0cf', '#6fcf97', '#ffe08a'][(i + sc) % 4]!); }
  if (on) { const p = (tick % 26) / 26; r(x + 59, f - 38, 24, 3, '#1a2947'); r(x + 59, f - 38, Math.round(24 * p), 3, '#5fdbe6'); r(x + 59, f - 44, 10, 1, '#c4f6ff'); } else { r(x + 59, f - 44, 14, 1, '#3f7f9a'); r(x + 59, f - 41, 9, 1, '#3f7f9a'); if (tick % 8 < 4) r(x + 59, f - 37, 2, 2, '#5fdbe6'); }
  for (let i = 0; i < 5; i++) r(x + 25 + i * 17, y + 28, 1, 1, on && (tick + i) % 5 < 2 ? '#ffe08a' : '#6fcf97'); for (let i = 0; i < 4; i++) r(x + 118 + i * 10, f - 25, 2, 2, on && hash(tick + i) > 0.5 ? '#ffe08a' : '#4f7fae');
  for (let i = 0; i < 18; i++) { const v = on ? hash(i + tick) * 14 : 2 + hash(i) * 3; r(x + 114 + i * 2.1, f - 36 - v, 1, v, '#5fdbe6'); }
}
function drawFab(r: R, on: boolean, t: number, tick: number) {
  const { x, y } = at('fabrication'); const f = y + RH; const layers = on ? 1 + (Math.floor(t / 420) % 10) : 0; r(x + 78, f - 50, 32, 1, '#8d7a92'); const hx = on ? x + 84 + (Math.sin(t / 170) + 1) * 9 : x + 80; const hy = on ? f - 27 - layers * 2 : f - 49; r(hx, f - 50, 1, Math.max(1, hy - (f - 50)), '#8d7a92'); r(hx - 2, hy, 5, 3, '#c8cede'); r(hx, hy + 3, 1, 1, on ? '#ffb27d' : '#8d7a92'); for (let i = 0; i < layers; i++) r(x + 85, f - 24 - i * 2, 18, 1, i % 2 ? '#f08a4b' : '#ffb27d');
  r(x + 77, f - 12, on ? 2 + (layers * 10) / 10 : 3, 1, '#ffb27d'); r(x + 77, f - 9, 8, 1, '#8d7a92'); r(x + 111, f - 11, 1, 2, on ? '#6fcf97' : '#5a4a5f');
  const mx = on ? x + 30 + Math.sin(t / 400) * 10 : x + 40; r(mx, f - 52, 6, 16, '#8c86bd'); r(mx + 2, f - 36, 2, 10, '#e8e4ff'); r(x + 26, f - 24, 20, 5, '#2f8f63'); if (on) for (let i = 0; i < 4; i++) if (hash(tick * 3 + i) > 0.4) r(mx + 2 + (hash(tick + i) - 0.5) * 16, f - 26 - hash(tick + i * 5) * 8, 1, 1, '#ffe08a');
}
function drawRobotics(r: R, on: boolean, t: number, tick: number) {
  const { x, y } = at('robotics'); const f = y + RH; const a = -0.9 + (on ? Math.sin(t / 420) * 0.35 : Math.sin(t / 2600) * 0.05); const bx = x + 30; const by = f - 14; const seg = (x0: number, y0: number, ang: number, n: number, w: number, c: string) => { for (let i = 0; i < n; i++) r(x0 + Math.cos(ang) * i - w / 2, y0 + Math.sin(ang) * i - w / 2, w, w, c); return [x0 + Math.cos(ang) * n, y0 + Math.sin(ang) * n] as const; };
  r(bx - 9, by - 2, 18, 5, '#c8cede'); const [ex, ey] = seg(bx, by - 4, a - 0.6, 26, 6, '#f08a4b'); const [hx, hy] = seg(ex, ey, a + 1.0 + (on ? Math.sin(t / 300) * 0.3 : 0), 22, 4, '#ffb27d'); r(bx - 4, by - 8, 8, 8, '#8c86bd'); r(ex - 3, ey - 3, 7, 7, '#8c86bd'); r(hx - 3, hy, 2, 6, '#e8e4ff'); r(hx + 2, hy, 2, 6, '#e8e4ff'); r(hx - 3, hy - 1, 7, 2, '#c8cede');
  // A small rover that dozes on its pad
  const rx = x + 74; r(rx, f - 22, 18, 7, '#5fcf97'); r(rx, f - 22, 18, 1, '#b5ffd8'); r(rx + 2, f - 15, 4, 3, '#1d2438'); r(rx + 12, f - 15, 4, 3, '#1d2438'); r(rx + 12, f - 28, 6, 6, '#e8e4ff'); r(rx + 14, f - 26, 3, 2, tick % 30 < 2 ? '#e8e4ff' : '#1d2438'); if (tick % 20 < 10) r(rx + 3, f - 24, 2, 2, '#ffe08a');
  if (on) r(x + 109, y + 39, 6 + (tick % 24), 3, '#b5ffd8');
}
