// A small, bounded circuit description for experiments. It is data, never simulator text: the netlist is written here, so a project cannot smuggle in a command.
import { z } from 'zod';
import { si, UnitError } from './units.ts';
import type { SimResult } from './sim.ts';

const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/);
/** Node names: "0" is ground. */
export const Node = z.string().regex(/^(0|[a-z][a-z0-9_]{0,15})$/, 'use a name like "in" or "out". Ground is 0');
const Pos = (max: number) => z.number().finite().positive().max(max);
/** Diode models with published or textbook parameters. They are typical parts, not a particular one. */
export const DIODES = {
  silicon: { name: 'Silicon diode, like 1N4148', is: 2.52e-9, n: 1.752, rs: 0.568, bv: 100 },
  schottky: { name: 'Schottky diode, like 1N5817', is: 3.19e-5, n: 1.05, rs: 0.051, bv: 20 },
  'red-led': { name: 'Red LED, about 1.9 V at 10 mA', is: 1e-18, n: 2.0, rs: 2, bv: 5 },
  'blue-led': { name: 'Blue or white LED, about 3.1 V at 10 mA', is: 1e-23, n: 2.4, rs: 6, bv: 5 },
} as const;
export type DiodeId = keyof typeof DIODES;
/** Bipolar values are the usual textbook ones for a small transistor of that kind. The MOSFETs are made up as a plain switch and stand for no real part. */
export const TRANSISTORS = {
  npn: { name: 'Small NPN transistor, like 2N3904', type: 'NPN', card: { IS: 6.734e-15, BF: 416.4, VAF: 74.03, ISE: 6.734e-15, NE: 1.259, IKF: 0.06678, BR: 0.7371, RB: 10, RC: 1, CJC: 3.638e-12, CJE: 4.493e-12, TF: 3.012e-10, TR: 2.395e-7 } },
  pnp: { name: 'Small PNP transistor, like 2N3906', type: 'PNP', card: { IS: 1.41e-15, BF: 180.7, VAF: 18.7, NE: 1.5, IKF: 0.08, BR: 4.977, RB: 10, RC: 2.5, CJC: 9.728e-12, CJE: 8.063e-12, TF: 4.12e-10, TR: 3.32e-8 } },
  nmos: { name: 'N-channel MOSFET as a plain switch, threshold 1.5 V', type: 'NMOS', card: { LEVEL: 1, VTO: 1.5, KP: 1, LAMBDA: 0.01, RD: 0.05, RS: 0.05 } },
  pmos: { name: 'P-channel MOSFET as a plain switch, threshold 1.5 V', type: 'PMOS', card: { LEVEL: 1, VTO: -1.5, KP: 1, LAMBDA: 0.01, RD: 0.05, RS: 0.05 } },
} as const;
export type TransistorId = keyof typeof TRANSISTORS; const bipolar = (m: TransistorId) => m === 'npn' || m === 'pnp';
const ends = { id: z.string().regex(/^[A-Z]{1,2}[0-9]{1,3}$/, 'use a name like R1'), a: Node, b: Node };
export const Element = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('resistor'), ...ends, ohms: Pos(1e9).min(0.001) }).strict(),
  z.object({ kind: z.literal('capacitor'), ...ends, farads: Pos(1).min(1e-13), startV: z.number().finite().min(-60).max(60).optional() }).strict(),
  z.object({ kind: z.literal('voltage'), ...ends, volts: z.number().finite().min(-60).max(60), /** Step from 0 V at the start of a run over time. */ step: z.boolean().optional(), /** Switches between 0 V and its value, like a PWM output. Only for a run over time. */ square: z.object({ hz: Pos(1e7).min(0.01), duty: z.number().min(0.01).max(0.99) }).strict().optional() }).strict(),
  z.object({ kind: z.literal('load'), ...ends, amps: Pos(10).min(1e-9) }).strict(),
  z.object({ kind: z.literal('diode'), ...ends, model: z.enum(Object.keys(DIODES) as [DiodeId, ...DiodeId[]]), /** One documented point that the curve has to pass through. */ point: z.object({ volts: Pos(60).min(0.1), amps: Pos(10).min(1e-6) }).strict().optional() }).strict(),
  // Added in 1.3. Parts with three ends have the third one in c.
  z.object({ kind: z.literal('inductor'), ...ends, henries: Pos(100).min(1e-10) }).strict(),
  z.object({ kind: z.literal('transistor'), ...ends, c: Node, model: z.enum(Object.keys(TRANSISTORS) as [TransistorId, ...TransistorId[]]) }).strict(),
  z.object({ kind: z.literal('regulator'), ...ends, c: Node, volts: Pos(60), dropout: z.number().finite().min(0).max(10), ownAmps: z.number().finite().min(0).max(1).optional() }).strict(),
]);
export type Element = z.infer<typeof Element>;
export const Analysis = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('dc') }).strict(),
  z.object({ kind: z.literal('time'), seconds: Pos(100).min(1e-7) }).strict(),
  z.object({ kind: z.literal('sweep'), element: z.string().max(5), from: z.number().finite(), to: z.number().finite(), points: z.number().int().min(2).max(40) }).strict(),
  z.object({ kind: z.literal('ac'), element: z.string().max(5), from: Pos(1e9).min(0.001), to: Pos(1e9).min(0.001), /** Points for each tenfold step of the frequency. */ points: z.number().int().min(5).max(50) }).strict(),
]);
export type Analysis = z.infer<typeof Analysis>;
/** What a person decided when a circuit was taken from the wiring. Nothing in here changes the design. */
const Pinned = z.string().regex(/^[A-Z]{1,4}[0-9]{1,3}\.[^\n]{1,40}$/);
export const Choices = z.object({
  /** Parts to simulate. Empty means every simple part that is wired. */ parts: z.array(z.string().regex(/^[A-Z]{1,4}[0-9]{1,3}$/)).max(30).default([]),
  /** Pins of chips that hold a voltage or switch. */ drive: z.record(Pinned, z.object({ volts: z.number().finite().min(0).max(60), square: z.object({ hz: Pos(1e7).min(0.01), duty: z.number().min(0.01).max(0.99) }).strict().optional() }).strict()).default({}),
  /** Switches that count as pressed. */ closed: z.array(z.string().max(7)).max(30).default([]),
  /** Chips that count as a steady load, with the current that is on record. */ loads: z.array(z.string().max(7)).max(30).default([]),
}).strict();
export type Choices = z.infer<typeof Choices>;
export const From = z.object({ version: z.number().int().min(0), choices: Choices }).strict();
export const Circuit = z.object({ id: Id, name: z.string().min(1).max(120), elements: z.array(Element).min(1).max(30), analysis: Analysis, note: z.string().max(1000).optional(), basis: z.enum(['user', 'ai', 'assumption']).default('user'), /** Set when it was read from the wiring of the project, with every choice that was made on the way. */ from: From.optional() }).strict();
export type Circuit = z.infer<typeof Circuit>;
/** The form that AI clients know since 1.2. It stays as it was, so that nothing they were told about changes under them. What came later is not offered here. */
const FirstElement = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('resistor'), ...ends, ohms: Pos(1e9).min(0.001) }).strict(),
  z.object({ kind: z.literal('capacitor'), ...ends, farads: Pos(1).min(1e-13), startV: z.number().finite().min(-60).max(60).optional() }).strict(),
  z.object({ kind: z.literal('voltage'), ...ends, volts: z.number().finite().min(-60).max(60), /** Step from 0 V at the start of a run over time. */ step: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('load'), ...ends, amps: Pos(10).min(1e-9) }).strict(),
  z.object({ kind: z.literal('diode'), ...ends, model: z.enum(Object.keys(DIODES) as [DiodeId, ...DiodeId[]]) }).strict(),
]);
const FirstAnalysis = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('dc') }).strict(),
  z.object({ kind: z.literal('time'), seconds: Pos(100).min(1e-7) }).strict(),
  z.object({ kind: z.literal('sweep'), element: z.string().max(5), from: z.number().finite(), to: z.number().finite(), points: z.number().int().min(2).max(40) }).strict(),
]);
export const FirstCircuit = z.object({ id: Id, name: z.string().min(1).max(120), elements: z.array(FirstElement).min(1).max(30), analysis: FirstAnalysis, note: z.string().max(1000).optional(), basis: z.enum(['user', 'ai', 'assumption']).default('user') }).strict();
export const ELEMENTS: Record<Element['kind'], { name: string; prefix: string; plus: string; minus: string; third?: string }> = { resistor: { name: 'Resistor', prefix: 'R', plus: 'one end', minus: 'other end' }, capacitor: { name: 'Capacitor', prefix: 'C', plus: 'plus', minus: 'minus' }, voltage: { name: 'DC voltage source', prefix: 'V', plus: 'plus', minus: 'minus' }, load: { name: 'Constant-current load', prefix: 'I', plus: 'current enters', minus: 'current leaves' }, diode: { name: 'Diode or LED', prefix: 'D', plus: 'anode', minus: 'cathode' }, inductor: { name: 'Inductor', prefix: 'L', plus: 'one end', minus: 'other end' }, transistor: { name: 'Transistor', prefix: 'Q', plus: 'collector or drain', minus: 'emitter or source', third: 'base or gate' }, regulator: { name: 'Ideal regulator', prefix: 'U', plus: 'input', minus: 'output', third: 'ground' } };
const endsOf = (e: Element) => ('c' in e ? [e.a, e.b, e.c] : [e.a, e.b]);
/** Kinds that no straight-line equation describes. Only the simulator can solve these. */
export const bent = (c: Pick<Circuit, 'elements'>) => c.elements.some((e) => e.kind === 'diode' || e.kind === 'transistor' || e.kind === 'regulator');
export const nodesOf = (c: Pick<Circuit, 'elements'>) => [...new Set(c.elements.flatMap(endsOf))].sort((x, y) => (x === '0' ? -1 : y === '0' ? 1 : x.localeCompare(y)));

/** Finds circuits that cannot be solved, in words a person can act on. */
export function circuitIssues(c: Pick<Circuit, 'elements' | 'analysis'>): string[] {
  const out: string[] = []; const nodes = nodesOf(c);
  for (const n of ['gnd', 'time', 'frequency', 'alli', 'temper', 'inoise', 'onoise']) if (nodes.includes(n)) out.push(n === 'gnd' ? 'Ground is called 0 here, not gnd.' : `The simulator uses the word ${n} itself. Choose another node name.`);
  if (!nodes.includes('0')) out.push('Nothing is connected to ground. Call one node 0.');
  if (!c.elements.some((e) => e.kind === 'voltage' || e.kind === 'load')) out.push('There is no source, so nothing happens. Add a voltage source.');
  const ids = c.elements.map((e) => e.id); for (const d of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) out.push(`${d} is used twice.`);
  for (const e of c.elements) if (e.a === e.b) out.push(`Both ends of ${e.id} are on node ${e.a}.`);
  // Every node needs a path for direct current to ground, or its voltage is undefined.
  const reach = new Set(['0']); let grew = true; const joins = (e: Element): [string, string][] => (e.kind === 'capacitor' || e.kind === 'load' ? [] : e.kind === 'regulator' ? [[e.b, e.c]] : e.kind === 'transistor' ? [[e.a, e.b], ...(bipolar(e.model) ? [[e.c, e.b] as [string, string]] : [])] : [[e.a, e.b]]);
  while (grew) { grew = false; for (const [x, y] of c.elements.flatMap(joins)) if (reach.has(x) !== reach.has(y)) { reach.add(x); reach.add(y); grew = true; } }
  for (const n of nodes) if (!reach.has(n)) out.push(`Node ${n} has no path to ground for direct current. Its voltage would be undefined.`);
  // Voltage sources in a ring fight each other.
  const p = new Map(nodes.map((n) => [n, n])); const find = (x: string): string => (p.get(x) === x ? x : find(p.get(x)!));
  for (const e of c.elements) { const s = e.kind === 'voltage' || e.kind === 'inductor' ? [e.a, e.b] as const : e.kind === 'regulator' ? [e.b, e.c] as const : null; if (!s || s[0] === s[1]) continue; const [x, y] = [find(s[0]), find(s[1])]; if (x === y) out.push(e.kind === 'voltage' ? `${e.id} forms a ring of voltage sources without resistance.` : `${e.id} forms a ring without any resistance, so its current has no limit.`); else p.set(x, y); }
  const time = c.analysis.kind === 'time' ? c.analysis.seconds : null; /* Every edge of every source is a place where the simulator has to take small steps, so they count together. */ const edges = time === null ? 0 : c.elements.reduce((x, e) => x + (e.kind === 'voltage' && e.square ? e.square.hz * time : 0), 0); if (edges > 400) out.push(`The square waves of this circuit have ${Math.round(edges)} periods together. Up to 400 are possible, so choose a shorter time.`);
  for (const e of c.elements) {
    if (e.kind === 'voltage' && e.square) { if (time === null) out.push(`${e.id} is a square wave. Choose "Over time", or make it a steady voltage.`); else if (e.square.hz * time > 200) out.push(`The run holds ${Math.round(e.square.hz * time)} periods of ${e.id}. Up to 200 are possible, so choose a shorter time.`); }
    if (e.kind === 'regulator' && (time !== null || c.analysis.kind === 'ac')) out.push(`${e.id} is only described for steady voltages. How a regulator reacts over time depends on the part and its capacitors, and that is not known here.`);
  }
  if (c.analysis.kind === 'ac') { const a = c.analysis; if (c.elements.find((x) => x.id === a.element)?.kind !== 'voltage') out.push('Choose the voltage source that brings the signal.'); if (a.from * 1.5 > a.to) out.push('The highest frequency has to be clearly above the lowest one.'); }
  if (c.analysis.kind === 'sweep') { const a = c.analysis; const e = c.elements.find((x) => x.id === a.element); if (!e || (e.kind !== 'voltage' && e.kind !== 'resistor')) out.push('Choose a voltage source or a resistor to sweep.'); else if (a.from === a.to) out.push('The sweep needs two different values.'); else if (e.kind === 'resistor' && Math.min(a.from, a.to) < 0.001) out.push('A resistor sweep needs values above zero.'); else if (e.kind === 'voltage' && Math.max(Math.abs(a.from), Math.abs(a.to)) > 60) out.push('Voltages stay within 60 V here.'); }
  return out;
}
const G = (n: number) => { if (!Number.isFinite(n)) throw new UnitError('A value is not finite'); return n.toExponential(9); };
export function sweepValues(a: Extract<Analysis, { kind: 'sweep' }>): number[] { return Array.from({ length: a.points }, (_, i) => a.from + ((a.to - a.from) * i) / (a.points - 1)); }

/** Writes the netlist for ngspice. Names are rebuilt from checked patterns and numbers are printed by us, so no text from a project reaches the simulator. */
export function circuitNetlist(raw: Circuit): string {
  const c = Circuit.parse(raw); const bad = circuitIssues(c); if (bad.length) throw new UnitError(bad[0]!);
  const used = new Map<string, string>(); const nodes = nodesOf(c).filter((n) => n !== '0'); const swept = c.analysis.kind === 'sweep' ? c.analysis.element : null; const a = c.analysis; const T = a.kind === 'time' ? a.seconds : 0;
  const lines = c.elements.flatMap((e): string[] => { const at = `${e.a} ${e.b}`; switch (e.kind) {
    case 'resistor': return [`R${e.id} ${at} ${swept === e.id ? '{SWEPT}' : G(e.ohms)}`];
    case 'capacitor': return [`C${e.id} ${at} ${G(e.farads)}${T ? ` IC=${G(e.startV ?? 0)}` : ''}`];
    case 'inductor': return [`L${e.id} ${at} ${G(e.henries)}${T ? ' IC=0' : ''}`];
    case 'voltage': { const q = e.square; const edge = q ? 1e-3 / q.hz : T / 1e5; return [`V${e.id} ${at} ${swept === e.id ? 'DC 0' : T && q ? `PULSE(0 ${G(e.volts)} 0 ${G(edge)} ${G(edge)} ${G(q.duty / q.hz - edge)} ${G(1 / q.hz)})` : T && e.step ? `PULSE(0 ${G(e.volts)} 0 ${G(edge)} ${G(edge)} ${G(T * 2)} ${G(T * 4)})` : `DC ${G(e.volts)}${a.kind === 'ac' && a.element === e.id ? ' AC 1' : ''}`}`]; }
    case 'load': return [`I${e.id} ${at} DC ${G(e.amps)}`];
    case 'diode': { const m = DIODES[e.model]; const p = e.point; const d = p ? { ...m, is: Math.max(1e-60, p.amps / (Math.exp(Math.max(0.05, p.volts - p.amps * m.rs) / (m.n * 0.025865)) - 1)) } : m; const n = `D_${e.model.replace('-', '_')}${p ? `_${e.id.toLowerCase()}` : ''}`; used.set(n, `.model ${n} D(IS=${G(d.is)} N=${G(d.n)} RS=${G(d.rs)} BV=${G(d.bv)} IBV=1e-4)`); return [`D${e.id} ${at} ${n}`]; }
    case 'transistor': { const m = TRANSISTORS[e.model]; const n = `T_${e.model}`; used.set(n, `.model ${n} ${m.type}(${Object.entries(m.card).map(([k, v]) => `${k}=${G(v)}`).join(' ')})`); return [bipolar(e.model) ? `Q${e.id} ${e.a} ${e.c} ${e.b} ${n}` : `M${e.id} ${e.a} ${e.c} ${e.b} ${e.b} ${n}`]; }
    // Its inner node starts with a digit, which no name from a project does. It holds its output, or follows the input minus the dropout when that is too low. What goes out has to come in, plus what it needs for itself.
    case 'regulator': { const k = e.id.toLowerCase(); return [`B${e.id} 9${k} ${e.c} V=max(0,min(V(${e.a},${e.c})-${G(e.dropout)},${G(e.volts)}))`, `V${e.id} 9${k} ${e.b} DC 0`, `F${e.id} ${e.a} ${e.c} V${e.id} 1`, ...(e.ownAmps ? [`I${e.id} ${e.a} ${e.c} DC ${G(e.ownAmps)}`] : [])]; }
  } });
  const main = a.kind === 'time' ? `.tran ${G(stepOf(c))} ${G(a.seconds)} 0 ${G(stepOf(c))} UIC` : a.kind === 'ac' ? `.ac dec ${a.points} ${G(a.from)} ${G(a.to)}` : a.kind === 'sweep' && c.elements.find((e) => e.id === a.element)!.kind === 'voltage' ? `.dc V${a.element} ${G(Math.min(a.from, a.to))} ${G(Math.max(a.from, a.to))} ${G(Math.abs(a.to - a.from) / (a.points - 1))}` : '.op';
  return ['* ALCHEMAX circuit experiment', ...lines, ...used.values(), `.save ${[...nodes.map((n) => `v(${n})`), ...c.elements.flatMap((e) => currentName(e)?.[0] ?? [])].join(' ')}`.trim(), main, '.end'].join('\n');
}
/** How ngspice is asked for the current through a part, and what it calls the answer. */
const currentName = (e: Element): [string, string] | null => { const k = e.id.toLowerCase(); return e.kind === 'voltage' || e.kind === 'regulator' ? [`i(V${e.id})`, `i(v${k})`] : e.kind === 'diode' ? [`@d${k}[id]`, `i(@d${k}[id])`] : e.kind === 'transistor' ? (bipolar(e.model) ? [`@q${k}[ic]`, `i(@q${k}[ic])`] : [`@m${k}[id]`, `i(@m${k}[id])`]) : null; };
/** At least 400 steps, and 50 for each period of the fastest square wave. */
export function stepOf(c: Pick<Circuit, 'elements' | 'analysis'>): number { const T = c.analysis.kind === 'time' ? c.analysis.seconds : 0; return Math.min(T / 400, ...c.elements.flatMap((e) => (e.kind === 'voltage' && e.square ? [1 / e.square.hz / 50] : []))); }
/** A resistor sweep is a series of runs. ngspice has no resistor sweep of its own. */
export function netlists(c: Circuit): { value: number | null; text: string }[] { const t = circuitNetlist(c); if (c.analysis.kind !== 'sweep' || !t.includes('{SWEPT}')) return [{ value: null, text: t }]; return sweepValues(c.analysis).map((v) => ({ value: v, text: t.replace('{SWEPT}', G(v)) })); }

/** Independent solutions for circuits without diodes, transistors and regulators, by nodal analysis. They exist to check the simulator, not to replace it. */
type Cx = [number, number]; const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; const div = (a: Cx, b: Cx): Cx => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }; const size = (a: Cx) => Math.hypot(a[0], a[1]);
/** Gauss elimination with complex numbers. Real circuits just have no second part. */
function solve(A: Cx[][]): Cx[] | null { const n = A.length; for (let c = 0; c < n; c++) { let best = c; for (let r = c + 1; r < n; r++) if (size(A[r]![c]!) > size(A[best]![c]!)) best = r; if (size(A[best]![c]!) < 1e-15) return null; [A[c], A[best]] = [A[best]!, A[c]!]; for (let r = 0; r < n; r++) if (r !== c && size(A[r]![c]!) > 0) { const f = div(A[r]![c]!, A[c]![c]!); for (let k = c; k <= n; k++) { const m = mul(f, A[c]![k]!); A[r]![k] = [A[r]![k]![0] - m[0], A[r]![k]![1] - m[1]]; } } } return A.map((r, i) => div(r[n]!, r[i]!)); }
/** One set of equations. Every part says how it conducts, what it feeds in, or which voltage it holds. */
function equations(c: Pick<Circuit, 'elements'>, of: (e: Element) => { g?: Cx; /** Current from a to b that it pushes. */ i?: Cx; /** Holds a voltage of e plus z times its own current. */ hold?: { e: Cx; z: Cx } }) {
  const nodes = nodesOf(c).filter((n) => n !== '0'); const parts = c.elements.map((e) => ({ e, x: of(e) })); const held = parts.filter((p) => p.x.hold); const n = nodes.length + held.length; const A = Array.from({ length: n }, () => Array.from({ length: n + 1 }, (): Cx => [0, 0])); const at = (x: string) => nodes.indexOf(x); const add = (r: number, k: number, v: Cx) => { if (r >= 0 && k >= 0) { const o = A[r]![k]!; A[r]![k] = [o[0] + v[0], o[1] + v[1]]; } }; const neg = (v: Cx): Cx => [-v[0], -v[1]];
  for (const { e, x } of parts) { const [p, q] = [at(e.a), at(e.b)]; if (x.g) { add(p, p, x.g); add(q, q, x.g); add(p, q, neg(x.g)); add(q, p, neg(x.g)); } if (x.i) { if (p >= 0) add(p, n, neg(x.i)); if (q >= 0) add(q, n, x.i); } }
  held.forEach(({ e, x }, k) => { const r = nodes.length + k; const [p, q] = [at(e.a), at(e.b)]; add(p, r, [1, 0]); add(q, r, [-1, 0]); add(r, p, [1, 0]); add(r, q, [-1, 0]); add(r, r, neg(x.hold!.z)); add(r, n, x.hold!.e); });
  const v = solve(A); return v && { nodes, v, held: new Map(held.map((h, k) => [h.e.id, v[nodes.length + k]!])) };
}
export function solveLinear(c: Pick<Circuit, 'elements'>): Record<string, number> | null {
  if (bent(c)) return null; const r = equations(c, (e) => (e.kind === 'resistor' ? { g: [1 / e.ohms, 0] } : e.kind === 'load' ? { i: [e.amps, 0] } : e.kind === 'voltage' ? { hold: { e: [e.volts, 0], z: [0, 0] } } : e.kind === 'inductor' ? { hold: { e: [0, 0], z: [0, 0] } } : {})); return r && Object.fromEntries(r.nodes.map((n, i) => [n, r.v[i]![0]]));
}
/** The answer to a sine of one volt at one frequency, as a real and an imaginary part for each node. */
export function solveAc(c: Pick<Circuit, 'elements'>, source: string, hz: number): Record<string, Cx> | null {
  if (bent(c)) return null; const w = 2 * Math.PI * hz; const r = equations(c, (e) => (e.kind === 'resistor' ? { g: [1 / e.ohms, 0] } : e.kind === 'capacitor' ? { g: [0, w * e.farads] } : e.kind === 'inductor' ? { hold: { e: [0, 0], z: [0, w * e.henries] } } : e.kind === 'voltage' ? { hold: { e: [e.id === source ? 1 : 0, 0], z: [0, 0] } } : {})); return r && Object.fromEntries(r.nodes.map((n, i) => [n, r.v[i]!]));
}
/** The course over time in many small equal steps, with the trapezoidal rule. The first steps are taken carefully because everything starts at once. */
export function solveTime(c: Pick<Circuit, 'elements' | 'analysis'>, steps = Math.min(12_000, Math.max(3000, Math.ceil((c.analysis.kind === 'time' ? c.analysis.seconds : 0) / stepOf(c)) * 4))): { t: number[]; v: Record<string, number[]> } | null {
  if (bent(c) || c.analysis.kind !== 'time') return null; const T = c.analysis.seconds; const h = T / steps; const nodes = nodesOf(c).filter((n) => n !== '0'); const uc = new Map<string, number>(); const ic = new Map<string, number>(); const il = new Map<string, number>(); const ul = new Map<string, number>(); for (const e of c.elements) { if (e.kind === 'capacitor') uc.set(e.id, e.startV ?? 0); if (e.kind === 'inductor') il.set(e.id, 0); }
  const src = (e: Extract<Element, { kind: 'voltage' }>, t: number) => { const q = e.square; if (!q) return e.volts; const x = (t * q.hz) % 1; const d = 1e-3; return e.volts * (x < d ? x / d : x < q.duty ? 1 : x < q.duty + d ? 1 - (x - q.duty) / d : 0); };
  // The equations differ from step to step only on the right side, so the answers to each unit push are worked out once.
  const unit = (hh: number, trap: boolean) => { const k = trap ? 2 : 1; const parts = c.elements.filter((e) => e.kind !== 'resistor'); const one = parts.map((p) => equations(c, (e) => { const on = e.id === p.id ? 1 : 0; return e.kind === 'resistor' ? { g: [1 / e.ohms, 0] } : e.kind === 'capacitor' ? { g: [(k * e.farads) / hh, 0], i: [on, 0] } : e.kind === 'inductor' ? { hold: { e: [on, 0], z: [(k * e.henries) / hh, 0] } } : e.kind === 'voltage' ? { hold: { e: [on, 0], z: [0, 0] } } : { i: [on, 0] }; })); return one.some((x) => !x) ? null : { parts, one: one as NonNullable<(typeof one)[number]>[], k, hh }; };
  const calm = unit(h / 50, false); const swift = unit(h, true); if (!calm || !swift) return null; const out: { t: number[]; v: Record<string, number[]> } = { t: [], v: Object.fromEntries(nodes.map((n) => [n, []])) };
  const go = (u: NonNullable<typeof calm>, t: number) => { const push = u.parts.map((e) => (e.kind === 'capacitor' ? -((u.k * e.farads) / u.hh) * uc.get(e.id)! - (u.k === 2 ? ic.get(e.id) ?? 0 : 0) : e.kind === 'inductor' ? -((u.k * e.henries) / u.hh) * il.get(e.id)! - (u.k === 2 ? ul.get(e.id) ?? 0 : 0) : e.kind === 'voltage' ? src(e, t) : e.kind === 'load' ? e.amps : 0)); const v = new Map<string, number>([['0', 0]]); nodes.forEach((n, i) => { let s = 0; for (let j = 0; j < push.length; j++) s += push[j]! * u.one[j]!.v[i]![0]; v.set(n, s); });
    for (const e of u.parts) { const d = v.get(e.a)! - v.get(e.b)!; if (e.kind === 'capacitor') { const g = (u.k * e.farads) / u.hh; ic.set(e.id, g * (d - uc.get(e.id)!) - (u.k === 2 ? ic.get(e.id) ?? 0 : 0)); uc.set(e.id, d); } if (e.kind === 'inductor') { const g = u.hh / (u.k * e.henries); il.set(e.id, il.get(e.id)! + g * (d + (u.k === 2 ? ul.get(e.id) ?? 0 : 0))); ul.set(e.id, d); } } return v; };
  for (let i = 1; i <= steps; i++) { let v = new Map<string, number>(); if (i <= 2) for (let j = 1; j <= 50; j++) v = go(calm, (i - 1 + j / 50) * h); else v = go(swift, i * h); out.t.push(i * h); for (const n of nodes) out.v[n]!.push(v.get(n)!); } return out;
}

/** What the simulator says about a failure, in words a person can act on. The original sentence stays with it. */
export function whyFailed(errors: string[]): string { const t = errors.join(' '); const raw = (errors.find((e) => /error|fail|too small|abort/i.test(e)) ?? errors.find((e) => e.trim()) ?? 'ngspice returned no data').trim().slice(0, 200); return `${/singular/i.test(t) ? 'Its equations have no single answer. Two parts may force different voltages on one node, or a node hangs in the air.' : /too small|converge|stepping failed/i.test(t) ? 'It did not settle on an answer. Look for a very small resistance next to a very large one, or a part that switches without any resistance.' : 'The simulator stopped.'} ngspice says: ${raw}`; }
const num = (v: number, d = 5) => Number(v.toPrecision(d)); const unitOf = (v: number, u: string) => si(v, u, 4);
/** Where a curve first passes a level, between two points. */
const crossing = (p: [number, number][], level: number, log = false): number | null => { for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1]!; const [x1, y1] = p[i]!; if ((y0 - level) * (y1 - level) <= 0 && y0 !== y1) { const f = (level - y0) / (y1 - y0); return log ? x0 * (x1 / x0) ** f : x0 + f * (x1 - x0); } } return null; };
/** The numbers of one node. A node may have a name that every object knows, such as "constructor". */
const column = (d: Record<string, number[]>, name: string): number[] => (Object.hasOwn(d, name) ? d[name]! : Object.hasOwn(d, `v(${name})`) ? d[`v(${name})`]! : []);
/** Turns simulator output into the same shape as every other result. */
export function circuitResult(c: Circuit, runs: { value: number | null; data: Record<string, number[]> }[]): SimResult {
  const nodes = nodesOf(c).filter((n) => n !== '0'); const col = (d: Record<string, number[]>, name: string) => column(d, name); const a = c.analysis; const f = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? 'no value' : `${Math.abs(v) < 1e-6 ? 0 : num(v)} V`); const range = (y: number[]) => { const [lo, hi] = [Math.min(...y), Math.max(...y)]; return hi - lo < 1e-9 ? `stays at ${f(lo)}` : `${f(lo)} to ${f(hi)}`; }; const has = (k: Element['kind']) => c.elements.some((e) => e.kind === k); const fets = c.elements.some((e) => e.kind === 'transistor' && !bipolar(e.model)); const bjts = c.elements.some((e) => e.kind === 'transistor' && bipolar(e.model));
  const base = { explain: 'ngspice solved the circuit you drew, with ideal parts. It knows nothing about tolerances, heat, wires or noise.', assumptions: ['Resistors, capacitors and sources are ideal.', ...(has('inductor') ? ['Inductors are ideal. A real one has resistance and saturates above a certain current.'] : []), ...(c.elements.some((e) => e.kind === 'diode' && !e.point) ? ['Diodes use typical model values at 27 °C, not those of your part.'] : []), ...(c.elements.some((e) => e.kind === 'diode' && e.point) ? ['The curve of an LED goes through the one point its datasheet gives. Away from that point it is an estimate.'] : []), ...(bjts ? ['Bipolar transistors use textbook values at 27 °C. The gain of your part can be several times smaller or larger.'] : []), ...(fets ? ['MOSFETs are a made-up plain switch with a threshold of 1.5 V. Their gate takes no current, and switching losses are not included.'] : []), ...(has('regulator') ? ['The regulator holds its voltage perfectly until the input is too low. Its current limit, heat, capacitors and stability are not included.'] : []), ...(a.kind === 'time' ? ['Everything starts without charge and without current, except where a start voltage is given.'] : []), ...(a.kind === 'ac' ? ['A small sine is assumed. Large signals that clip or saturate behave differently.'] : []), 'Nothing was built or measured.'] };
  const at = (e: Element, d: Record<string, number[]>, v: (n: string) => number): number | null => { if (e.kind === 'resistor') return (v(e.a) - v(e.b)) / e.ohms; const n = currentName(e)?.[1]; const x = n ? d[n]?.at(-1) : undefined; return x === undefined ? null : e.kind === 'voltage' ? -x : x; };
  if (a.kind === 'dc') { const d = runs[0]!.data; const v = (n: string) => (n === '0' ? 0 : col(d, n).at(-1) ?? NaN); return { ...base, series: [], xLabel: '', xUnit: '', table: [...nodes.map((n) => ({ label: `Voltage at ${n}`, value: f(v(n)) })), ...c.elements.flatMap((e) => { const i = at(e, d, v); if (i === null) return []; const ma = `${num(i * 1000, 4)} mA`; const w = e.kind === 'regulator' ? (v(e.a) - v(e.b)) * i + (v(e.a) - v(e.c)) * (e.ownAmps ?? 0) : (v(e.a) - v(e.b)) * i; return [{ label: e.kind === 'voltage' ? `Current from ${e.id}` : `Current through ${e.id}`, value: ma }, { label: e.kind === 'voltage' ? `Power from ${e.id}` : `Heat in ${e.id}`, value: `${num(w * 1000, 4)} mW` }]; })] }; }
  if (a.kind === 'time') { const d = runs[0]!.data; const t = d.time ?? []; const series = nodes.map((n) => ({ name: n, unit: 'V', points: col(d, n).map((v, i) => [t[i]!, v] as [number, number]) })); const hz = Math.max(0, ...c.elements.map((e) => (e.kind === 'voltage' && e.square ? e.square.hz : 0))); const fed = new Set(c.elements.flatMap((e) => (e.kind === 'voltage' ? [e.a, e.b] : [])));
    return { ...base, xLabel: 'Time', xUnit: 's', series, table: series.flatMap((s) => { const y = s.points.map((p) => p[1]); const end = y.at(-1); const rows = [{ label: `${s.name} at the end`, value: f(end) }]; if (fed.has(s.name) || !y.length) return rows; rows.push({ label: `${s.name}, lowest and highest`, value: range(y) });
      // With a square wave the last period says more than the last moment.
      if (hz) { const last = s.points.filter((p) => p[0] >= a.seconds - 1 / hz - 1e-15); let area = 0; for (let i = 1; i < last.length; i++) area += ((last[i]![1] + last[i - 1]![1]) / 2) * (last[i]![0] - last[i - 1]![0]); const w = last.length > 1 ? last.at(-1)![0] - last[0]![0] : 0; if (w > 0 && a.seconds * hz >= 1) { const z = last.map((p) => p[1]); rows.push({ label: `${s.name}, average of the last period`, value: f(area / w) }, { label: `${s.name}, ripple in the last period`, value: unitOf(Math.max(...z) - Math.min(...z), 'V') }); } }
      // Without a part that stores energy a voltage follows its source, and the time would only tell how fast the source was switched on.
      else if (end !== undefined && Math.abs(end - y[0]!) > 1e-6 && (has('capacitor') || has('inductor'))) { const x = crossing(s.points, y[0]! + (end - y[0]!) * (1 - Math.exp(-1))); if (x !== null) rows.push({ label: `${s.name} has made 63.2 % of its change after`, value: unitOf(x, 's') }); } return rows; }) }; }
  if (a.kind === 'ac') { const d = runs[0]!.data; const hz = d.frequency ?? []; const src = c.elements.find((e) => e.id === a.element)!; const shown = nodes.filter((n) => n !== src.a && n !== src.b); const pts = (n: string, g: (re: number, im: number) => number) => col(d, n).map((re, i) => [hz[i]!, g(re, (d[`${n}#i`] ?? d[`v(${n})#i`] ?? [])[i] ?? 0)] as [number, number]); const gain = shown.map((n) => ({ name: n, unit: 'dB', points: pts(n, (r, i) => 20 * Math.log10(Math.max(Math.hypot(r, i), 1e-15))) })); const turn = shown.map((n) => ({ name: `${n}, phase`, unit: '°', points: smooth(pts(n, (r, i) => (Math.atan2(i, r) * 180) / Math.PI)) }));
    return { ...base, xLabel: 'Frequency', xUnit: 'Hz', xLog: true, series: [...gain, ...turn], table: gain.flatMap((s) => { if (!s.points.length) return []; const top = s.points.reduce((x, y) => (y[1] > x[1] ? y : x)); const k = s.points.indexOf(top); const up = crossing(s.points.slice(k), top[1] - 3.0103, true); const down = crossing(s.points.slice(0, k + 1).reverse(), top[1] - 3.0103, true); return [{ label: `${s.name}, strongest`, value: `${Math.round(top[1] * 100) / 100 || 0} dB at ${unitOf(top[0], 'Hz')}` }, ...(down !== null ? [{ label: `${s.name} is 3 dB lower below`, value: unitOf(down, 'Hz') }] : []), ...(up !== null ? [{ label: `${s.name} is 3 dB lower above`, value: unitOf(up, 'Hz') }] : []), ...(up === null && down === null ? [{ label: `${s.name}, 3 dB point`, value: 'not in this range' }] : [])]; }) }; }
  const e = c.elements.find((x) => x.id === a.element)!; const volt = e.kind === 'voltage'; const xs = sweepValues(a.from < a.to ? a : { ...a, from: a.to, to: a.from });
  const series = nodes.map((n) => ({ name: n, unit: 'V', points: volt ? col(runs[0]!.data, n).slice(0, a.points).map((v, i) => [xs[i]!, v] as [number, number]) : runs.map((r) => [r.value!, col(r.data, n).at(-1) ?? NaN] as [number, number]) }));
  return { ...base, xLabel: e.id, xUnit: volt ? 'V' : 'Ω', series, table: series.map((x) => ({ label: `${x.name} over the sweep`, value: range(x.points.map((q) => q[1])) })) };
}
/** A phase jumps from -180 to 180 degrees without anything happening. This takes the jumps out. */
function smooth(p: [number, number][]): [number, number][] { let off = 0; return p.map(([x, y], i) => { if (i) { const d = y - p[i - 1]![1]; if (d > 180) off -= 360; else if (d < -180) off += 360; } return [x, y + off]; }); }
/** Compares the simulator with the independent solution, where there is one. The number is the largest difference over all nodes and points. */
export function secondLook(c: Circuit, runs: { value: number | null; data: Record<string, number[]> }[]): { solver: string; largestDifferenceV: number; span: number } | null {
  if (bent(c)) return null; const nodes = nodesOf(c).filter((n) => n !== '0'); const a = c.analysis; const col = (d: Record<string, number[]>, n: string) => column(d, n); let worst = 0; let span = 0; const see = (x: number | undefined, y: number) => { worst = Math.max(worst, x === undefined || !Number.isFinite(x) ? Infinity : Math.abs(x - y)); span = Math.max(span, Math.abs(y)); }; const done = (solver: string) => ({ solver, largestDifferenceV: worst, span });
  if (a.kind === 'dc') { const own = solveLinear(c); if (!own) return null; for (const n of nodes) see(col(runs[0]!.data, n).at(-1), own[n]!); return done('ALCHEMAX nodal analysis'); }
  if (a.kind === 'sweep') { const volt = c.elements.find((e) => e.id === a.element)?.kind === 'voltage'; const xs = volt ? sweepValues(a.from < a.to ? a : { ...a, from: a.to, to: a.from }) : runs.map((r) => r.value!); for (const [i, x] of xs.entries()) { const own = solveLinear({ elements: c.elements.map((e) => (e.id !== a.element ? e : e.kind === 'voltage' ? { ...e, volts: x } : e.kind === 'resistor' ? { ...e, ohms: x } : e)) }); if (!own) return null; for (const n of nodes) see(volt ? col(runs[0]!.data, n)[i] : col(runs[i]!.data, n).at(-1), own[n]!); } return done('ALCHEMAX nodal analysis'); }
  if (a.kind === 'ac') { const d = runs[0]!.data; for (const [i, hz] of (d.frequency ?? []).entries()) { const own = solveAc(c, a.element, hz); if (!own) return null; for (const n of nodes) { const im = d[`${n}#i`] ?? d[`v(${n})#i`]; worst = Math.max(worst, Math.hypot((col(d, n)[i] ?? Infinity) - own[n]![0], (im?.[i] ?? Infinity) - own[n]![1])); span = Math.max(span, size(own[n]!)); } } return done('ALCHEMAX nodal analysis with complex numbers'); }
  const own = solveTime(c); if (!own) return null; const d = runs[0]!.data; const h = own.t[0]!;
  // Right at the edge of a square wave a tiny shift in time looks like a large difference in voltage, so those moments are left out and the answer says so.
  const waves = c.elements.flatMap((e) => (e.kind === 'voltage' && e.square ? [e.square] : [])); const edge = (t: number) => waves.some((q) => { const x = (t * q.hz) % 1; const w = 2e-3 + 2 * h * q.hz; return x < w || x > 1 - w || Math.abs(x - q.duty) < w; });
  for (const [i, t] of (d.time ?? []).entries()) { if (t < h * 2 || t > own.t.at(-1)! || edge(t)) continue; const k = Math.min(own.t.length - 1, Math.max(1, Math.ceil(t / h) - 1)); const w = (t - own.t[k - 1]!) / h; for (const n of nodes) { const y = own.v[n]!; see(col(d, n)[i], y[k - 1]! + w * (y[k]! - y[k - 1]!)); } } return done(`ALCHEMAX trapezoidal rule${waves.length ? ', away from the switching moments' : ''}`);
}
