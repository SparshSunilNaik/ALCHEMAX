// Takes a circuit out of the wiring of a design, so that a simulator can work on it.
// Nothing is replaced in silence. A part comes in with the value on record, or it is asked for. What the simulator cannot do is listed by name, and every ideal stand-in says that it is one.
import { ratingText } from './catalog.ts';
import { Choices, circuitIssues, type Circuit, type Element } from './circuit.ts';
import type { ProjectDoc, ProjectPart } from './project.ts';
import { Flow } from './reach.ts';
import { si } from './units.ts';
import { buildNets, key, pinsOf, type Lookup, type Net, type NetPin } from './wiring.ts';

export interface Lifted {
  elements: Element[]; /** A run that shows something for these parts. */ analysis: Circuit['analysis']; choices: Choices;
  used: { ref: string; id: string; as: string; from: string; /** It stands in for something real in a simplified way. */ ideal: boolean }[];
  /** Without these there is no circuit. */ missing: { ref: string; says: string }[];
  /** Connected to these parts and not simulated. */ left: { ref: string; name: string; why: string; /** It could count as a steady load of so much. */ loadMa: number | null }[];
  /** Pins of chips that could drive a net. */ pins: { id: string; node: string; volts: number | null; says: string }[];
  switches: { ref: string; closed: boolean }[]; nodes: { node: string; net: string; pins: string[] }[]; issues: string[]; ready: boolean;
}
const alive = (p: ProjectPart) => p.status !== 'rejected'; const round = (v: number) => Math.round(v * 1000) / 1000;
type Simple = 'resistor' | 'capacitor' | 'led' | 'button';
function simple(p: ProjectPart, lookup: Lookup): Simple | null {
  const s = lookup(p.componentId); if (s?.family === 'led') return pinsOf(p, lookup).pins.length === 2 ? 'led' : null; if (s?.family === 'button') return 'button';
  if (s && s.family !== 'passive') return null; if (p.ohms !== undefined || s?.ratings.resistanceOhm) return 'resistor'; if (p.farads !== undefined || s?.ratings.capacitanceNf) return 'capacitor'; const name = `${s?.name ?? ''} ${p.name}`;
  // A part without an exact model is only taken for one when its name says so. Its value still has to be on record.
  return /\bresist/i.test(name) ? 'resistor' : /\bcapacit/i.test(name) ? 'capacitor' : null;
}
/** Parts that can be simulated from the wiring. */
export const simpleParts = (doc: ProjectDoc, lookup: Lookup): string[] => doc.parts.filter((p) => alive(p) && simple(p, lookup) !== null).map((p) => p.ref);

export function lift(doc: ProjectDoc, lookup: Lookup, raw: Partial<Choices> = {}): Lifted {
  const choices = Choices.parse(raw); const out: Lifted = { elements: [], analysis: { kind: 'dc' }, choices, used: [], missing: [], left: [], pins: [], switches: [], nodes: [], issues: [], ready: false }; const part = (r: string) => doc.parts.find((p) => p.ref === r && alive(p));
  const nets = buildNets({ ...doc, connections: doc.connections.filter((c) => part(c.from.ref) && part(c.to.ref)) }, lookup); const flow = new Flow(doc, lookup, nets); const netAt = (ref: string, pin: string) => nets.find((n) => n.pins.some((p) => p.ref === ref && p.pin === pin));
  for (const r of choices.parts) if (!part(r)) out.missing.push({ ref: r, says: `${r} is not in this design.` });
  const wanted = (choices.parts.length ? choices.parts : simpleParts(doc, lookup)).map(part).filter((p): p is ProjectPart => !!p);
  // One name for each net. Grounds that a part joins are the same ground.
  const names = new Map<Net, string>(); const taken = new Set(['0', 'gnd', 'time', 'frequency']); let main: number | undefined;
  const node = (n: Net): string => { const had = names.get(n); if (had) return had; if (n.kind === 'ground') { const g = flow.groundOf(n); main ??= g; if (g === main) { names.set(n, '0'); return '0'; } const twin = [...names].find(([x]) => x.kind === 'ground' && flow.groundOf(x) === g)?.[1]; if (twin) { names.set(n, twin); return twin; } } const base = n.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(?=[0-9]|$)/, 'n').slice(0, 12); let name = base; for (let i = 2; taken.has(name); i++) name = `${base}_${i}`; taken.add(name); names.set(n, name); return name; };
  const ids = new Set<string>(); const idFor = (ref: string, prefix: string) => { if (/^[A-Z]{1,2}[0-9]{1,3}$/.test(ref) && !ids.has(ref)) { ids.add(ref); return ref; } let i = 1; while (ids.has(`${prefix}${i}`) || doc.parts.some((p) => p.ref === `${prefix}${i}`)) i++; ids.add(`${prefix}${i}`); return `${prefix}${i}`; };
  const ends = new Map<Element, [Net, Net]>(); const touched = new Set<Net>(); const inside = new Set<string>();
  for (const p of wanted) {
    const kind = simple(p, lookup); const spec = lookup(p.componentId); const pins = pinsOf(p, lookup).pins; if (!kind) { out.left.push({ ref: p.ref, name: p.name, why: 'There is no simulation model for it here.', loadMa: null }); continue; }
    const at = [...new Set(pins.map((x) => netAt(p.ref, x.name)).filter((n): n is Net => !!n))];
    if (at.length !== 2 || (kind !== 'button' && pins.length !== 2)) { if (choices.parts.length || at.length) out.left.push({ ref: p.ref, name: p.name, why: at.length === 0 ? 'It is not wired.' : at.length === 1 ? 'Only one side of it is wired, or both sides are on the same net.' : 'It has more than two ends in the wiring.', loadMa: null }); continue; }
    const cap = kind === 'capacitor' || kind === 'led'; const plus = cap ? pins.find((x) => /^(?:a|anode|\+)$/i.test(x.name)) : undefined; const minus = cap ? pins.find((x) => /^(?:k|c|cathode|-|−)$/i.test(x.name)) : undefined; const [a, b] = plus && minus ? [netAt(p.ref, plus.name)!, netAt(p.ref, minus.name)!] : [netAt(p.ref, pins[0]!.name) ?? at[0]!, at.find((n) => n !== (netAt(p.ref, pins[0]!.name) ?? at[0]!))!];
    const src = (own: boolean) => (own ? 'the value set for this part' : `the record of ${spec?.name ?? p.name}`); let e: ((ends: { id: string; a: string; b: string }) => Element) | null = null; let as = ''; let from = ''; let ideal = false; let prefix = 'R';
    if (kind === 'resistor') { const own = p.ohms !== undefined; const ohms = p.ohms ?? spec?.ratings.resistanceOhm?.typ; if (ohms === undefined) out.missing.push({ ref: p.ref, says: `The resistance of ${p.ref} is not on record. Enter it with the part.` }); else { e = (x) => ({ kind: 'resistor', ...x, ohms }); as = `Resistor, ${si(ohms, 'Ω', 4)}`; from = src(own); } }
    else if (kind === 'capacitor') { prefix = 'C'; const own = p.farads !== undefined; const nf = spec?.ratings.capacitanceNf; const farads = p.farads ?? (nf?.typ !== undefined && nf.basis !== 'unknown' ? nf.typ / 1e9 : undefined); if (farads === undefined) out.missing.push({ ref: p.ref, says: `The capacitance of ${p.ref} is not on record. Enter it with the part.` }); else { e = (x) => ({ kind: 'capacitor', ...x, farads }); as = `Capacitor, ${si(farads, 'F', 4)}`; from = src(own); } }
    else if (kind === 'led') { prefix = 'D'; const f = spec!.ratings.forwardV; const ma = Number(/\bat (\d+(?:\.\d+)?) mA/i.exec(f?.note ?? '')?.[1]); const v = f?.basis !== 'unknown' ? f?.typ : undefined; if (v === undefined || !Number.isFinite(ma) || ma <= 0) out.missing.push({ ref: p.ref, says: `The forward voltage of ${p.ref} at a stated current is not on record, so its curve is unknown.` }); else if (!plus || !minus) out.missing.push({ ref: p.ref, says: `It is not on record which pin of ${p.ref} is the anode.` }); else { e = (x) => ({ kind: 'diode', ...x, model: v < 2.6 ? 'red-led' : 'blue-led', point: { volts: v, amps: ma / 1000 } }); as = `LED curve through ${ratingText('forwardV', { ...f!, min: undefined, max: undefined })} at ${ma} mA`; from = `one point in ${src(false)}. The rest of the curve is an estimate`; ideal = true; } }
    else { const shut = choices.closed.includes(p.ref); out.switches.push({ ref: p.ref, closed: shut }); e = shut ? (x) => ({ kind: 'resistor', ...x, ohms: 0.05 }) : (x) => ({ kind: 'resistor', ...x, ohms: 1e9 }); as = shut ? 'Pressed switch, 0.05 Ω' : 'Open switch, 1 GΩ'; from = 'an ideal switch, not the record of the part'; ideal = true; }
    touched.add(a); touched.add(b); inside.add(p.ref); if (!e) continue; const id = idFor(p.ref, prefix); out.elements.push(e({ id, a: '?', b: '?' })); const last = out.elements.at(-1)!; ends.set(last, [a, b]); out.used.push({ ref: p.ref, id, as: `${as}${p.qty > 1 ? `. Only one of the ${p.qty} is in the circuit` : ''}`, from, ideal });
  }
  // The ground with the most of these parts on it is the reference.
  const grounds = [...touched].filter((n) => n.kind === 'ground').sort((x, y) => y.pins.filter((p) => inside.has(p.ref)).length - x.pins.filter((p) => inside.has(p.ref)).length); if (grounds[0]) main = flow.groundOf(grounds[0]);
  out.elements = out.elements.map((e) => { const [a, b] = ends.get(e)!; ends.delete(e); return { ...e, a: node(a), b: node(b) } as Element; });
  // What feeds these nets, and what else hangs on them.
  const others = new Map<string, { part: ProjectPart; pins: NetPin[]; nets: Net[] }>();
  for (const n of touched) { if (n.kind === 'ground') continue; const here = flow.supplies(n); const volts = [...new Set(here.map((s) => round(s.v)))]; const driven = n.pins.filter((p) => choices.drive[key(p)]);
    if (volts.length > 1) out.missing.push({ ref: here[0]!.ref, says: `${n.name} gets ${volts.map((v) => `${v} V`).join(' and ')} from different records. Settle that first.` });
    else if (volts.length) { const s = here.find((x) => x.real) ?? here[0]!; const id = idFor('', 'V'); out.elements.push({ kind: 'voltage', id, a: node(n), b: '0', volts: s.v }); out.used.push({ ref: s.ref, id, as: `Ideal source of ${volts[0]} V`, from: `${s.what}${s.real ? '' : '. No source is wired to it'}${s.sure ? '' : '. The voltage is an assumption'}. A real supply sags, and has a limit`, ideal: true }); }
    for (const p of driven) { const d = choices.drive[key(p)]!; if (volts.length) { out.missing.push({ ref: p.ref, says: `${key(p)} sits on a net that a supply already feeds.` }); continue; } const id = idFor('', 'V'); out.elements.push({ kind: 'voltage', id, a: node(n), b: '0', volts: d.volts, ...(d.square ? { square: d.square } : {}) }); out.used.push({ ref: p.ref, id, as: d.square ? `Ideal square wave, ${d.volts} V, ${si(d.square.hz, 'Hz', 4)}, ${Math.round(d.square.duty * 100)} % on` : `Ideal source of ${d.volts} V`, from: `your choice for ${key(p)}. A real pin sags under load`, ideal: true }); }
    for (const p of n.pins) if (!inside.has(p.ref)) { const o = others.get(p.ref) ?? { part: p.part, pins: [], nets: [] }; o.pins.push(p); o.nets.push(n); others.set(p.ref, o); }
    for (const p of n.pins) if (!inside.has(p.ref) && !volts.length && p.info?.role === 'signal' && p.info.dir !== 'in') { const l = p.spec?.ratings.logicV; const v = l && l.basis !== 'unknown' ? l.typ ?? l.max ?? null : null; out.pins.push({ id: key(p), node: node(n), volts: v, says: choices.drive[key(p)] ? 'Counts as an ideal source.' : 'Counts as an input that takes no current.' }); }
  }
  for (const [ref, o] of others) { const spec = lookup(o.part.componentId); const fed = o.pins.find((p) => p.info?.role === 'power-in'); const out1 = o.pins.some((p) => p.info?.role === 'power-out'); const ma = o.part.typMa ?? (spec?.ratings.supplyMa?.basis !== 'unknown' ? spec?.ratings.supplyMa?.typ ?? spec?.ratings.supplyMa?.max : undefined); const can = fed && ma !== undefined && ma > 0 ? ma : null;
    if (can !== null && choices.loads.includes(ref)) { const id = idFor('', 'I'); out.elements.push({ kind: 'load', id, a: node(o.nets[o.pins.indexOf(fed!)]!), b: '0', amps: can / 1000 }); out.used.push({ ref, id, as: `Steady load of ${can} mA`, from: 'the typical current on record. A real chip draws it in bursts', ideal: true }); continue; }
    if (out.used.some((u) => u.ref === ref)) continue; const kind = simple(o.part, lookup); out.left.push({ ref, name: o.part.name, loadMa: can, why: kind ? 'It is wired to these parts, but it was not chosen.' : out1 ? 'It is wired to these parts, but no voltage is on record for its output.' : fed ? `A chip has no simulation model here. The current it takes is not in the result${can === null ? ' and is not on record' : ''}.` : 'A chip has no simulation model here. Its pins count as taking no current.' }); }
  for (const p of doc.parts.filter(alive)) for (const r of choices.loads) if (r === p.ref && !out.used.some((u) => u.ref === r)) out.missing.push({ ref: r, says: `The typical current of ${r} is not on record, or it is not fed by these nets, so it cannot count as a load.` });
  for (const d of Object.keys(choices.drive)) if (![...touched].some((n) => n.pins.some((p) => key(p) === d))) out.missing.push({ ref: d.split('.')[0]!, says: `${d} is not wired to these parts, so it cannot drive them.` });
  out.nodes = [...names].map(([n, name]) => ({ node: name, net: n.name, pins: n.pins.map(key) })); out.analysis = suggest(out.elements); if (!inside.size) out.issues.push('No simple part is wired here. Resistors, capacitors, LEDs and switches can be simulated from the wiring.'); else if (out.elements.length > 30) out.issues.push(`These are ${out.elements.length} parts, and up to 30 are possible. Choose fewer.`);
  else if (!out.missing.length) out.issues.push(...circuitIssues({ elements: out.elements, analysis: out.analysis }).map((t) => (/^There is no source/.test(t) ? 'Nothing feeds these parts. Wire them to a supply, or choose a pin of a chip that drives them.' : t.replace(/^Node (\S+) has no path/, (_, n: string) => `${out.nodes.find((x) => x.node === n)?.net ?? n} (node ${n}) has no path`))));
  out.ready = !out.missing.length && !out.issues.length; return out;
}
/** With a capacitor, what happens over time is of interest. Five times the slowest product of R and C shows nearly all of it. */
export function suggest(elements: Element[]): Circuit['analysis'] {
  const waves = elements.flatMap((e) => (e.kind === 'voltage' && e.square ? [e.square.hz] : [])); const caps = elements.flatMap((e) => (e.kind === 'capacitor' ? [e.farads] : [])); if (!waves.length && !caps.length) return { kind: 'dc' };
  const rs = elements.flatMap((e) => (e.kind === 'resistor' && e.ohms < 1e8 ? [e.ohms] : [])); const tau = caps.length && rs.length ? caps.reduce((a, b) => a + b, 0) * rs.reduce((a, b) => a + b, 0) : 0; const want = Math.max(tau * 5, waves.length ? 10 / Math.min(...waves) : 0) || 0.01; const most = waves.length ? 200 / Math.max(...waves) : 100; return { kind: 'time', seconds: Number(Math.min(100, most, Math.max(1e-6, want)).toPrecision(3)) };
}
/** Puts a lifted circuit into the shape that the simulator takes. For a run over time every supply is switched on at the start, or nothing would change. */
export function asCircuit(l: Lifted, o: { id: string; name: string; version: number; analysis?: Circuit['analysis'] }): Circuit {
  const analysis = o.analysis ?? l.analysis; return { id: o.id, name: o.name, basis: 'user', analysis, from: { version: o.version, choices: l.choices }, elements: l.elements.map((e) => (e.kind === 'voltage' && analysis.kind === 'time' && !e.square ? { ...e, step: true } : e)) };
}
/** Is a circuit still what the wiring says? The kind of run may differ. */
export function stillSame(c: Circuit, doc: ProjectDoc, lookup: Lookup): boolean { if (!c.from) return false; const strip = (l: Element[]) => JSON.stringify(l.map((e) => (e.kind === 'voltage' ? { ...e, step: undefined } : e)).map((e) => Object.entries(e).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))); return strip(c.elements) === strip(lift(doc, lookup, c.from.choices).elements); }
