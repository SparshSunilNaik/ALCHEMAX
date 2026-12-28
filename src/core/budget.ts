// Power budget. All sums are integer micro-units; every figure keeps track of what it is based on.
import { isController, type Basis, type CatalogPart } from './catalog.ts';
import type { ProjectDoc, ProjectPart, Rail } from './project.ts';
import { add, currentFor, milliamps, mulDiv, power, scale, UnitError, volts, type MicroA, type MicroV, type MicroW, showMa, showV, showW } from './units.ts';
import { loadsOf } from './load.ts';
import { type Doubt, Flow, guess, mayClear, once, passes, stated } from './reach.ts';
import { buildNets, type Lookup, type Net, type NetPin } from './wiring.ts';

export const TOO_LARGE = 'The figures are too large to be added up'; export interface Load { /** Every part that this line stands for, where it is more than one. */ parts?: string[]; ref: string; name: string; qty: number; typ: MicroA | null; peak: MicroA | null; basis: Basis; from: string }
export interface RailBudget {
  rail: Rail; volts: MicroV; loads: Load[];
  /** Totals over the loads whose current is known. */
  typ: MicroA; peak: MicroA; powerTyp: MicroW; powerPeak: MicroW;
  unknown: string[]; /** Only a typical figure is known, so the peak total is too low by an unknown amount. */ typOnly: string[]; /** Among the unknown: parts that hang on this supply by their wires, and whose current is in no sum. A figure for them may be on record. */ missed?: string[]; capacity: MicroA | null; /** What it can deliver is a guess. */ vague?: boolean; /** Values that the sum rests on and that are only a guess. */ guesses: Doubt[]; headroom: MicroA | null;
  /** Heat in the converter that feeds this rail, at typical and peak load. */
  lossTyp: MicroW | null; lossPeak: MicroW | null;
  error?: string;
}

/** Continuous load is kept to this share of a source's rating unless the user has a better number. */
export const DERATE_PCT = 80;
export const DEFAULT_EFFICIENCY_PCT = 85;

/** What one part takes. A figure that somebody or an AI only guessed is added up, and never counts as known. So it can show that a supply is too weak, and it can never show that one is strong enough. */
export function partCurrent(p: ProjectPart, lookup: Lookup): { typ: MicroA | null; peak: MicroA | null; peakKnown: boolean; /** The figure is a guess. */ guess?: boolean; basis: Basis; from: string } {
  if (p.typMa !== undefined || p.peakMa !== undefined) {
    const typ = p.typMa ?? p.peakMa!;
    const peak = p.peakMa ?? p.typMa!;
    return { typ: milliamps(typ), peak: milliamps(peak), peakKnown: p.peakMa !== undefined && stated(p.currentBasis), guess: !stated(p.currentBasis), basis: p.currentBasis, from: 'project part' };
  }
  const r = lookup(p.componentId)?.ratings.supplyMa;
  if (r && r.basis !== 'unknown' && (r.typ !== undefined || r.max !== undefined)) {
    return { typ: milliamps(r.typ ?? r.max!), peak: milliamps(r.max ?? r.typ!), peakKnown: r.max !== undefined && !guess(r.basis), guess: guess(r.basis), basis: r.basis, from: r.note ? `catalogue (${r.note})` : 'catalogue' };
  }
  return { typ: null, peak: null, peakKnown: false, basis: 'unknown', from: 'no figure available' };
}

/** Families that take no current of their own, or whose current is worked out from the circuit. */
const QUIET = ['passive', 'connector', 'mechanical', 'button', 'encoder', 'led', 'power'];
/** Whether this pin takes current from a supply that it is wired to. A motor often has only plain pins, and what nobody has a record of can take anything. */
export function takes(p: NetPin, flow: Flow, lookup: Lookup): boolean {
  if (p.info?.role === 'power-in') return true; if (p.spec?.family === 'connector') return passes(p) === 'outside' && p.info?.role !== 'power-out' && p.info?.role !== 'ground'; if (p.spec && QUIET.includes(p.spec.family)) return false; if (!p.info) return true;
  return p.info.role === 'passive' && !(lookup(p.part.componentId)?.pins ?? p.part.pins ?? []).some((x) => x.role === 'power-in') && !flow.netsOf(p.ref).some((n) => flow.supplies(n).some((s) => s.real && s.ref === p.ref));
}
/** The pins that a net with a supply feeds: on the net itself, through a fuse or a switch, and through a diode or a small resistor. A large resistor leads to a signal and feeds nothing. */
export function eaters(n: Net, flow: Flow, lookup: Lookup): { pin: NetPin; net: Net; path: NetPin[] }[] {
  return flow.spread(n).filter((t) => t.net === n || (t.net.kind !== 'ground' && !flow.supplies(t.net).some((s) => s.real) && soft(t.path, t.how))).flatMap((t) => t.net.pins.filter((p) => takes(p, flow, lookup) && !(t.how !== 'full' && p.info?.role !== 'power-in')).map((pin) => ({ pin, net: t.net, path: t.path })));
}
const soft = (path: NetPin[], how: string) => how === 'full' || (!path.some((p) => p.spec?.family === 'led') && path.reduce((sum, p) => sum + (passes(p) === 'part' ? (p.part.ohms ?? p.spec?.ratings.resistanceOhm?.typ ?? 0) / Math.max(1, p.part.qty) : 0), 0) <= 1000);
/** What a part gives to lights and resistors through its signal pins, in milliamps. It comes out of the supply of the part. The figure in a datasheet is usually without it, and when it is not, the sum is a little too high and never too low. */
export function given(ref: string, flow: Flow): { ma: number; refs: string[]; guesses: Doubt[] } { let ma = 0; const refs = new Set<string>(); const guesses: Doubt[] = []; for (const l of loadsOf(flow).pins.values()) if (l.pin.ref === ref && l.gives > 1e-6) { ma += l.gives * 1000; guesses.push(...l.doubts); for (const r of l.refs) refs.add(r); } return { ma, refs: [...refs], guesses: once(guesses) }; }
/** Motors and the like at the outputs of a driver. What they take comes through the driver, and no record says how much of it. */
export function driven(ref: string, flow: Flow, lookup: Lookup): string[] {
  const out = new Set<string>(); for (const n of flow.netsOf(ref)) { if (n.kind === 'ground' || flow.supplies(n).some((s) => s.real) || !n.pins.some((p) => p.ref === ref && p.info && p.info.role !== 'power-in')) continue; for (const p of n.pins) if (p.ref !== ref && p.spec && ['motor', 'fan'].includes(p.spec.family) && p.info?.role === 'passive' && takes(p, flow, lookup)) out.add(p.ref); } return [...out];
}
/** A converter that switches takes less current than it gives when it steps down, and more when it steps up. The share that comes out of it, or null for one that passes all of the current on. */
/** Whether a converter can make more than it gets. Only its name says so. */
export const onlyUp = (name: string, spec: ReturnType<Lookup>): boolean => stepsUp(name, spec) && !/buck|\bsepic\b|down/i.test(`${spec?.name ?? ''} ${name}`);
export const stepsUp = (name: string, spec: ReturnType<Lookup>): boolean => /boost(?!ed)|\bstep[- ]?up\b|\bsepic\b/i.test(`${spec?.name ?? ''} ${name}`);
/** What the words on record say about how a regulator works. Its name counts first. In a summary the first word counts, because the second one is what it is compared with. */
const SAYS = /(\bldo\b|\blinear\b(?! tech))|(buck|boost(?!ed)|\bsepic\b|\bsmps\b|\bswitching\b(?! (?:noise|ripple|frequenc|losses|spikes))|\bswitch(?:ed)?[- ]?mode\b|\b(?:non[- ]?)?synchronous (?:rectif\w*|buck|boost|step|dc|converters?|switch\w*|regulators?)\b)|(\bstep[- ]?(?:down|up)\b|\bdc ?[-\/]? ?dc\b|\blow[- ]?drop\w*)/gi;
/** "Non-switching", "without the noise of a switching regulator", "a replacement for linear regulators": what stands behind such a word is something else. */
const UNLIKE = /\b(?:(?:non|not|no|never)[- ](?:an? )?|(?:without|unlike|instead of|than|replac\w*(?: for)?|drop-?in|alternative|substitute|compatible with|fed (?:by|from)|works? with|follows|runs? (?:from|on)|compared (?:to|with)|quieter|free (?:of|from)|output of|noise of)\b[^.;]{0,40}|(?:behind|after|before|for) (?:[\w-]+ ){0,2})$/i;
const INSTEAD = /^(?: (?:voltage )?regulators?)? (?:replacements?|alternatives?|substitutes?)\b/i;
/** "Step-down" and "DC-DC" stand on linear modules as well, so they only count when nothing better is said. */
type Kind = 'linear' | 'switching'; const kindIn = (t: string, weak: boolean): Kind | null => { for (const m of t.matchAll(SAYS)) if (!UNLIKE.test(weak ? t.slice(0, m.index).replace(/^.*,/s, '') : t.slice(0, m.index)) && !INSTEAD.test(t.slice(m.index + m[0].length)) && !!m[3] === weak) return m[1] || /^low/i.test(m[0]) ? 'linear' : 'switching'; return null; };
const kindOf = (name: string, spec: ReturnType<Lookup>): Kind | null => { const l = [name, spec?.name ?? '', spec?.family === 'regulator' ? spec.summary : '']; for (const weak of [false, true]) for (const t of l) { const k = kindIn(t, weak); if (k) return k; } return null; };
/** "Step-down module, low dropout": the words speak for both, and nothing better is on record. */
export const unclear = (name: string, spec: ReturnType<Lookup>): boolean => { const eff = spec?.ratings.efficiencyPct; if (spec?.family !== 'regulator' || eff && eff.basis !== 'unknown') return false; /* The words of the list are taken for it, as long as they are the careful ones. */ const l = [name, spec.name, spec.summary]; if (l.some((t) => kindIn(t, false))) return false; const all = l.flatMap((t) => [...t.matchAll(SAYS)].filter((m) => m[3] && !UNLIKE.test(t.slice(0, m.index))).map((m) => /^low/i.test(m[3]!))); return all.includes(true) && all.includes(false); };
const toldLinear = (doc: ProjectDoc, ref: string): boolean => { const l = doc.rails.filter((r) => r.partRef === ref && r.conversion !== 'none'); return l.length > 0 && l.every((r) => r.conversion === 'linear'); };
export const isLinear = (name: string, spec: ReturnType<Lookup>): boolean => spec?.family === 'regulator' && share(name, spec) === null && kindOf(name, spec) === 'linear';
/** A supply in the list that names no part: a linear regulator of the design that makes this voltage and stands at no other supply may well be the one. */
const nameless = (r: Rail, doc: ProjectDoc, lookup: Lookup): ProjectPart | undefined => { const l = doc.parts.filter((p) => { const s = lookup(p.componentId); return p.status !== 'rejected' && s?.family === 'regulator' && !doc.rails.some((x) => x.partRef === p.ref) && s.pins.some((q) => q.role === 'power-out' && (q.volts === undefined || q.volts === null || Math.abs(Number(q.volts) - Number(r.volts)) < 0.05)); }); return l.length && l.every((p) => isLinear(p.name, lookup(p.componentId))) ? l[0] : undefined; };
/** How a supply is made. The list says it, except where the records of the part exclude that. */
export const madeHow = (r: Rail, doc: ProjectDoc, lookup: Lookup): Rail['conversion'] => { const p = doc.parts.find((x) => x.ref === r.partRef) ?? (r.partRef || r.source !== 'regulator' ? undefined : nameless(r, doc, lookup)); const spec = lookup(p?.componentId); if (r.conversion === 'switching') return p && isLinear(p.name, spec) ? 'linear' : r.conversion; /* No linear regulator makes more than it gets. */ const from = r.source === 'regulator' ? doc.rails.find((x) => x.id === r.inputRailId) : undefined; return r.conversion === 'linear' && from && r.volts > from.volts && p && share(p.name, spec) !== null ? 'switching' : r.conversion; };
/** What is only a guess in everything that hangs on this net without a supply of its own in between. */
const weakAt = (f: Flow, n: Net): Doubt[] => f.doubts(new Set(f.spread(n).filter((t) => t.net.kind !== 'ground').flatMap((t) => t.net.pins.filter((p) => passes(p) === 'part').map((p) => p.ref))));
/** Lights that nothing limits. What they take is no figure to add up. */
/** What the lights on a supply take. With a resistor in front of them the current was calculated, and it counts however high it is. Where next to nothing stands in the way the figure means nothing, and it stays open. */
const settle = (f: Flow, n: Net, d: { amps: number; refs: string[]; open: string[] }, skip?: Set<string>): void => { const l = loadsOf(f); const all = l.supplies.get(n); const lamps = (all?.refs ?? []).filter((r) => l.leds.has(r)); const wild = lamps.filter((r) => l.leds.get(r)!.bare); if (wild.length) { d.amps = 0; d.open.push(...wild); return; } /* An output that sets a current is known only to the calculation of the whole circuit. */ if (all?.sets && !all.open.length && !all.refs.some((r) => skip?.has(r))) { d.amps = all.amps; d.refs = [...all.refs]; d.open = []; return; } const back = d.open.filter((r) => lamps.includes(r)); if (!all || !back.length || all.open.length || d.open.length > back.length || back.some((r) => l.leds.get(r)!.open.length || l.leds.get(r)!.rough)) return; d.amps = Math.max(d.amps, all.amps); d.refs = [...new Set([...d.refs, ...all.refs])]; d.open = []; };
export function share(name: string, spec: ReturnType<Lookup>): number | null { const eff = spec?.ratings.efficiencyPct; const known = !!eff && eff.basis !== 'unknown'; return known || kindOf(name, spec) === 'switching' ? Math.max(1, (known ? eff.typ ?? eff.min : undefined) ?? DEFAULT_EFFICIENCY_PCT) / 100 : null; }

/** The share of the energy that a converter hands on, or null for one that burns the difference. The list counts as well: somebody who enters "linear" is believed, because a linear one takes more and gets hotter. Only an efficiency on record says otherwise. */
export const works = (ref: string, doc: ProjectDoc, lookup: Lookup): number | null => { const p = doc.parts.find((x) => x.ref === ref); const spec = lookup(p?.componentId); const eff = spec?.ratings.efficiencyPct; return toldLinear(doc, ref) && !(eff && eff.basis !== 'unknown') ? null : share(p?.name ?? '', spec); };
/** The efficiency of a converter, where it is only a guess. The built-in value for one without a record is a guess as well. */
export const lossy = (ref: string, doc: ProjectDoc, lookup: Lookup, rail?: Rail): Doubt[] => { const eff = lookup(doc.parts.find((x) => x.ref === ref)?.componentId)?.ratings.efficiencyPct; const basis = rail ? efficiency(rail, lookup, doc).basis : eff && eff.basis !== 'unknown' && (eff.typ ?? eff.min) !== undefined ? eff.basis : 'assumption'; return guess(basis) ? [{ what: 'The efficiency', who: ref, ref }] : []; };
/** What a part hands on. A regulator takes the current of everything behind its output from its own supply, and so does a board with a supply pin. In milliamps at `vin`. `seen` holds the parts that are counted already. */
export interface Behind { typ: number; peak: number; refs: string[]; unknown: string[]; typOnly: string[]; guesses: Doubt[] }
export function behind(ref: string, vin: number, doc: ProjectDoc, lookup: Lookup, flow: Flow, seen: Set<string>, skip: (p: ProjectPart) => boolean = () => false, /** Only what hangs on its signal pins. */ signals = false): Behind {
  const out: Behind = { typ: 0, peak: 0, refs: [], unknown: [], typOnly: [], guesses: [] }; const part = doc.parts.find((p) => p.ref === ref); const spec = lookup(part?.componentId); const makes = signals ? [] : flow.netsOf(ref).filter((n) => n.kind !== 'ground' && flow.supplies(n).find((s) => s.real)?.ref === ref); /* A supply pin that hangs on a signal pin of this part. */ const lends = flow.netsOf(ref).filter((n) => n.kind !== 'ground' && !makes.includes(n) && n.pins.some((p) => p.ref === ref && p.info?.role === 'signal' && p.info.dir !== 'in') && !flow.spread(n).some((t) => t.how === 'full' && flow.supplies(t.net).some((s) => s.real)) && eaters(n, flow, lookup).some((e) => e.pin.info?.role === 'power-in' && e.pin.ref !== ref)); const own = [...makes, ...lends]; if (!part || !own.length) return out;
  const told = doc.rails.find((r) => r.partRef === ref && madeHow(r, doc, lookup) === 'switching'); const part2 = told ? efficiency(told, lookup, doc).pct / 100 : works(ref, doc, lookup); const pct = part2 ?? DEFAULT_EFFICIENCY_PCT / 100;
  if (!toldLinear(doc, ref) && unclear(part.name, spec)) out.unknown.push(ref);
  for (const n of own) {
    const v = Math.abs(flow.supplies(n).find((s) => s.real)?.v ?? vin); const times = part2 !== null || v > Math.abs(vin) * 1.05 ? v / Math.max(0.1, Math.abs(vin)) / pct : 1; let [typ, peak] = [0, 0];
    { for (const { pin: p } of eaters(n, flow, lookup)) {
      if (seen.has(p.ref) || skip(p.part) || (lends.includes(n) && p.info?.role !== 'power-in')) continue; seen.add(p.ref); out.refs.push(p.ref); const g = given(p.ref, flow); out.guesses.push(...g.guesses); typ += g.ma; peak += g.ma; out.unknown.push(...driven(p.ref, flow, lookup).filter((r) => !seen.has(r))); const c = partCurrent(p.part, lookup); if (c.typ === null) out.unknown.push(p.ref); else { if (!c.peakKnown) out.typOnly.push(p.ref); typ += (c.typ / 1000) * p.part.qty; peak += (c.peak! / 1000) * p.part.qty; }
      const far = behind(p.ref, v, doc, lookup, flow, seen, skip); typ += far.typ; peak += far.peak; out.refs.push(...far.refs); out.unknown.push(...far.unknown); out.typOnly.push(...far.typOnly); out.guesses.push(...far.guesses);
    } }
    if (lends.includes(n)) { out.typ += typ; out.peak += peak; continue; } const d = flow.drain(n, flow.supplies(n).find((s) => s.real)!.v, new Set(), new Set(makes)); settle(flow, n, d); if (d.amps >= 0.0005) { typ += d.amps * 1000; peak += d.amps * 1000; out.refs.push(...d.refs); } out.unknown.push(...d.open); if (d.amps > 1e-6) out.guesses.push(...weakAt(flow, n)); if (times !== 1 && typ + peak > 0) out.guesses.push(...lossy(ref, doc, lookup, told)); out.typ += typ * times; out.peak += peak * times;
  }
  return out;
}

export function railBudgets(doc: ProjectDoc, lookup: Lookup): RailBudget[] {
  const done = new Map<string, RailBudget>();
  const visiting = new Set<string>();
  const byId = new Map(doc.rails.map((r) => [r.id, r]));
  // Resistors and lights that hang straight on a supply. Nobody lists them as consumers, so they are found through the wires.
  let flow: Flow | null = null; const alive = new Set(doc.parts.filter((p) => p.status !== 'rejected').map((p) => p.ref)); 
  const wiring = () => (flow ??= new Flow(doc, lookup, buildNets({ ...doc, connections: doc.connections.filter((c) => alive.has(c.from.ref) && alive.has(c.to.ref)) }, lookup)));
  const found = new Map<string, ProjectPart[]>(); const wired = (rail: Rail): ProjectPart[] => { let l = found.get(rail.id); if (!l) found.set(rail.id, (l = find(rail))); return l; };
  /** For a supply that names no part. A converter that makes the same voltage out of another one is not where it comes from, as long as something else can be. */
  const origin = (ref: string, v: number): boolean => { const f = wiring(); const fed = (r: string) => f.netsOf(r).some((n) => n.pins.some((p) => p.ref === r && p.info?.role === 'power-in')); return !fed(ref) || !f.nets.some((n) => f.supplies(n).some((s) => s.real && s.ref !== ref && Math.abs(s.v - v) <= Math.abs(v) * 0.05 && !fed(s.ref))); };
  const find = (rail: Rail): ProjectPart[] => {
    if (!doc.connections.length) return []; const v = Number(rail.volts); const same = (x: number) => Math.abs(x - v) <= Math.abs(v) * 0.05; const only = doc.rails.filter((r) => same(Number(r.volts))).length === 1; const makes = new Set(doc.rails.flatMap((r) => (r.partRef ? [r.partRef] : [])));
    return doc.parts.filter((p) => { if (!alive.has(p.ref) || p.railId === rail.id || rail.partRef === p.ref || passed(rail, p.ref)) return false; const f = wiring(); const mine = f.netsOf(p.ref).filter((n) => n.kind !== 'ground' && n.pins.some((x) => x.ref === p.ref && takes(x, f, lookup))).map((n) => { const l = f.fedBy(n); /* Behind a diode or a small resistor it takes its current from there all the same. */ return l.some((s) => s.real) || !n.pins.some((x) => x.ref === p.ref && x.info?.role === 'power-in') ? l : f.spread(n).filter((t) => t.path.length && t.net.kind !== 'ground' && soft(t.path, t.how)).flatMap((t) => f.supplies(t.net).filter((s) => s.real)); }); if (!mine.some((l) => l.some((s) => s.real && same(s.v) && s.ref !== p.ref && (rail.partRef ? s.ref === rail.partRef : rail.source === 'external' && only && !makes.has(s.ref) && origin(s.ref, v))))) return false;
      /* Assigned to another supply: it counts here when no wire leads there. What its own supply passes on is in the sum already. */ /* The 5 V pin of a board only passes on what the board itself gets, so what hangs there belongs to the supply of the board. */ const r = p.railId ? byId.get(p.railId) : undefined; /* Wired here and assigned to a supply that is made from this one: the wire decides, and it counts for both. */ return !r || (!(below(rail, r) && v > 3.6 && isController(lookup(doc.parts.find((x) => x.ref === rail.partRef)?.componentId))) && !mine.some((l) => l.some((s) => s.real && (r.partRef ? s.ref === r.partRef : !makes.has(s.ref)) && Math.abs(s.v - Number(r.volts)) <= Math.abs(s.v) * 0.05))); });
  };
  const below = (r: Rail, top: Rail): boolean => { const seen = new Set<string>(); for (let x: Rail | undefined = r; x && !seen.has(x.id); x = x.source === 'regulator' && x.inputRailId ? byId.get(x.inputRailId) : undefined) { seen.add(x.id); if (x.id === top.id) return true; } return false; };
  /** This part makes another supply out of this one, and the design says so. Its load comes through that supply. */
  const passed = (rail: Rail, ref: string) => doc.rails.some((q) => q.partRef === ref && q.source === 'regulator' && q.inputRailId === rail.id);
  /** One output of a part with several of them is fed from somewhere else, and the wires do not deny it. */
  const elsewhere = (q: Rail, ref: string, some: boolean): boolean => { const from = some && q.source === 'regulator' && q.inputRailId ? byId.get(q.inputRailId) : undefined; if (!from) return false; if (!from.partRef || !doc.connections.length) return true; const f = wiring(); return f.netsOf(ref).some((n) => n.kind !== 'ground' && n.pins.some((p) => p.ref === ref && p.info?.role === 'power-in') && f.fedBy(n).some((s) => s.real && s.ref === from.partRef)); };
  /** This part makes another supply, and nobody wrote down that it takes the current for it from here. */
  const hidden = (rail: Rail, ref: string) => rail.partRef !== ref && doc.rails.some((q) => q.id !== rail.id && q.partRef === ref && !(q.source === 'regulator' && q.inputRailId === rail.id) && !elsewhere(q, ref, passed(rail, ref)) && !below(rail, q) && (doc.parts.some((p) => alive.has(p.ref) && p.ref !== ref && p.railId === q.id) || wired(q).length > 0 || direct(q).length > 0 || doc.rails.some((x) => x.id !== rail.id && x.source === 'regulator' && x.inputRailId === q.id && !below(rail, x))));
  const direct = (rail: Rail) => {
    const plain = doc.parts.some((p) => alive.has(p.ref) && ['passive', 'led', 'button'].includes(lookup(p.componentId)?.family ?? '')); if (!plain || !doc.connections.length) return []; const flow = wiring(); const v = Number(rail.volts); const same = (x: number) => Math.abs(x - v) <= Math.abs(v) * 0.05; const only = doc.rails.filter((r) => same(Number(r.volts))).length === 1;
    const own = new Set(flow.nets.filter((n) => { if (n.kind === 'ground') return false; return flow!.supplies(n).some((s) => same(s.v) && (s.real ? s.ref === rail.partRef || (!rail.partRef && rail.source === 'external' && only && !doc.rails.some((r) => r.partRef === s.ref) && origin(s.ref, v)) : doc.parts.find((p) => p.ref === s.ref)?.railId === rail.id && /* Behind a button or a fuse it is the same supply, and the sum has it already. */ !flow!.spread(n).some((t) => t.net !== n && t.how === 'full' && flow!.supplies(t.net).some((q) => q.real && (rail.partRef ? q.ref === rail.partRef : same(q.v)))) && !flow!.supplies(n).some((q) => q.real && q.ref !== rail.partRef && rail.source === 'regulator'))); })); /* Two supplies of one voltage without a part that makes them: nobody can say which of them carries this. */ const vague = rail.source === 'external' && !rail.partRef && !only ? flow.nets.filter((n) => n.kind !== 'ground' && !own.has(n) && flow!.supplies(n).some((s) => s.real && same(s.v) && !doc.rails.some((r) => r.partRef === s.ref))) : []; for (const n of vague) { const d = flow.drain(n, v, new Set(), new Set(vague)); if (d.refs.length || d.open.length) return [{ amps: 0, refs: [], open: [...new Set([...d.refs, ...d.open])], weak: [] as Doubt[] }]; }
    /* All of them are at the voltage of this supply, so each one adds only what hangs on it itself. */ return [...own].flatMap((n) => { const listed = new Set(doc.parts.filter((p) => alive.has(p.ref) && p.railId === rail.id && partCurrent(p, lookup).typ !== null).map((p) => p.ref)); const d = flow!.drain(n, v, listed, own); settle(flow!, n, d, listed); const weak = d.amps > 1e-6 ? weakAt(flow!, n) : []; return d.amps >= 0.0005 || d.open.length || weak.length ? [{ ...d, weak }] : []; });
  };

  const sums = new Map<string, { counted: Set<string>; gave: Set<string> }>();
  /** A second look that knows nothing about how the sum was made. It walks from the supply along the wires, through every part that takes current from it, and names what it meets and what is not in the sum. A gap may never be called "fits". */
  const missed = (rail: Rail, near: string[], counted: Set<string>, gave: Set<string>): string[] => {
    const f = wiring(); const v = Number(rail.volts); const same = (x: number | undefined) => x === undefined || Math.abs(x - v) <= Math.abs(v) * 0.05; const has = (n: Net, s: { ref: string; pin: string }) => n.pins.some((p) => p.ref === s.ref && p.pin === s.pin); const makers = new Set(doc.rails.flatMap((r) => (r.partRef ? [r.partRef] : []))); const out = new Set<string>(); const nets = new Set<Net>();
    if (rail.partRef) for (const n of f.netsOf(rail.partRef)) { if (n.kind !== 'ground' && n.pins.some((p) => p.ref === rail.partRef && p.info?.role === 'power-out' && same(p.info.volts))) nets.add(n); }
    else for (const ref of near) for (const n of f.netsOf(ref)) { if (n.kind === 'ground' || !n.pins.some((x) => x.ref === ref && x.info?.role === 'power-in')) continue; const real = f.fedBy(n).filter((s) => s.real); if (!real.length && f.supplies(n).length) nets.add(n); for (const s of real) if (same(s.v) && !makers.has(s.ref)) for (const m of f.nets) if (has(m, s)) nets.add(m); }
    const nets0 = new Set(nets); const queue = [...nets]; const entered = new Set<string>();
    while (queue.length) {
      const n = queue.shift()!; const s = loadsOf(f).supplies.get(n); if (s && s.amps >= 0.0005 && s.refs.length && !s.refs.some((r) => counted.has(r))) for (const r of s.refs) out.add(r); /* A light or a resistor without a value takes something as well. */ if (s && !nets0.has(n)) for (const r of s.open) if (alive.has(r) && !counted.has(r)) out.add(r);
      for (const t of f.spread(n)) { if (t.net !== n && (t.net.kind === 'ground' || !soft(t.path, t.how) || (!nets.has(t.net) && f.supplies(t.net).some((x) => x.real)))) continue;
        for (const p of t.net.pins) { if (p.ref === rail.partRef || entered.has(p.ref) || !alive.has(p.ref) || !takes(p, f, lookup) || (p.spec?.family === 'sensor' && p.info?.role === 'passive' && partCurrent(p.part, lookup).typ === null)) continue; entered.add(p.ref);
          /* A part that somebody assigned to another supply in the list is that one's business, as long as that one says where it comes from. */ const q0 = p.part.railId && p.part.railId !== rail.id ? byId.get(p.part.railId) : undefined; const told = !!q0 && (!!q0.partRef || below(q0, rail)); if (!counted.has(p.ref) && !told) out.add(p.ref); for (const m of f.netsOf(p.ref)) if (m.kind !== 'ground' && !f.supplies(m).some((x) => x.real) && m.pins.some((q) => q.ref === p.ref && q.info?.role === 'signal' && q.info.dir !== 'in')) for (const t1 of f.spread(m)) for (const q of t1.net.pins) { if (q.spec?.family !== 'led' || t1.net.kind === 'ground' || counted.has(q.ref)) continue; const o = loadsOf(f).leds.get(q.ref); if (o ? o.open.length : !q.spec.ratings.forwardV) out.add(q.ref); } if (!gave.has(p.ref) && !told) { const g = given(p.ref, f); if (g.ma >= 0.5) for (const r of g.refs) out.add(r); }
          if (!p.info || p.info.role === 'passive') continue; for (const m of f.netsOf(p.ref)) if (m.kind !== 'ground' && !nets.has(m) && m !== t.net && m.pins.some((q) => q.ref === p.ref && (q.info?.role === 'power-out' || q.info?.role === 'passive' || (q.info?.role === 'signal' && q.info.dir !== 'in'))) && !f.supplies(m).some((x) => x.real && x.ref !== p.ref)) { nets.add(m); queue.push(m); } } }
    }
    return [...out];
  };

  /** Figures that no real supply has. They are an error in the design and no reason to stop. */
  const visit = (rail: Rail): RailBudget => { try { return sum(rail); } catch (e) { if (!(e instanceof UnitError)) throw e; visiting.delete(rail.id); const b: RailBudget = { rail, volts: volts(Math.max(-1e6, Math.min(1e6, Number(rail.volts)))), loads: [], typ: 0 as MicroA, peak: 0 as MicroA, powerTyp: 0 as MicroW, powerPeak: 0 as MicroW, unknown: [], typOnly: [], guesses: [], capacity: null, headroom: null, lossTyp: null, lossPeak: null, error: TOO_LARGE }; done.set(rail.id, b); return b; } };
  const sum = (rail: Rail): RailBudget => {
    const hit = done.get(rail.id);
    if (hit) return hit;
    const v = volts(rail.volts);
    const b: RailBudget = { rail, volts: v, loads: [], typ: 0 as MicroA, peak: 0 as MicroA, powerTyp: 0 as MicroW, powerPeak: 0 as MicroW, unknown: [], typOnly: [], guesses: [], capacity: null, headroom: null, lossTyp: null, lossPeak: null };
    if (visiting.has(rail.id)) { b.error = 'Rails feed each other in a loop'; return b; }
    visiting.add(rail.id);
    for (const p of doc.parts) {
      if (p.railId !== rail.id || p.status === 'rejected') continue; /* It is wired behind a supply that is made from this one, and comes back with the sum of that one. */ if (doc.rails.some((q) => q.id !== rail.id && below(q, rail) && wired(q).some((x) => x.ref === p.ref))) continue;
      const c = partCurrent(p, lookup);
      if (c.typ === null) b.unknown.push(p.ref); else if (!c.peakKnown) b.typOnly.push(p.ref);
      b.loads.push({ ref: p.ref, name: p.name, qty: p.qty, typ: c.typ === null ? null : scale(c.typ, p.qty), peak: c.peak === null ? null : scale(c.peak, p.qty), basis: c.basis, from: c.from });
    }
    /* The part that makes another supply out of this one needs something for itself as well, and what its pins give away comes from here too. */ const makers = new Set<string>();
    for (const child of doc.rails) { if (child.source !== 'regulator' || child.inputRailId !== rail.id || !child.partRef) continue; const maker = doc.parts.find((p) => p.ref === child.partRef && alive.has(p.ref) && !p.railId); if (!maker || makers.has(maker.ref) || b.loads.some((l) => l.ref === maker.ref)) continue; makers.add(maker.ref); const c = partCurrent(maker, lookup); if (c.typ !== null) { if (!c.peakKnown) b.typOnly.push(maker.ref); b.loads.push({ ref: maker.ref, name: maker.name, qty: maker.qty, typ: scale(c.typ, maker.qty), peak: scale(c.peak!, maker.qty), basis: c.basis, from: c.from }); } else if (lookup(maker.componentId)?.family !== 'regulator') b.unknown.push(maker.ref); }
    // Parts that are wired to this supply and that nobody assigned to it. They take their current all the same.
    for (const p of wired(rail)) { const c = partCurrent(p, lookup); if (c.typ === null) b.unknown.push(p.ref); else if (!c.peakKnown) b.typOnly.push(p.ref); b.loads.push({ ref: p.ref, name: p.name, qty: p.qty, typ: c.typ === null ? null : scale(c.typ, p.qty), peak: c.peak === null ? null : scale(c.peak, p.qty), basis: c.basis, from: `${c.from}, found through the wiring` }); }
    const veiled = [...new Set([...b.loads.map((l) => l.ref), ...makers])].filter((ref) => hidden(rail, ref)); /* A part that is assigned here and hangs behind a converter to a higher voltage takes more from here than its own current. */ if (doc.connections.length) for (const l of b.loads) { const p = doc.parts.find((x) => x.ref === l.ref); if (p?.railId !== rail.id || veiled.includes(l.ref)) continue; const f = wiring(); const fed = f.netsOf(l.ref).filter((n) => n.kind !== 'ground' && n.pins.some((q) => q.ref === l.ref && q.info?.role === 'power-in')).flatMap((n) => f.fedBy(n).filter((q) => q.real && q.v !== undefined).map((q) => q.v!)); if (fed.length && fed.every((x) => x > Number(rail.volts) * 1.05)) veiled.push(l.ref); } b.missed = veiled; b.unknown.push(...veiled);
    /* Nobody can tell how these work, and a linear one takes far more from here. */ for (const ref of new Set([...b.loads.map((l) => l.ref), ...makers, ...doc.rails.filter((c) => c.source === 'regulator' && c.inputRailId === rail.id && c.partRef).map((c) => c.partRef!), ...wired(rail).map((p) => p.ref)])) { const p = doc.parts.find((x) => x.ref === ref); if (p && !toldLinear(doc, ref) && unclear(p.name, lookup(p.componentId))) b.unknown.push(ref); }
    // What these parts hand on to others, where no supply in the list describes it.
    const near = [...new Set([...b.loads.map((l) => l.ref), ...makers])]; const counted = new Set(near); if (rail.partRef) counted.add(rail.partRef); const gave = new Set(near); if (doc.connections.length) for (const l of near.map((ref) => ({ ref }))) {
      const far = behind(l.ref, Number(rail.volts), doc, lookup, wiring(), counted, (p) => { if (!alive.has(p.ref)) return true; const q = p.railId ? byId.get(p.railId) : undefined; return !!q && q.id !== rail.id && below(q, rail); }, /* What it makes for a supply in the list comes back with the sum of that one. */ doc.rails.some((q) => q.id !== rail.id && q.partRef === l.ref)); b.unknown.push(...far.unknown); b.typOnly.push(...far.typOnly); b.guesses.push(...far.guesses); for (const r of far.refs) { counted.add(r); gave.add(r); }
      if (far.peak >= 0.5) b.loads.push({ parts: far.refs, ref: far.refs[0] ?? l.ref, name: `${far.refs.slice(0, 4).join(', ')}, through ${l.ref}`, qty: 1, typ: milliamps(Math.round(far.typ * 1000) / 1000), peak: milliamps(Math.round(far.peak * 1000) / 1000), basis: resting(far.guesses), from: `found through the wiring, behind ${l.ref}` });
    }
    // What these parts give away through their signal pins, and what hangs on the outputs of a driver.
    if (doc.connections.length) for (const l of near.map((ref) => ({ ref }))) { const g = given(l.ref, wiring()); b.guesses.push(...g.guesses); if (g.ma >= 0.5) { const i = milliamps(Math.round(g.ma * 1000) / 1000); b.loads.push({ parts: g.refs, ref: g.refs[0] ?? l.ref, name: `${g.refs.slice(0, 4).join(', ')}, from pins of ${l.ref}`, qty: 1, typ: i, peak: i, basis: resting(g.guesses), from: `worked out from the wiring at the pins of ${l.ref}` }); } b.unknown.push(...driven(l.ref, wiring(), lookup).filter((r) => { const p = doc.parts.find((x) => x.ref === r); return alive.has(r) && !(p?.railId && byId.has(p.railId)) && !b.loads.some((x) => x.ref === r); })); for (const r of g.refs) counted.add(r); }
    for (const d of direct(rail)) { const weak = [...d.weak, ...(d.amps >= 0.0005 && guess(rail.basis) ? [voltageOf(rail)] : [])]; b.guesses.push(...weak); for (const r of d.refs) counted.add(r); if (d.amps) { const i = milliamps(Math.round(d.amps * 1e6) / 1000); b.loads.push({ parts: d.refs, ref: d.refs[0] ?? 'R', name: `${d.refs.slice(0, 4).join(', ') || 'Resistors'}, straight on the supply`, qty: 1, typ: i, peak: i, basis: resting(weak), from: 'worked out from the wiring: voltage divided by resistance' }); } b.unknown.push(...d.open); }
    // Loads on downstream rails appear here, reflected through their converter.
    for (const child of doc.rails) {
      if (child.source !== 'regulator' || child.inputRailId !== rail.id) continue;
      const cb = visit(child);
      if (cb.error) { b.error = cb.error; continue; }
      b.unknown.push(...cb.unknown); b.typOnly.push(...cb.typOnly); const turned = madeHow(child, doc, lookup) === 'switching' || (child.conversion === 'none' && cb.volts > v); const weak = [...cb.guesses, ...(turned && cb.peak > 0 ? [...lossy(child.partRef ?? child.name, doc, lookup, child), ...[rail, child].filter((r) => guess(r.basis) || /* The pin that makes it names this voltage, and nobody stands behind the pin list. */ (r.partRef && ((m) => !!m && guess(m.pinsBasis) && m.pins.some((x) => x.role === 'power-out' && x.volts !== undefined))(lookup(doc.parts.find((x) => x.ref === r.partRef)?.componentId)))).map(voltageOf)] : [])]; b.guesses.push(...weak);
      const below2 = sums.get(child.id); if (below2) { for (const r of below2.counted) counted.add(r); for (const r of below2.gave) gave.add(r); }
      const reflect = (i: MicroA): MicroA => {
        if (madeHow(child, doc, lookup) !== 'switching' && !(child.conversion === 'none' && cb.volts > v)) return i; // a linear regulator passes its load current straight through, and only a converter that switches can step up
        const eff = Math.round((efficiency(child, lookup, doc).pct) * 100);
        const pout = power(cb.volts, i);
        return v === 0 ? (0 as MicroA) : currentFor(mulDiv(pout, 10_000, eff) as MicroW, v);
      };
      b.loads.push({ ref: child.partRef ?? child.id, name: `${child.name} rail`, qty: 1, typ: reflect(cb.typ), peak: reflect(cb.peak), basis: resting(weak), from: madeHow(child, doc, lookup) === 'switching' || (child.conversion === 'none' && cb.volts > v) ? `converted at ${efficiency(child, lookup, doc).pct} %` : 'passes through' });
    }
    /* The same sum once more, only from the wires. When they ask for more than the list, the list is not the whole truth. */ const byWire = new Set<string>(); if (rail.partRef && doc.connections.length && !b.error) { const f = wiring(); const known = new Set([rail.partRef]); let peak = 0; for (const n of f.netsOf(rail.partRef).filter((n) => n.kind !== 'ground' && f.supplies(n).some((s) => s.real && s.ref === rail.partRef && Math.abs(Math.abs(s.v) - Math.abs(Number(rail.volts))) < 0.05))) for (const { pin: p } of eaters(n, f, lookup)) { if (known.has(p.ref)) continue; known.add(p.ref); const c = partCurrent(p.part, lookup); const far = behind(p.ref, Number(rail.volts), doc, lookup, f, known); peak += ((c.peak ?? 0) / 1000) * p.part.qty + far.peak; if (lookup(p.part.componentId)?.family === 'regulator') byWire.add(p.ref); } /* This sum knows no resistors and lights on the supply itself, so they do not count on the other side either. */ const have = b.loads.reduce((t, l) => t + (/, straight on the supply$/.test(l.name) ? 0 : Number(l.peak ?? 0)), 0) / 1000; if (peak <= have * 1.02 + 1) byWire.clear(); }
    sums.set(rail.id, { counted, gave }); if (!b.error && doc.connections.length && !openLoads(b).length) { b.missed = [...new Set([...veiled, ...byWire, ...missed(rail, near, counted, gave)])]; b.unknown.push(...b.missed); } b.unknown = [...new Set(b.unknown)]; b.typOnly = [...new Set(b.typOnly)]; b.guesses = once(b.guesses);
    b.typ = add(...b.loads.map((l) => l.typ ?? (0 as MicroA)));
    b.peak = add(...b.loads.map((l) => l.peak ?? (0 as MicroA)));
    b.powerTyp = power(v, b.typ);
    b.powerPeak = power(v, b.peak);
    const cap = railCapacity(rail, doc, lookup);
    if (cap !== null) { b.capacity = milliamps(cap); if (vagueLimit(rail, doc, lookup)) b.vague = true; b.headroom = (b.capacity - b.peak) as MicroA; }
    if (rail.source === 'regulator') {
      const input = rail.inputRailId ? byId.get(rail.inputRailId) : undefined;
      const how = madeHow(rail, doc, lookup); if (how === 'linear' && input) {
        const drop = (volts(input.volts) - v) as MicroV;
        b.lossTyp = power(drop, b.typ);
        b.lossPeak = power(drop, b.peak);
      } else if (how === 'switching') {
        const eff = Math.round(efficiency(rail, lookup, doc).pct * 100);
        const loss = (p: MicroW) => (mulDiv(p, 10_000, eff) - p) as MicroW;
        b.lossTyp = loss(b.powerTyp);
        b.lossPeak = loss(b.powerPeak);
      }
    }
    visiting.delete(rail.id);
    done.set(rail.id, b);
    return b;
  };
  const all = doc.rails.map(visit); const own = all.map((b) => ({ loads: b.loads, unknown: b.unknown, typOnly: b.typOnly, guesses: b.guesses }));
  /* One output that stands in the list twice gives its current only once. */ return all.map((b, i) => {
    const more = all.flatMap((x, k) => (k !== i && !b.error && !x.error && b.rail.partRef && x.rail.partRef === b.rail.partRef && Math.abs(x.rail.volts - b.rail.volts) <= Math.abs(b.rail.volts) * 0.05 ? [own[k]!] : [])); if (!more.length) return b;
    const have = new Set(b.loads.flatMap((l) => l.parts ?? [l.ref])); const loads = [...b.loads]; for (const m of more) for (const l of m.loads) { const refs = l.parts ?? [l.ref]; if (refs.some((r) => have.has(r))) continue; for (const r of refs) have.add(r); loads.push({ ...l, from: `${l.from}, on the same output of ${b.rail.partRef}` }); }
    const typ = add(...loads.map((l) => l.typ ?? (0 as MicroA))); const peak = add(...loads.map((l) => l.peak ?? (0 as MicroA))); return { ...b, loads, typ, peak, powerTyp: power(b.volts, typ), powerPeak: power(b.volts, peak), unknown: [...new Set([...b.unknown, ...more.flatMap((m) => m.unknown)])], typOnly: [...new Set([...b.typOnly, ...more.flatMap((m) => m.typOnly)])], guesses: once([...b.guesses, ...more.flatMap((m) => m.guesses)]), headroom: b.capacity === null ? null : ((b.capacity - peak) as MicroA) };
  });
}

export function efficiency(rail: Rail, lookup: Lookup, doc: ProjectDoc): { pct: number; basis: Basis } {
  if (rail.efficiencyPct !== undefined) return { pct: rail.efficiencyPct, basis: rail.basis };
  const part = doc.parts.find((p) => p.ref === rail.partRef);
  const r = lookup(part?.componentId)?.ratings.efficiencyPct;
  // With only a range, the worst end decides.
  const pct = r?.typ ?? r?.min; if (r && pct !== undefined && r.basis !== 'unknown') return { pct, basis: r.basis };
  return { pct: DEFAULT_EFFICIENCY_PCT, basis: 'assumption' };
}

/** Why some parts are in no sum, in words. */
export const outsideSays = (l: string[]) => (l.length ? `${l.join(', ')} ${l.length > 1 ? 'hang' : 'hangs'} on this supply by the wires, and what goes there is not in the sum.` : '');
/** A result is as weak as the weakest value in it. */
const resting = (l: Doubt[]): Basis => (l.length ? 'assumption' : 'calculated'); const voltageOf = (r: Rail): Doubt => ({ what: 'The voltage', who: r.name, ref: r.partRef ?? '' });
/** Values that this sum rests on and that nobody stands behind, in words. */
export const guessSays = (l: Doubt[]): string => (l.length ? `${l.slice(0, 4).map((d, i) => `${i ? d.what.replace(/^T/, 't') : d.what} of ${d.who}`).join(', ')}${l.length > 4 ? ` and ${l.length - 4} more` : ''} ${l.length > 1 ? 'are only guesses' : 'is only a guess'}` : '');
/** Loads whose peak is not known, so the sum is only a lower bound. */
export const openLoads = (b: RailBudget): string[] => [...new Set([...b.unknown, ...b.typOnly])];
/** What may be said about a rail. It "fits" only when its limit and the peak of everything on it are known. */
export type Fit = 'over' | 'open' | 'fits' | 'empty';
export const railFit = (b: RailBudget): Fit => (b.error || (b.headroom !== null && b.headroom < 0) ? 'over' : !b.loads.length && !openLoads(b).length ? 'empty' : b.capacity === null || b.vague || !mayClear(openLoads(b), b.guesses) ? 'open' : 'fits');
const atLeast = (sum: MicroA, gaps: boolean) => (!gaps ? showMa(sum) : sum > 0 ? `at least ${showMa(sum)}` : 'unknown');
export const typText = (b: RailBudget) => atLeast(b.typ, b.unknown.length > 0);
export const peakText = (b: RailBudget) => atLeast(b.peak, openLoads(b).length > 0);
/** Errors about supplies that a sum over a rail does not show: a joined output, a wrong voltage, too much from one pin. */
export const supplyErrors = (l: { rule: string; severity: string; title: string }[]): string[] => [...new Set(l.filter((f) => f.severity === 'error' && /^(?:power\.|regulator\.|output\.path|voltage\.path|supply\.range|net\.short)/.test(f.rule)).map((f) => f.title))];
/** One sentence about all rails, for messages. A sum that fits is never said without an error that stands beside it. */
export function budgetSays(all: RailBudget[], errors: string[] = []): string {
  const over = all.filter((b) => railFit(b) === 'over'); if (over.length) return `Overloaded: ${over.map((b) => b.rail.name).join(', ')}.`;
  const open = all.filter((b) => railFit(b) === 'open'); const peaks = [...new Set(open.flatMap(openLoads))]; const limits = open.filter((b) => b.capacity === null || b.vague).map((b) => b.rail.name); const rest = guessSays(once(open.flatMap((b) => b.guesses)));
  if (open.length && !peaks.length && !limits.length) return `Cannot be judged yet. By these figures it would fit, but ${rest.replace(/^T/, 't')}.`;
  if (open.length) return `Cannot be judged yet. ${[peaks.length ? `the peak current of ${peaks.join(', ')}` : '', limits.length ? `the limit of ${limits.join(', ')}` : ''].filter(Boolean).join(' and ').replace(/^t/, 'T')} ${peaks.length + limits.length > 1 && (limits.length > 0 && peaks.length > 0) ? 'are' : 'is'} unknown.${rest ? ` ${rest}.` : ''}`;
  if (errors.length) return `The sums alone fit, and the supply is still wrong. The rules report: ${errors.slice(0, 3).join('; ')}${errors.length > 3 ? ` and ${errors.length - 3} more` : ''}.`;
  return all.some((b) => railFit(b) === 'fits') ? 'By these figures, every rail stays within its limit.' : 'Nothing draws current yet.';
}

/** The budget in words, as it is stored with the evidence. */
export const budgetRows = (b: RailBudget[]) => b.map((x) => ({ rail: x.rail.name, volts: showV(x.volts), typical: showMa(x.typ), peak: showMa(x.peak), powerPeak: showW(x.powerPeak), capacity: x.capacity === null ? 'unknown' : showMa(x.capacity), headroom: x.headroom === null ? 'unknown' : showMa(x.headroom), converterHeat: x.lossPeak === null ? null : showW(x.lossPeak), missing: x.unknown, typicalOnly: x.typOnly, ...(x.guesses.length ? { guesses: x.guesses.map((d) => `${d.what} of ${d.who}`) } : {}) }));

/** The limit of this supply is the smaller of its entry and of the record of the part that makes it. A guess in one of them makes the result a guess. */
export function vagueLimit(rail: Rail, doc: ProjectDoc, lookup: Lookup): boolean { const rated = lookup(doc.parts.find((p) => p.ref === rail.partRef)?.componentId)?.ratings.outputMaxMa; const l = [...(rail.maxMa !== undefined ? [rail.limitBasis ?? rail.basis] : []), ...(rated && rated.basis !== 'unknown' && (rated.max ?? rated.typ) !== undefined ? [rated.basis] : [])]; return l.some(guess); }
/** The smaller of what the rail entry says and what the regulator is rated for. */
export function railCapacity(rail: Rail, doc: ProjectDoc, lookup: Lookup): number | null {
  const part = doc.parts.find((p) => p.ref === rail.partRef);
  // A part that was left out gives nothing, so its old limit says nothing.
  if (rail.partRef && (!part || part.status === 'rejected')) return null;
  const rated = lookup(part?.componentId)?.ratings.outputMaxMa;
  const xs = [rail.maxMa, rated && rated.basis !== 'unknown' ? (rated.max ?? rated.typ) : undefined].filter((x): x is number => x !== undefined);
  return xs.length ? Math.min(...xs) : null;
}

/** BOM total in minor units, with the refs that have no price. */
/** Whether this part can draw a current that nobody wrote down. Only what is known to take none is left out: a record without pins and figures says nothing. */
export const mayEat = (s: CatalogPart | undefined, wired: boolean): boolean => { if (!s) return true; if (['passive', 'connector', 'button', 'power'].includes(s.family)) return false; if (s.family === 'encoder' && s.pins.length && !s.pins.some((x) => x.role === 'power-in')) return false; if (s.family === 'led') return !wired; return !s.pins.length || /* Two bare legs, as a thermistor has them, take nothing by themselves. Whatever has a pin for ground or for signals may, also when the record names no supply pin. */ s.pins.some((x) => x.role !== 'passive' && x.role !== 'nc') || !!s.ratings.supplyV || !!s.ratings.supplyMa || s.family === 'motor' || s.family === 'fan'; };
export function bomTotal(doc: ProjectDoc): { minor: number; missing: string[]; /** Prices that nobody stands behind. */ guessed: string[] } {
  let t = 0;
  const missing: string[] = []; const guessed: string[] = [];
  for (const p of doc.parts) {
    if (p.status === 'rejected') continue;
    if (p.unitCost === undefined) missing.push(p.ref);
    else { t += Math.round(p.unitCost * 100) * p.qty; if (guess(p.costBasis) || p.costBasis === 'unknown') guessed.push(p.ref); }
  }
  return { minor: t, missing, guessed };
}
