// Which voltage can arrive where. A fuse, a button, a resistor or a second consumer on the same wire does not end a circuit, so this follows every source through them to each pin that has a limit.
// The other rules look at one wire at a time. This one finds what they cannot see, and it reports only what they did not report already.
import type { Basis, CatalogPart } from './catalog.ts';
import type { ProjectDoc } from './project.ts';
import { key, pinsOf, type Lookup, type Net, type NetPin } from './wiring.ts';

/** Values that somebody stated or that follow from stated ones. A guess of ours or of a model is no fact. */
export const stated = (b: Basis | undefined) => b === 'verified' || b === 'user' || b === 'reported' || b === 'calculated';
const JOINS = /\b(?:fuse|ferrite|inductor|coil|jumper|switch|relay|choke|bead|reed)\b/i;
/** Something that can be open or closed. Both positions count. */
const opens = (p: Pick<NetPin, 'spec' | 'info'> & { part?: NetPin['part'] }): boolean => p.spec?.family === 'button' || p.spec?.family === 'encoder' || (p.spec?.family === 'passive' && /\b(?:switch|relay|reed|jumper)\b/i.test(p.spec.name) && passes(p) === 'full');
export type Passes = 'full' | 'part' | 'unknown' | 'no' | 'outside';
/** What a part does to a direct voltage between its plain pins. Only what surely blocks it or surely lets it through is said to do so. For everything else the answer is that nobody knows, and never that it does no harm. */
export function passes(p: Pick<NetPin, 'spec' | 'info'> & { part?: NetPin['part'] }): Passes {
  const s = p.spec; if (!s) return 'no'; if (s.family === 'connector') return 'outside'; if (p.info && p.info.role !== 'passive') return 'no'; if (s.family === 'button' || s.family === 'encoder') return 'full'; if (s.family === 'led') return 'part';
  if (s.family === 'passive') { const joins = JOINS.test(s.name); /* The resistance of a capacitor is a loss inside it and no way through. */ if (/capacitor/i.test(s.name)) return joins ? 'unknown' : 'no'; const ohm = p.part?.ohms ?? s.ratings.resistanceOhm?.typ ?? s.ratings.resistanceOhm?.max; /* What is on record comes before the name. So little resistance limits no current worth the name. */ if (ohm !== undefined) return ohm <= 1 ? 'full' : 'part'; if (/resist|potentiometer|trimmer|thermistor/i.test(s.name)) return 'part'; return joins ? 'full' : 'unknown'; }
  return p.info || s.pins.length === 0 ? (p.info ? 'unknown' : 'no') : 'no';
}
/** An encoder with a push switch holds two separate sets of contacts. Only the usual names tell them apart. */
const contacts = (pin: string) => (/^(?:A|B|C|CLK|DT)$/i.test(pin) ? 'turn' : /^(?:1|2|D|E|S1|S2|SW|SW1|SW2)$/i.test(pin) ? 'push' : null);
/** How two pins of one part hang together. */
function between(a: NetPin, b: NetPin): Passes { const [x, y] = [passes(a), passes(b)]; if (x === 'no' || y === 'no') return 'no'; if (a.spec?.family !== 'encoder') return x; const [g, h] = [contacts(a.pin), contacts(b.pin)]; if (!g || !h) return 'unknown'; if (g === h) return 'full'; /* With only one pin for the switch, its other side is one of the turning contacts, and nobody says which. */ return (a.spec.pins.filter((x) => contacts(x.name) === 'push').length > 1 ? 'no' : 'unknown'); }
type How = 'full' | 'part' | 'unknown'; const weaker = (a: How, b: How): How => (a === 'unknown' || b === 'unknown' ? 'unknown' : a === 'part' || b === 'part' ? 'part' : 'full'); const RANK: Record<How, number> = { full: 0, part: 1, unknown: 2 };
export interface Source { v: number; ref: string; pin: string; what: string; sure: boolean; signal: boolean; bus: boolean; /** An output of a supply on this very net, and not only a rail that a part was assigned to. */ real: boolean }
export interface Limit { v: number; sure: boolean; /** Only a usual value is on record and no limit. */ nominal: boolean; low?: number }
export interface Problem { kind: 'incompatible' | 'possible'; rule: 'voltage.path' | 'output.path'; refs: string[]; wires: string[]; title: string; explain: string; calc?: string; action: string; source: Source | null; sink: NetPin }
const V = (v: number) => `${Math.round(v * 1000) / 1000} V`; const ohms = (p: NetPin) => p.part.ohms ?? p.spec?.ratings.resistanceOhm?.typ;

interface Span { lo: number; hi: number }
interface Step { net: Net; path: NetPin[]; how: How; nets: Net[] }
export class Flow {
  private doc: ProjectDoc; private lookup: Lookup; readonly nets: Net[]; private at = new Map<string, Net[]>(); private grounds = new Map<Net, number>();
  constructor(doc: ProjectDoc, lookup: Lookup, nets: Net[]) {
    this.doc = doc; this.lookup = lookup; this.nets = nets; for (const n of nets) for (const r of new Set(n.pins.map((p) => p.ref))) this.at.set(r, [...(this.at.get(r) ?? []), n]);
    // The ground pins of one part are joined inside it, so two ground nets that meet in a part are one.
    const g = nets.filter((n) => n.kind === 'ground'); g.forEach((n, i) => this.grounds.set(n, i)); for (let more = true; more;) { more = false; for (const l of this.at.values()) { const mine = l.filter((n) => n.kind === 'ground'); const low = Math.min(...mine.map((n) => this.grounds.get(n)!)); for (const n of mine) if (this.grounds.get(n)! !== low) { this.grounds.set(n, low); more = true; } } }
  }
  /** Ground nets with the same number are one, because a part joins them. */
  groundOf(n: Net): number | undefined { return this.grounds.get(n); }
  netsOf(ref: string): Net[] { return this.at.get(ref) ?? []; }
  shareGround(a: string, b: string): boolean { const g = (r: string) => this.netsOf(r).filter((n) => n.kind === 'ground').map((n) => this.grounds.get(n)); return a === b || g(a).some((x) => g(b).includes(x)); }
  private rail(p: NetPin) { return this.doc.rails.find((r) => r.id === p.part.railId); }
  /** The rail of a part speaks for a supply pin only when the part has one kind of supply pin. */
  private ownRail(p: NetPin) { const eats = pinsOf(p.part, this.lookup).pins.filter((x) => x.role === 'power-in'); return new Set(eats.map((x) => x.volts ?? x.name.replace(/\.\d+$/, ''))).size === 1 ? this.rail(p) : undefined; }
  /** The voltage a side of a level converter works at. */
  private side(p: NetPin): number | undefined { const names = /^A\d/.test(p.pin) ? ['LV', 'VCCA'] : /^B\d/.test(p.pin) ? ['HV', 'VCCB'] : []; const n = this.netsOf(p.ref).find((x) => x.pins.some((q) => q.ref === p.ref && names.includes(q.pin))); return n && this.fixed(n)?.v; }
  /** Every supply that sits on this net itself. */
  supplies(n: Net): Source[] { let l = this.fed.get(n); if (!l) this.fed.set(n, (l = this.findSupplies(n))); return l; }
  private fed = new Map<Net, Source[]>();
  private findSupplies(n: Net): Source[] {
    const out: Source[] = []; if (n.kind === 'ground') return out;
    for (const p of n.pins) {
      if (p.info?.role === 'power-out') { const r = p.spec?.ratings.outputV; const v = p.info.volts ?? r?.max ?? r?.typ; if (v !== undefined && v !== 0 && (p.info.volts !== undefined || r!.basis !== 'unknown')) out.push({ v, ref: p.ref, pin: p.pin, what: `${p.ref} ${p.pin}`, sure: (p.info.volts !== undefined ? stated(pinsOf(p.part, this.lookup).basis as Basis) : stated(r!.basis)) && !(p.info.volts === undefined && r!.min !== undefined && r!.max !== undefined && r!.max > r!.min * 1.15), signal: false, bus: false, real: true }); }
      else if (p.info?.role === 'power-in') { const r = this.ownRail(p); if (r) out.push({ v: Number(r.volts), ref: p.ref, pin: p.pin, what: `${r.name}, which feeds ${p.ref}`, sure: stated(r.basis), signal: false, bus: false, real: false }); }
    }
    return out;
  }
  fixed(n: Net): Source | undefined { return [...this.supplies(n)].sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0]; }
  /** What feeds a net, also through a fuse or a switch. */
  fedBy(n: Net): Source[] { const own = this.supplies(n); return own.length ? own : this.spread(n).filter((t) => t.path.length && t.how === 'full').flatMap((t) => this.supplies(t.net).filter((x) => x.real)); }
  supplyOf(ref: string): number | undefined { const n = this.netsOf(ref).find((x) => x.pins.some((p) => p.ref === ref && p.info?.role === 'power-in')); return (n && this.fedBy(n)[0]?.v) ?? this.doc.rails.find((r) => r.id === this.doc.parts.find((p) => p.ref === ref)?.railId)?.volts; }
  private drivers(n: Net): Source[] {
    return n.pins.flatMap((p): Source[] => { if (p.info?.role !== 'signal' || p.info.dir === 'in') return []; const l = p.spec?.ratings.logicV; const side = p.spec?.family === 'level-shifter' ? this.side(p) : undefined; const v = side ?? (l && l.basis !== 'unknown' ? l.typ ?? l.max : undefined); return v === undefined ? [] : [{ v, ref: p.ref, pin: p.pin, what: `${p.ref} ${p.pin}`, sure: side !== undefined || stated(l!.basis), signal: true, real: true, bus: n.connections.some((c) => c.signal === 'i2c') && p.info.fns.some((f) => f === 'i2c-sda' || f === 'i2c-scl') }]; });
  }
  /** The most a pin may get. Two records of the same limit count with the lower one. */
  limit(p: NetPin): Limit | undefined { const k = key(p); if (!this.most.has(k)) this.most.set(k, this.findLimit(p)); return this.most.get(k); }
  private most = new Map<string, Limit | undefined>();
  private findLimit(p: NetPin): Limit | undefined {
    const i = p.info; if (!i) return undefined; const own = !!p.part.pins?.length; const pinSure = stated(pinsOf(p.part, this.lookup).basis as Basis); const all: Limit[] = [];
    if (i.role === 'power-in') {
      const r = p.spec?.ratings.supplyV; const low = i.minV ?? r?.min; const several = new Set((p.spec?.pins ?? []).filter((x) => x.role === 'power-in' && x.volts !== undefined).map((x) => x.volts)).size > 1;
      if (i.maxV !== undefined) all.push({ v: i.maxV, sure: pinSure, nominal: false, ...(low !== undefined ? { low } : {}) }); else if (several && i.volts !== undefined) all.push({ v: i.volts, sure: pinSure, nominal: true });
      if (r && r.basis !== 'unknown' && !(several && i.volts !== undefined) && (own || i.maxV === undefined)) { if (r.max !== undefined) all.push({ v: r.max, sure: stated(r.basis), nominal: false, ...(low !== undefined ? { low } : {}) }); else if (r.typ !== undefined) all.push({ v: r.typ, sure: stated(r.basis), nominal: true, ...(low !== undefined ? { low } : {}) }); }
      if (!all.length && i.volts !== undefined) all.push({ v: i.volts, sure: pinSure, nominal: true });
    } else if (i.role === 'signal') {
      const [m, l] = [p.spec?.ratings.ioMaxV, p.spec?.ratings.logicV]; if (p.spec?.family === 'level-shifter') { const s = this.side(p); return s === undefined ? undefined : { v: s, sure: true, nominal: true }; }
      if (i.toSupply) { const v = this.supplyOf(p.ref); if (v !== undefined) all.push({ v, sure: true, nominal: false }); } if (i.maxV !== undefined) all.push({ v: i.maxV, sure: pinSure, nominal: false });
      if (m && m.basis !== 'unknown' && (m.max ?? m.typ) !== undefined && (own || i.maxV === undefined)) all.push({ v: (m.max ?? m.typ)!, sure: stated(m.basis), nominal: false }); if (l && stated(l.basis) && (l.typ ?? l.max) !== undefined && !all.some((x) => x.sure)) all.push({ v: (l.typ ?? l.max)!, sure: true, nominal: true });
    }
    return all.sort((a, b) => Number(b.sure) - Number(a.sure) || a.v - b.v)[0];
  }
  /** Nets that a part joins with this one, and how much of the voltage it lets through. */
  private next(n: Net): { net: Net; by: NetPin; how: How }[] {
    if (n.kind === 'ground') return []; const out: { net: Net; by: NetPin; how: How }[] = []; for (const p of n.pins) { if (['no', 'outside'].includes(passes(p))) continue; for (const m of this.netsOf(p.ref)) { if (m === n) continue; const l = m.pins.filter((x) => x.ref === p.ref).map((x) => between(p, x)).filter((x): x is How => x !== 'no' && x !== 'outside'); if (l.length) out.push({ net: m, by: p, how: l.sort((a, b) => RANK[a] - RANK[b])[0]! }); } } return out;
  }
  /** Every net that a voltage on this one can get to, ground included. A net with a supply of its own holds its voltage and passes nothing on. */
  spread(from: Net): Step[] {
    const known = this.kept.get(from); if (known) return known; const seen = new Map<Net, Step>([[from, { net: from, path: [], how: 'full', nets: [from] }]]); const queue = [from];
    while (queue.length) { const n = queue.shift()!; const here = seen.get(n)!; if (n !== from && this.supplies(n).some((s) => s.real)) continue; for (const x of this.next(n)) { const how = weaker(here.how, x.how); const old = seen.get(x.net); if (old && RANK[old.how] <= RANK[how]) continue; seen.set(x.net, { net: x.net, path: [...here.path, x.by], how, nets: [...here.nets, x.net] }); queue.push(x.net); } }
    const l = [...seen.values()]; this.kept.set(from, l); return l;
  }
  private kept = new Map<Net, Step[]>();
  /** The nets that a voltage reaches from here through this one part, and onwards. */
  behind(from: Net, ref: string): Net[] { const seen = new Set<Net>([from]); const queue = this.next(from).filter((x) => x.by.ref === ref).map((x) => x.net); const out: Net[] = []; while (queue.length) { const n = queue.shift()!; if (seen.has(n)) continue; seen.add(n); if (n.kind === 'ground') continue; out.push(n); if (!this.supplies(n).some((s) => s.real)) queue.push(...this.next(n).map((x) => x.net)); } return out; }
  /** The lowest and the highest voltage that a network of known resistors leaves at one place, over every position of its buttons. Undefined when anything in it is not known well enough to calculate. An input takes no current here. */
  private solve(s: Source, from: Net, at: Net): Span | undefined {
    const region = this.spread(at).map((t) => t.net).filter((n) => n.kind !== 'ground'); if (!region.includes(from)) region.push(from); const real = (n: Net) => this.supplies(n).some((x) => x.real);
    // Every place of one network gets its answer from the same calculation.
    const k = `${s.ref}.${s.pin}|${s.v}|${this.nets.indexOf(from)}|${real(at) ? `=${this.nets.indexOf(at)}` : Math.min(...region.filter((n) => !real(n)).map((n) => this.nets.indexOf(n)))}`; if (!this.solved.has(k)) this.solved.set(k, this.network(s, from, region)); return this.solved.get(k)?.get(at);
  }
  private solved = new Map<string, Map<Net, Span> | undefined>();
  /** `low` puts every plain output at 0 V, which is its other state, and notes the currents. There, a branch that nobody can calculate is left out, so that it does not hide the others. */
  private network(s: Source, from: Net, region: Net[], low?: { amps: Map<string, { by: string; nets: [Net, Net]; most: number; open: number }>; at: Map<Net, { most: number; open: number }> }): Map<Net, Span> | undefined {
    if (region.length > 130) return undefined; const hold = new Map<Net, number>(); const wires = new Map<string, { by: string; a: Net; b: Net; ohm: number; button: boolean }>();
    for (const n of region) {
      const real = this.supplies(n).filter((x) => x.real); if (n === from) hold.set(n, s.v); else if (real.length) { if (!low && real.some((x) => !x.sure)) return undefined; hold.set(n, real[0]!.v); } else if (low && n.pins.some((p) => p.info?.role === 'signal' && p.info.dir === 'out')) hold.set(n, 0);
      for (const p of n.pins) {
        const how = passes(p); if (how === 'no') { if (n === from || hold.has(n)) continue; if (p.spec && p.info?.role === 'signal' && p.info.dir !== 'out') continue; if (low || p.spec?.family === 'passive') continue; return undefined; }
        if (how === 'outside' || how === 'unknown') { if (low) continue; return undefined; } const ways = this.netsOf(p.ref).filter((m) => m !== n).map((m) => ({ m, l: m.pins.filter((x) => x.ref === p.ref).map((x) => between(p, x)).filter((x) => x !== 'no') })).filter((x) => x.l.length); if (!ways.length) continue; if (ways.length > 1 || ways.some((x) => x.l.includes('unknown'))) { if (low) continue; return undefined; }
        const ohm = p.spec!.family === 'passive' ? ohms(p) ?? (how === 'full' ? 0.001 : undefined) : how === 'full' ? 0.001 : undefined; if (ohm === undefined || !(ohm > 0)) { if (low) continue; return undefined; } const b = ways[0]!.m; wires.set([p.ref, ...[this.nets.indexOf(n), this.nets.indexOf(b)].sort((x, y) => x - y)].join(), { by: p.ref, a: n, b, ohm, button: opens(p) });
      }
    }
    const free = region.filter((n) => !hold.has(n)); const id = new Map(free.map((n, i) => [n, i])); const all = [...wires.values()]; const buttons = all.filter((w) => w.button); const N = free.length; const few = buttons.length <= (N > 40 ? 1 : 5); if (!few && (!low || buttons.length > 30)) return undefined; const masks = few ? Array.from({ length: 1 << buttons.length }, (_, i) => i) : [0, 2 ** buttons.length - 1]; const out = new Map<Net, Span>([...hold].map(([n, v]) => [n, { lo: v, hi: v }]));
    for (const mask of masks) {
      const m = Array.from({ length: N }, () => new Float64Array(N + 1)); for (let i = 0; i < N; i++) m[i]![i] = 1e-12;
      for (const w of all) { const b = buttons.indexOf(w); if (b >= 0 && !(mask & (1 << b))) continue; const g = 1 / w.ohm; for (const [x, y] of [[w.a, w.b], [w.b, w.a]] as const) { const i = id.get(x); if (i === undefined) continue; m[i]![i]! += g; const k = id.get(y); if (k !== undefined) m[i]![k]! -= g; else m[i]![N]! += g * (y.kind === 'ground' ? 0 : hold.get(y) ?? 0); } }
      for (let c = 0; c < N; c++) { let p = c; for (let i = c + 1; i < N; i++) if (Math.abs(m[i]![c]!) > Math.abs(m[p]![c]!)) p = i; [m[c], m[p]] = [m[p]!, m[c]!]; const d = m[c]![c]!; if (Math.abs(d) < 1e-30) return undefined; for (let i = c + 1; i < N; i++) { const f = m[i]![c]! / d; if (f) for (let k = c; k <= N; k++) m[i]![k]! -= f * m[c]![k]!; } }
      const v = new Float64Array(N); for (let i = N - 1; i >= 0; i--) { let x = m[i]![N]!; for (let k = i + 1; k < N; k++) x -= m[i]![k]! * v[k]!; v[i] = x / m[i]![i]!; } if (low) { const volt = (n: Net) => (n.kind === 'ground' ? 0 : hold.get(n) ?? v[id.get(n)!] ?? 0); const sum = new Map<Net, number>(); for (const w of all) { const b = buttons.indexOf(w); const on = b < 0 || !!(mask & (1 << b)); const i = on ? (volt(w.a) - volt(w.b)) / w.ohm : 0; sum.set(w.a, (sum.get(w.a) ?? 0) + i); sum.set(w.b, (sum.get(w.b) ?? 0) - i); const k = `${w.by}|${this.nets.indexOf(w.a)}|${this.nets.indexOf(w.b)}`; const o = low.amps.get(k); low.amps.set(k, { by: w.by, nets: [w.a, w.b], most: Math.max(o?.most ?? 0, Math.abs(i)), open: mask ? o!.open : Math.abs(i) }); } for (const [n, i] of sum) { const o = low.at.get(n); low.at.set(n, { most: Math.max(o?.most ?? 0, Math.abs(i)), open: mask ? o!.open : Math.abs(i) }); } }
      free.forEach((n, i) => { const o = out.get(n); out.set(n, { lo: Math.min(o?.lo ?? Infinity, v[i]!), hi: Math.max(o?.hi ?? -Infinity, v[i]!) }); });
    }
    return out;
  }
  private current(s: Source, by: string[], wires: string[], amps: number, limit: number, sink: NetPin, owner: string | null): Problem {
    const a = (x: number) => (x < 0.995 ? `${Math.round(x * 1000)} mA` : `${Math.round(x * 100) / 100} A`); return { kind: 'possible', rule: 'output.path', refs: [...new Set([s.ref, ...by, ...(owner ? [owner] : [])])], wires, source: s, sink, title: `A large current flows from ${s.what} through ${by.join(' and ')}`, explain: `It is about ${a(amps)}.${owner ? ` An output of ${owner} is made for ${a(limit)}${limit === 0.1 ? ' at the very most, because nothing about it is on record and hardly any logic output gives more' : ''}.` : ' Nothing on record says that this is wanted.'}`, calc: `${a(amps)} > ${a(limit)}`, action: 'Use a larger resistor, or check that the supply and every part on this path are made for that.' };
  }
  /** Too much current through known resistors: into ground, into another supply or into an output. Undefined when the network cannot be calculated. */
  private currents(s: Source, n: Net, to: Step[]): Problem[] | undefined {
    const low = { amps: new Map<string, { by: string; nets: [Net, Net]; most: number; open: number }>(), at: new Map<Net, { most: number; open: number }>() }; if (!this.network(s, n, to.map((t) => t.net).filter((x) => x.kind !== 'ground'), low)) return undefined; const out: Problem[] = [];
    const wires = (ref: string) => [...new Set(this.netsOf(ref).flatMap((x) => x.connections.filter((c) => c.from.ref === ref || c.to.ref === ref).map((c) => c.id)))]; const drives = (x: Net) => x.pins.find((p) => p.info?.role === 'signal' && p.info.dir !== 'in' && (x === n ? p.ref === s.ref && p.pin === s.pin : p.info.dir === 'out')); const most = (p: NetPin) => { const g = p.spec?.ratings.gpioMaxMa; const v = g && g.basis !== 'unknown' ? g.max ?? g.typ : undefined; return v === undefined ? 0.1 : v / 1000; };
    for (const w of low.amps.values()) { const pin = this.netsOf(w.by).flatMap((x) => x.pins).find((p) => p.ref === w.by)!; if (passes(pin) === 'part' && w.most > 1) { /* What carries the same current belongs to the finding, a switch for example. */ const along = [...low.amps.values()].filter((x) => x.most > w.most * 0.5).map((x) => x.by); out.push(this.current(s, [w.by], [...new Set([w.by, ...along].flatMap(wires))], w.most, 1, pin, null)); } }
    for (const [x, i] of low.at) { if (x.kind === 'ground' || (x === n && !s.signal)) continue; const p = drives(x); if (!p || this.supplies(x).some((q) => q.real)) continue; /* A pin that can be an input is only pulled down by a button. That is how a button is read. */ const amps = p.info!.dir === 'out' ? i.most : i.open; const lim = most(p); const by = [...new Set([...low.amps.values()].filter((w) => w.nets.includes(x)).sort((a, b) => b.most - a.most).map((w) => w.by))].slice(0, 3); if (amps > lim * 1.001 && by.length) out.push(this.current(s, by, by.flatMap(wires), amps, lim, p, p.ref)); }
    return out;
  }
  problems(): Problem[] {
    const out: Problem[] = []; const named = (l: NetPin[]) => [...new Set(l.map((x) => x.ref))];
    for (const n of this.nets) {
      const src = [...this.supplies(n), ...this.drivers(n)]; if (!src.length) continue; const to = this.spread(n); const counted = new Set<Source>(); if (to.some((t) => t.how === 'part')) for (const s of src) if (s.real) { const l = this.currents(s, n, to); if (l) { counted.add(s); out.push(...l); } }
      for (const s of src) for (const t of to) {
        const wires = [...new Set(t.nets.flatMap((x) => x.connections.map((c) => c.id)))]; const through = named(t.path); const way = through.length ? ` through ${through.join(' and ')}` : '';
        // Straight to ground: only what limits the current makes that a circuit.
        if (t.net.kind === 'ground') {
          if (t.path.length && t.how === 'part' && s.real && !s.signal && !counted.has(s)) { const each = [...new Map(t.path.map((p) => [p.ref, p])).values()].map((p) => (opens(p) ? 0 : ohms(p))); const sum = each.every((x) => x !== undefined) && t.path.every((p) => p.spec?.family !== 'led') ? each.reduce<number>((a, x) => a + x!, 0) : 0; if (sum && Math.abs(s.v) / sum > 1) out.push(this.current(s, through, wires, Math.abs(s.v) / sum, 1, t.net.pins[0]!, null)); }
          if (!t.path.length || t.how !== 'full' || !s.real || (s.signal && !n.pins.some((p) => p.ref === s.ref && p.pin === s.pin && p.info?.dir === 'out'))) continue; const press = t.path.some(opens); const sink = t.net.pins.find((p) => p.ref === t.path.at(-1)!.ref) ?? t.net.pins[0]!;
          out.push({ kind: s.signal && press ? 'possible' : 'incompatible', rule: 'output.path', refs: [...new Set([s.ref, ...through])], wires, source: s, sink, title: `${s.what} is shorted to ground${way}`, explain: `Nothing on this path limits the current.${press ? ' It happens as soon as the button is pressed.' : ''}`, action: 'Put a load or a resistor into the path, or remove the connection to ground.' }); continue;
        }
        for (const p of t.net.pins) {
          if (p.ref === s.ref && (s.signal || p.pin === s.pin || (!t.path.length && p.info?.role === 'power-in'))) continue; if (s.bus && p.info?.fns.some((f) => f === 'i2c-sda' || f === 'i2c-scl')) continue; const isOut = p.info?.role === 'signal' && p.info.dir === 'out'; if (isOut && s.signal) continue; const refs = [...new Set([s.ref, ...through, p.ref])];
          if (isOut && s.real && t.how === 'full') { out.push({ kind: 'incompatible', rule: 'output.path', refs, wires, source: s, sink: p, title: `${s.what} works against the output ${p.ref} ${p.pin}${way}`, explain: `${p.ref} ${p.pin} drives this line itself. Whenever it is low, it shorts the supply.`, action: 'Remove one of the two, or put a resistor between them.' }); continue; }
          const l = this.limit(p);
          if (!l) { if (s.v < 0 && s.real && p.info && ['signal', 'power-in'].includes(p.info.role)) out.push({ kind: 'possible', rule: 'voltage.path', refs, wires, source: s, sink: p, title: `${V(s.v)} can reach ${p.ref} ${p.pin}${way}`, explain: `Nothing is on record that allows a voltage below ground at ${p.ref} ${p.pin}.`, action: 'Look for the lowest voltage of this pin in its document.' }); continue; }
          const rest = t.how === 'full' ? undefined : this.solve(s, n, t.net); const wrong = (v: number) => { const below = v < -0.3 && !(l.v < 0) && !(l.low !== undefined && l.low < 0 && v >= l.low); const ratio = l.v < 0 ? (v > 0 ? 9 : v / l.v) : l.v > 0 ? v / l.v : v > 0 ? 9 : 1; return { v, below, ratio, high: l.nominal ? ratio > 1.1 : l.v < 0 ? ratio > 1.0001 : v > l.v * 1.0001 }; };
          // The buttons of a network can bring a pin too high in one position and below ground in another. Both ends of the span count.
          const both = (rest ? [rest.hi, rest.lo] : [s.v]).map(wrong); const { v, below, ratio, high } = both.find((x) => x.high || x.below) ?? both[0]!;
          if (high || below) {
            const sure = s.sure && l.sure && (t.how === 'full' || rest !== undefined) && (below || !l.nominal || ratio > 1.25);
            out.push({ kind: sure ? 'incompatible' : 'possible', rule: 'voltage.path', refs, wires, source: s, sink: p, title: `${V(s.v)} can reach ${p.ref} ${p.pin}${way}`, explain: `${s.what} is at ${V(s.v)}. ${below ? `${p.ref} ${p.pin} is not made for a voltage below ground.` : `${p.ref} ${p.pin} ${l.nominal ? `is made for ${V(l.v)}, and no higher limit is on record` : `takes ${V(l.v)} at most`}.`}${t.how === 'full' ? '' : rest !== undefined ? ` The resistors leave ${V(v)}, which is still too much. An input takes almost no current, so a resistor in front of it takes away almost no voltage.` : ' Whether the parts between them bring the voltage down far enough is not calculated here.'}${s.sure && l.sure ? '' : ' One of the two values is only assumed.'}`, calc: `${V(v)} ${below ? '< 0 V' : `> ${V(l.v)}`}`, action: through.length ? 'Follow the whole path, and bring the voltage down before this pin.' : 'Do not connect them. Use a supply or a level converter that fits.' });
          } else if (!t.path.length && !s.signal && p.info?.role === 'power-in' && l.low !== undefined && s.v < l.low * 0.999) out.push({ kind: 'possible', rule: 'voltage.path', refs, wires, source: s, sink: p, title: `${p.ref} would get less than it needs`, explain: `${s.what} is at ${V(s.v)}, and ${p.ref} needs at least ${V(l.low)}.`, action: 'Feed it from a supply that fits.', calc: `${V(s.v)} < ${V(l.low)}` });
        }
      }
      for (const a of n.pins) if (a.info?.role === 'signal' && a.info.dir === 'out') for (const t of to) if (t.path.length && t.how === 'full') for (const b of t.net.pins) if (b.info?.role === 'signal' && b.info.dir === 'out' && key(a) < key(b)) out.push({ kind: 'possible', rule: 'output.path', refs: [...new Set([a.ref, ...named(t.path), b.ref])], wires: t.nets.flatMap((x) => x.connections.map((c) => c.id)), source: null, sink: b, title: `${named(t.path).join(' and ')} can join the outputs ${a.ref} ${a.pin} and ${b.ref} ${b.pin}`, explain: 'When one output is high and the other low, a large current flows between them.', action: 'Put a resistor between them, or use an input for one of the two.' });
    }
    return out;
  }
  /** What a wire of this net leads to and nobody described. */
  unseen(n: Net): string[] {
    const out = new Set<string>(); if (n.kind === 'ground') return []; for (const t of this.spread(n)) if (t.net.kind !== 'ground') for (const p of t.net.pins) { const how = passes(p); if (how === 'unknown') out.add(`What ${p.ref} does between its pins is not on record.`); if (how === 'outside') out.add(`What is plugged into ${p.ref} is not on record.`); else if (t.path.length && (!p.info || !p.spec || !stated(pinsOf(p.part, this.lookup).basis as Basis))) out.add(`What is behind ${t.path[0]!.ref} is not fully on record.`); }
    for (const p of n.pins) if (passes(p) === 'part' && p.spec?.family === 'passive' && ohms(p) === undefined) out.add(`The value of ${p.ref} is not set.`); return [...out];
  }
}
