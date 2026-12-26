// Original pixel engineers, drawn as text. Heads and torsos are maps; arms, legs and moods are composed on top.
import type { EngineerId } from '../../core/events.ts';
import type { Act, Mood } from './director.ts';

export const SPRITE_W = 30; export const SPRITE_H = 36;
interface Look { head: string[]; torso: string[]; colors: Record<string, string>; sleeve: string; sleeveDark: string; hand: string; legs: string; shoes: string; eyes: [number, number, number]; mouth: [number, number]; float?: boolean; wide?: boolean }
const SKIN = { s: '#f6cda6', S: '#dfa983', k: '#f29a8e' };

export const LOOKS: Record<EngineerId, Look> = {
  // Teal hood with two chip legs for antennae, big round glasses.
  chip: {
    colors: { ...SKIN, s: '#f3c7a0', c: '#35b6c4', C: '#23808f', d: '#1c5f70', a: '#c9fbff', h: '#3d2b3f', g: '#c8cede', w: '#eaffff' },
    head: ['...g........g...', '...g........g...', '..cccccccccccc..', '.cccccccccccccc.', '.ccchhhhhhhhccc.', '.cchhhhhhhhhhcc.', '.cchssssssssscc.', '.ccswwwsswwwscc.', '.ccswwwsswwwscc.', '.Ccswwwsswwwscc.', '.CCksssssssskCC.', '..CCssssssssCC..', '...CCCCCCCCCC...'],
    torso: ['..cccccccc..', '.cccdaadccc.', '.cccaccaccc.', '.cccaccaccc.', '.cccdaadccc.', '.CCCCCCCCCC.'],
    sleeve: '#35b6c4', sleeveDark: '#23808f', hand: '#f3c7a0', legs: '#2c2f52', shoes: '#c9fbff', eyes: [5, 10, 8], mouth: [7, 11],
  },
  // Hair that has met static electricity, amber jacket, black safety gloves.
  volt: {
    colors: { ...SKIN, s: '#c98d62', S: '#a86f49', k: '#e07a5f', h: '#ffd95c', H: '#e2a62e', c: '#e39a2d', C: '#b26f1b', d: '#3a2c45', a: '#fff3b8', g: '#8fa3c8' },
    head: ['....h....h......', '.h..hh..hh..h...', '.hh.hhhhhhh.hh..', '..hhhhhhhhhhhh..', 'hhhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '..hHhshhshhsHh..', '..hsssssssssshh.', '..Hssssssssssh..', '..Hssssssssss...', '...kssssssssk...', '...ssssssssss...', '....SssssssS....'],
    torso: ['..cccaaccc..', '.cccaaccccc.', '.ccaaaaaccc.', '.ccccaacccc.', '.cccaaccccc.', '.CCCaCCCCCC.'],
    sleeve: '#e39a2d', sleeveDark: '#b26f1b', hand: '#2a2338', legs: '#3b3a63', shoes: '#ffd95c', eyes: [5, 10, 8], mouth: [7, 10],
  },
  // Bun and long tail in magenta, white lab coat, soldering-green pin.
  flux: {
    colors: { ...SKIN, h: '#c2569a', H: '#8f3a78', c: '#efeaf8', C: '#b9b2d3', d: '#7a4a86', a: '#6ff0b0', l: '#f0a8d2' },
    head: ['.....hhhh.......', '....hhllhh......', '....hhhhhh......', '..hhhhhhhhhh....', '.hhhllhhhhhhh...', '.hhhhhhhhhhhh...', 'hhhhsshhsshhhh..', 'hhhsssssssshhh..', 'hHhsssssssssHh..', 'hHhsssssssssHh..', 'hHhksssssssskHh.', 'hH.ssssssssssHh.', 'hH..SssssssS.Hh.'],
    torso: ['..ccCddCcc..', '.cccCddCccc.', '.cccCddCcac.', '.cccCddCccc.', '.ccccddcccc.', '.CCCCddCCCC.'],
    sleeve: '#efeaf8', sleeveDark: '#b9b2d3', hand: '#f6cda6', legs: '#5a3d73', shoes: '#c2569a', eyes: [5, 9, 8], mouth: [6, 11],
  },
  // Broad, bearded, hard hat with a lamp, tool belt.
  bolt: {
    colors: { ...SKIN, s: '#eab48c', o: '#f28b3c', O: '#c4611f', y: '#fff2a8', b: '#7b4a32', B: '#5b3324', c: '#4d7fa8', C: '#355a80', d: '#2d3558', a: '#f2c14e', g: '#aeb7cc' },
    head: ['.....oooooo.....', '...oooyyyooo....', '..ooooyyyoooo...', '..oooooooooooo..', '.OOOOOOOOOOOOOO.', '..sssssssssss...', '..ssssssssssss..', '..ssssssssssss..', '..ssssssssssss..', '..bbkssssskbbb..', '..bbbbbbbbbbbb..', '...bbbbbbbbbb...', '....BBBBBBBB....'],
    torso: ['.coocccccooc.', 'ccoocccccoocc', 'ccooooooooocc', 'ccocccccccocc', 'aaaaadgdaaaaa', 'CCCCCCCCCCCCC'],
    sleeve: '#4d7fa8', sleeveDark: '#355a80', hand: '#eab48c', legs: '#2d3558', shoes: '#7b4a32', eyes: [5, 10, 7], mouth: [7, 10], wide: true,
  },
  // Wide-brimmed explorer hat, backpack, scarf.
  scout: {
    colors: { ...SKIN, s: '#8d5a3c', S: '#6f4229', k: '#b5654d', t: '#8fbf7a', T: '#5f9160', b: '#4a3020', c: '#4e9a6b', C: '#346f4d', d: '#e86a5c', D: '#b5463f', a: '#ffe3a1', p: '#9b6a42', P: '#6e4629' },
    head: ['.....tttttt.....', '....tttttttt....', '....tttttttt....', '....dddddddd....', '.tttttttttttttt.', 'TTTTTTTTTTTTTTTT', '...bbbbbbbbbb...', '...bssssssssb...', '...ssssssssss...', '...ssssssssss...', '...kssssssssk...', '....ssssssss....', '...dddddddddd...'],
    torso: ['PpdDccccccc.', 'pppccccaccc.', 'pppcaaccccc.', 'pppcaaccccc.', 'PppccccccCc.', '.PPCCCCCCCC.'],
    sleeve: '#4e9a6b', sleeveDark: '#346f4d', hand: '#8d5a3c', legs: '#6b5a48', shoes: '#4a3020', eyes: [5, 10, 8], mouth: [7, 11],
  },
  // Small hovering robot with one screen for a face.
  probe: {
    colors: { v: '#b7a9f7', V: '#7f6fd0', D: '#4b3f8f', w: '#ece8ff', n: '#1a1636', a: '#ff9fcf', g: '#c8cede' },
    head: ['.......a........', '.......g........', '....vvvvvvvv....', '..vvvwwvvvvvvv..', '.vvwwvvvvvvvvvv.', '.vnnnnnnnnnnnnv.', '.vnnnnnnnnnnnnV.', 'gvnnnnnnnnnnnnVg', 'gvnnnnnnnnnnnnVg', '.vnnnnnnnnnnnnV.', '.vvnnnnnnnnnnVV.', '..vvvvvvvvvVVV..', '....VVVVVVVV....'],
    torso: ['...vvvvvv...', '..vvwvvaVv..', '..vvvvvvVV..', '...VVVVVV...', '....DDDD....', '............'],
    sleeve: '#7f6fd0', sleeveDark: '#4b3f8f', hand: '#c8cede', legs: '', shoes: '', eyes: [5, 10, 7], mouth: [7, 9], float: true,
  },
};
const INK = '#14101f';

type Ctx = CanvasRenderingContext2D;
export interface Pose { mood: Mood; frame: number; face: 1 | -1; blink?: boolean; act?: Act; carry?: 'tool' | 'paper' | undefined }
const cache = new Map<string, HTMLCanvasElement>();

/** Returns a finished sprite with outline. Sprites are cached, so each pose is composed only once. */
export function sprite(id: EngineerId, p: Pose): HTMLCanvasElement {
  const f = p.frame % 4; const k = `${id}|${p.mood}|${f}|${p.face}|${p.blink ? 1 : 0}|${p.act ?? ''}|${p.carry ?? ''}`; const hit = cache.get(k); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = SPRITE_W; c.height = SPRITE_H; const g = c.getContext('2d')!;
  compose(g, id, p, f); outline(g); 
  let out = c;
  if (p.face < 0) { out = document.createElement('canvas'); out.width = SPRITE_W; out.height = SPRITE_H; const h = out.getContext('2d')!; h.translate(SPRITE_W, 0); h.scale(-1, 1); h.drawImage(c, 0, 0); }
  cache.set(k, out); return out;
}
const map = (g: Ctx, rows: string[], x: number, y: number, col: Record<string, string>) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const v = col[r[i]!]; if (v) { g.fillStyle = v; g.fillRect(x + i, y + j, 1, 1); } } });

function compose(g: Ctx, id: EngineerId, p: Pose, f: number) {
  const L = LOOKS[id]; const R = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const walking = p.mood === 'walk'; const joy = p.mood === 'success'; const sad = p.mood === 'fail' || p.mood === 'cancelled'; const work = p.mood === 'work'; const act = p.mood === 'idle' ? p.act ?? 'none' : 'none'; const sit = act === 'sit'; const paper = p.carry === 'paper'; const hold = work || (walking && !!p.carry) || (paper && !joy && !sad);
  const hop = joy ? [0, 3, 4, 2][f]! : 0; const bob = walking ? [0, 1, 0, 1][f]! : p.mood === 'wait' ? (f >= 2 ? 1 : 0) : sad ? 2 : work ? f % 2 : 0; const hover = L.float ? [2, 3, 2, 1][f]! : 0;
  const ground = SPRITE_H - 2 - hop - hover; const legH = L.float ? 3 : sit ? 2 : 4; const tw = L.torso[0]!.length; const cx = 15; const tx = cx - Math.floor(tw / 2); const ty = ground - legH - 6 + (walking ? 0 : 0); const hx = cx - 8; const hy = ty - 13 + 1 + (sad ? 1 : 0) + (bob ? 1 : 0) - (walking ? 1 : 0);
  // legs
  if (!L.float) {
    const a = walking ? [[-1, 0], [0, 1], [2, 0], [0, 1]][f]! : [0, 0]; const b = walking ? [[2, 0], [0, 0], [-1, 0], [0, 0]][f]! : [0, 0]; const lw = L.wide ? 4 : 3; const gap = L.wide ? 5 : 4;
    const leg = (x: number, [dx, up]: number[]) => { R(x + dx!, ty + 6, lw, legH - 1 - up!, L.legs); R(x + dx!, ty + 6 + legH - 1 - up!, lw + 1, 1, L.shoes); };
    if (sit) { for (const x of [cx - gap, cx + 1]) { R(x, ty + 5, lw + 1, 2, L.legs); R(x + 1, ty + 7, lw, 1, L.shoes); } } else { leg(cx - gap, a!); leg(cx + 1, b!); }
  } else { R(cx - 2, ty + 5, 4, 1, '#ff9fcf'); if (f % 2) R(cx - 1, ty + 6, 2, 1, '#ffd3ea'); else R(cx - 2, ty + 6, 4, 1, '#ff9fcf66'); }
  // far arm
  const armY = ty + 1; const L1 = tx - 1; const R1 = tx + tw - 2;
  const down = (x: number, sw = 0, dark = false) => { R(x + sw, armY, 2, 3, dark ? L.sleeveDark : L.sleeve); R(x + sw, armY + 3, 2, 2, L.hand); };
  const up = (x: number, h: number, dark = false) => { R(x, armY - h, 2, h + 1, dark ? L.sleeveDark : L.sleeve); R(x, armY - h - 2, 2, 2, L.hand); };
  const fwd = (x: number, y: number) => { R(x, armY + y, 4, 2, L.sleeve); R(x + 4, armY + y, 2, 2, L.hand); };
  if (joy || act === 'stretch') up(L1 - 1, 3, true); else down(L1, walking ? [1, 0, -1, 0][f]! : 0, true);
  map(g, L.torso, tx, ty, L.colors);
  map(g, L.head, hx, hy, L.colors);
  if (joy || act === 'stretch') up(R1 + 2, 3 + (joy ? f % 2 : 0)); else if (act === 'wave') up(R1 + 2 + (f % 2), 3); else if (hold) fwd(R1 - 1, f % 2 ? 0 : 1); else down(R1 + 1, walking ? [-1, 0, 1, 0][f]! : 0);
  if (hold && paper) { const x = R1 + 4; const y = armY - 3 - (work && f % 2 ? 1 : 0); R(x, y, 5, 6, '#e9edf7'); R(x + 1, y + 1, 3, 1, '#7f8ba3'); R(x + 1, y + 3, 2, 1, '#7f8ba3'); R(x + 1, y + 4, 3, 1, '#b4bcce'); } else if (hold) tool(R, id, R1 + 5, armY - (work && f % 2 ? 1 : 0), work ? f : 0);
  // face
  const [e1, e2, ey] = L.eyes; const ex = (x: number) => hx + x; const EY = hy + ey; const eye = L.float ? (joy ? '#8dffc6' : sad ? '#ff8f8f' : work ? '#ffe08a' : '#7ff0ff') : INK; const shift = act === 'look' ? [-1, -1, 1, 1][f]! : walking || work ? 1 : 0;
  if (p.blink) { R(ex(e1) + shift, EY + 1, 2, 1, eye); R(ex(e2) + shift, EY + 1, 2, 1, eye); }
  else if (joy) { for (const x of [e1, e2]) { R(ex(x) - 1, EY + 1, 1, 1, eye); R(ex(x), EY, 1, 1, eye); R(ex(x) + 1, EY + 1, 1, 1, eye); } }
  else if (sad) { for (const x of [e1, e2]) { R(ex(x), EY + 1, 2, 1, eye); } R(ex(e1) - 1, EY - 1, 2, 1, eye); R(ex(e2) + 1, EY - 1, 2, 1, eye); }
  else { for (const x of [e1, e2]) { R(ex(x) + shift, EY, 2, 2, eye); if (!L.float) R(ex(x) + shift, EY, 1, 1, '#ffffff'); } }
  const [mx, my] = L.mouth; const m = L.float ? eye : id === 'bolt' ? '#f7d9c4' : '#a34a4a';
  if (joy) { R(hx + mx, hy + my, 3, 1, m); R(hx + mx + 1, hy + my + 1, 1, 1, m); } else if (sad) { R(hx + mx, hy + my, 2, 1, m); } else R(hx + mx + shift, hy + my, 2, 1, m);
  if (p.mood === 'fail' && f < 2) { R(hx + 14, hy + 3, 1, 1, '#9fe8ff'); R(hx + 14, hy + 4, 2, 2, '#9fe8ff'); }
}
type RectFn = (x: number, y: number, w: number, h: number, c: string) => void;
function tool(R: RectFn, id: EngineerId, x: number, y: number, f: number) {
  switch (id) {
    case 'chip': R(x, y - 1, 3, 3, '#1d2438'); R(x + 1, y, 1, 1, f % 2 ? '#5fdbe6' : '#c9fbff'); break;
    case 'volt': R(x, y + 1, 4, 1, '#ff6b6b'); R(x + 4, y + 1, 1, 1, '#dfe6f5'); if (f === 1) R(x + 5, y, 1, 1, '#fff3b8'); break;
    case 'flux': R(x, y + 1, 3, 1, '#5b8fd6'); R(x + 3, y + 1, 2, 1, '#dfe6f5'); if (f % 2) { R(x + 5, y - 1, 1, 1, '#e8e4ff'); R(x + 4, y - 3, 1, 1, '#b9b2d3'); } break;
    case 'bolt': R(x, y - 3, 1, 5, '#8a5a3b'); R(x - 1, y - 5, 4, 2, '#c8cede'); break;
    case 'scout': R(x, y - 2, 3, 3, '#9fe8ff'); R(x - 1, y - 2, 1, 3, '#ffe3a1'); R(x + 3, y - 2, 1, 3, '#ffe3a1'); R(x, y - 3, 3, 1, '#ffe3a1'); R(x, y + 1, 3, 1, '#ffe3a1'); break;
    case 'probe': R(x, y, 3, 1, '#c8cede'); R(x + 3, y, 1, 1, f % 2 ? '#ffe08a' : '#ff9fcf'); break;
  }
}
function outline(g: Ctx) {
  const im = g.getImageData(0, 0, SPRITE_W, SPRITE_H); const a = im.data; const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < SPRITE_W && y < SPRITE_H && a[(y * SPRITE_W + x) * 4 + 3]! > 150; const put: number[] = [];
  for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) put.push((y * SPRITE_W + x) * 4);
  for (const i of put) { a[i] = 0x14; a[i + 1] = 0x10; a[i + 2] = 0x1f; a[i + 3] = 255; }
  g.putImageData(im, 0, 0);
}
