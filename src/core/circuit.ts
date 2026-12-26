// A small, bounded circuit description for experiments. It is data, never simulator text: the netlist is written here, so a project cannot smuggle in a command.
import { z } from 'zod';
import { UnitError } from './units.ts';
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
const ends = { id: z.string().regex(/^[A-Z]{1,2}[0-9]{1,3}$/, 'use a name like R1'), a: Node, b: Node };
export const Element = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('resistor'), ...ends, ohms: Pos(1e9).min(0.001) }).strict(),
  z.object({ kind: z.literal('capacitor'), ...ends, farads: Pos(1).min(1e-13), startV: z.number().finite().min(-60).max(60).optional() }).strict(),
  z.object({ kind: z.literal('voltage'), ...ends, volts: z.number().finite().min(-60).max(60), /** Step from 0 V at the start of a run over time. */ step: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('load'), ...ends, amps: Pos(10).min(1e-9) }).strict(),
  z.object({ kind: z.literal('diode'), ...ends, model: z.enum(Object.keys(DIODES) as [DiodeId, ...DiodeId[]]) }).strict(),
]);
export type Element = z.infer<typeof Element>;
export const Analysis = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('dc') }).strict(),
  z.object({ kind: z.literal('time'), seconds: Pos(100).min(1e-7) }).strict(),
  z.object({ kind: z.literal('sweep'), element: z.string().max(5), from: z.number().finite(), to: z.number().finite(), points: z.number().int().min(2).max(40) }).strict(),
]);
export type Analysis = z.infer<typeof Analysis>;
export const Circuit = z.object({ id: Id, name: z.string().min(1).max(120), elements: z.array(Element).min(1).max(30), analysis: Analysis, note: z.string().max(1000).optional(), basis: z.enum(['user', 'ai', 'assumption']).default('user') }).strict();
export type Circuit = z.infer<typeof Circuit>;
export const ELEMENTS: Record<Element['kind'], { name: string; prefix: string; plus: string; minus: string }> = { resistor: { name: 'Resistor', prefix: 'R', plus: 'one end', minus: 'other end' }, capacitor: { name: 'Capacitor', prefix: 'C', plus: 'plus', minus: 'minus' }, voltage: { name: 'DC voltage source', prefix: 'V', plus: 'plus', minus: 'minus' }, load: { name: 'Constant-current load', prefix: 'I', plus: 'current enters', minus: 'current leaves' }, diode: { name: 'Diode or LED', prefix: 'D', plus: 'anode', minus: 'cathode' } };
export const nodesOf = (c: Pick<Circuit, 'elements'>) => [...new Set(c.elements.flatMap((e) => [e.a, e.b]))].sort((x, y) => (x === '0' ? -1 : y === '0' ? 1 : x.localeCompare(y)));

/** Finds circuits that cannot be solved, in words a person can act on. */
export function circuitIssues(c: Pick<Circuit, 'elements' | 'analysis'>): string[] {
  const out: string[] = []; const nodes = nodesOf(c);
  if (!nodes.includes('0')) out.push('Nothing is connected to ground. Call one node 0.');
  if (!c.elements.some((e) => e.kind === 'voltage' || e.kind === 'load')) out.push('There is no source, so nothing happens. Add a voltage source.');
  const ids = c.elements.map((e) => e.id); for (const d of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) out.push(`${d} is used twice.`);
  for (const e of c.elements) if (e.a === e.b) out.push(`Both ends of ${e.id} are on node ${e.a}.`);
  // Every node needs a path for direct current to ground, or its voltage is undefined.
  const reach = new Set(['0']); let grew = true; while (grew) { grew = false; for (const e of c.elements) { if (e.kind === 'capacitor' || e.kind === 'load') continue; if (reach.has(e.a) !== reach.has(e.b)) { reach.add(e.a); reach.add(e.b); grew = true; } } }
  for (const n of nodes) if (!reach.has(n)) out.push(`Node ${n} has no path to ground for direct current. Its voltage would be undefined.`);
  // Voltage sources in a ring fight each other.
  const p = new Map(nodes.map((n) => [n, n])); const find = (x: string): string => (p.get(x) === x ? x : find(p.get(x)!));
  for (const e of c.elements) if (e.kind === 'voltage' && e.a !== e.b) { const [x, y] = [find(e.a), find(e.b)]; if (x === y) out.push(`${e.id} forms a ring of voltage sources without resistance.`); else p.set(x, y); }
  if (c.analysis.kind === 'sweep') { const a = c.analysis; const e = c.elements.find((x) => x.id === a.element); if (!e || (e.kind !== 'voltage' && e.kind !== 'resistor')) out.push('Choose a voltage source or a resistor to sweep.'); else if (a.from === a.to) out.push('The sweep needs two different values.'); else if (e.kind === 'resistor' && Math.min(a.from, a.to) < 0.001) out.push('A resistor sweep needs values above zero.'); else if (e.kind === 'voltage' && Math.max(Math.abs(a.from), Math.abs(a.to)) > 60) out.push('Voltages stay within 60 V here.'); }
  return out;
}
const G = (n: number) => { if (!Number.isFinite(n)) throw new UnitError('A value is not finite'); return n.toExponential(9); };
export function sweepValues(a: Extract<Analysis, { kind: 'sweep' }>): number[] { return Array.from({ length: a.points }, (_, i) => a.from + ((a.to - a.from) * i) / (a.points - 1)); }

/** Writes the netlist for ngspice. Names are rebuilt from checked patterns and numbers are printed by us, so no text from a project reaches the simulator. */
export function circuitNetlist(raw: Circuit): string {
  const c = Circuit.parse(raw); const bad = circuitIssues(c); if (bad.length) throw new UnitError(bad[0]!);
  const used = new Set<DiodeId>(); const nodes = nodesOf(c).filter((n) => n !== '0'); const swept = c.analysis.kind === 'sweep' ? c.analysis.element : null;
  const lines = c.elements.map((e) => { const at = `${e.a} ${e.b}`; switch (e.kind) {
    case 'resistor': return `R${e.id} ${at} ${swept === e.id ? '{SWEPT}' : G(e.ohms)}`;
    case 'capacitor': return `C${e.id} ${at} ${G(e.farads)}${c.analysis.kind === 'time' ? ` IC=${G(e.startV ?? 0)}` : ''}`;
    case 'voltage': return `V${e.id} ${at} ${swept === e.id ? 'DC 0' : c.analysis.kind === 'time' && e.step ? `PULSE(0 ${G(e.volts)} 0 ${G(c.analysis.seconds / 1e5)} ${G(c.analysis.seconds / 1e5)} ${G(c.analysis.seconds * 2)} ${G(c.analysis.seconds * 4)})` : `DC ${G(e.volts)}`}`;
    case 'load': return `I${e.id} ${at} DC ${G(e.amps)}`;
    case 'diode': used.add(e.model); return `D${e.id} ${at} D_${e.model.replace('-', '_')}`;
  } });
  const models = [...used].map((m) => { const d = DIODES[m]; return `.model D_${m.replace('-', '_')} D(IS=${G(d.is)} N=${G(d.n)} RS=${G(d.rs)} BV=${G(d.bv)} IBV=1e-4)`; });
  const a = c.analysis; const main = a.kind === 'time' ? `.tran ${G(a.seconds / 400)} ${G(a.seconds)} 0 ${G(a.seconds / 400)} UIC` : a.kind === 'sweep' && c.elements.find((e) => e.id === a.element)!.kind === 'voltage' ? `.dc V${a.element} ${G(Math.min(a.from, a.to))} ${G(Math.max(a.from, a.to))} ${G(Math.abs(a.to - a.from) / (a.points - 1))}` : a.kind === 'sweep' ? '.op' : '.op';
  return ['* ALCHEMAX circuit experiment', ...lines, ...models, `.save ${nodes.map((n) => `v(${n})`).join(' ')} ${c.elements.filter((e) => e.kind === 'voltage').map((e) => `i(V${e.id})`).join(' ')}`.trim(), main, '.end'].join('\n');
}
/** A resistor sweep is a series of runs. ngspice has no resistor sweep of its own. */
export function netlists(c: Circuit): { value: number | null; text: string }[] { const t = circuitNetlist(c); if (c.analysis.kind !== 'sweep' || !t.includes('{SWEPT}')) return [{ value: null, text: t }]; return sweepValues(c.analysis).map((v) => ({ value: v, text: t.replace('{SWEPT}', G(v)) })); }

/** An independent solution for circuits made only of resistors and sources, by nodal analysis. It exists to check the simulator, not to replace it. */
export function solveLinear(c: Pick<Circuit, 'elements'>): Record<string, number> | null {
  if (c.elements.some((e) => e.kind === 'diode')) return null;
  const nodes = nodesOf(c).filter((n) => n !== '0'); const vs = c.elements.filter((e) => e.kind === 'voltage'); const n = nodes.length + vs.length; const A = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0)); const at = (x: string) => nodes.indexOf(x);
  const add = (i: number, j: number, v: number) => { if (i >= 0 && j >= 0) A[i]![j]! += v; };
  for (const e of c.elements) { const [i, j] = [at(e.a), at(e.b)]; if (e.kind === 'resistor') { const g = 1 / e.ohms; add(i, i, g); add(j, j, g); add(i, j, -g); add(j, i, -g); } else if (e.kind === 'load') { if (i >= 0) A[i]![n]! -= e.amps; if (j >= 0) A[j]![n]! += e.amps; } }
  vs.forEach((e, k) => { const r = nodes.length + k; const [i, j] = [at(e.a), at(e.b)]; add(i, r, 1); add(j, r, -1); add(r, i, 1); add(r, j, -1); A[r]![n] = (e as Extract<Element, { kind: 'voltage' }>).volts; });
  for (let col = 0; col < n; col++) { let best = col; for (let r = col + 1; r < n; r++) if (Math.abs(A[r]![col]!) > Math.abs(A[best]![col]!)) best = r; if (Math.abs(A[best]![col]!) < 1e-15) return null; [A[col], A[best]] = [A[best]!, A[col]!]; for (let r = 0; r < n; r++) if (r !== col) { const f = A[r]![col]! / A[col]![col]!; if (f) for (let k = col; k <= n; k++) A[r]![k]! -= f * A[col]![k]!; } }
  return Object.fromEntries(nodes.map((x, i) => [x, A[i]![n]! / A[i]![i]!]));
}

/** Turns simulator output into the same shape as every other result. */
export function circuitResult(c: Circuit, runs: { value: number | null; data: Record<string, number[]> }[]): SimResult {
  const nodes = nodesOf(c).filter((n) => n !== '0'); const col = (d: Record<string, number[]>, name: string) => d[name] ?? d[`v(${name})`] ?? []; const a = c.analysis; const f = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? 'no value' : `${Number(v.toPrecision(5))} V`);
  const amps = (e: Element, get: (n: string) => number): number | null => (e.kind === 'resistor' ? (get(e.a) - get(e.b)) / e.ohms : null); const base = { explain: 'ngspice solved the circuit you drew, with ideal parts. It knows nothing about tolerances, heat, wires or noise.', assumptions: ['Resistors, capacitors and sources are ideal.', ...(c.elements.some((e) => e.kind === 'diode') ? ['Diodes use typical model values at 27 °C, not those of your part.'] : []), 'Nothing was built or measured.'] };
  if (a.kind === 'dc') { const d = runs[0]!.data; const v = (n: string) => (n === '0' ? 0 : col(d, n).at(-1) ?? NaN); return { ...base, series: [], xLabel: '', xUnit: '', table: [...nodes.map((n) => ({ label: `Voltage at ${n}`, value: f(v(n)) })), ...c.elements.flatMap((e) => { const i = amps(e, v); return i === null ? [] : [{ label: `Current through ${e.id}`, value: `${Number((i * 1000).toPrecision(4))} mA` }, ...(e.kind === 'resistor' ? [{ label: `Heat in ${e.id}`, value: `${Number((i * i * e.ohms * 1000).toPrecision(4))} mW` }] : [])]; })] }; }
  if (a.kind === 'time') { const d = runs[0]!.data; const t = d.time ?? []; return { ...base, xLabel: 'Time', xUnit: 's', series: nodes.map((n) => ({ name: n, unit: 'V', points: col(d, n).map((v, i) => [t[i]!, v] as [number, number]) })), table: nodes.map((n) => ({ label: `${n} at the end`, value: f(col(d, n).at(-1)) })) }; }
  const e = c.elements.find((x) => x.id === a.element)!; const volt = e.kind === 'voltage'; const xs = sweepValues(a.from < a.to ? a : { ...a, from: a.to, to: a.from });
  const series = nodes.map((n) => ({ name: n, unit: 'V', points: volt ? col(runs[0]!.data, n).slice(0, a.points).map((v, i) => [xs[i]!, v] as [number, number]) : runs.map((r) => [r.value!, col(r.data, n).at(-1) ?? NaN] as [number, number]) }));
  return { ...base, xLabel: e.id, xUnit: volt ? 'V' : 'Ω', series, table: series.map((x) => ({ label: `${x.name} over the sweep`, value: `${f(Math.min(...x.points.map((q) => q[1])))} to ${f(Math.max(...x.points.map((q) => q[1])))}` })) };
}
