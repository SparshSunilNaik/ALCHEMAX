// What a lesson means in the circuit that is open. General sentences are in learn.ts. Every number here comes from a record of the design or is worked out from one, and a missing record is said to be missing.
import { isController } from './catalog.ts';
import { electrical, type ElectricalModel } from './electrical.ts';
import { BUSES, type BusKind } from './interfaces.ts';
import { lift } from './lift.ts';
import { powerPlan } from './power.ts';
import type { ProjectDoc } from './project.ts';
import type { WiringTab } from './talk.ts';
import { showMa, type MicroA } from './units.ts';
import type { Lookup } from './wiring.ts';

export interface Here { /** Short sentences about this very circuit. */ says: string[]; refs: string[]; tab: WiringTab }
const and = (l: string[], n = 4): string => { const u = [...new Set(l)]; const s = u.slice(0, n); const more = u.length - s.length; return more ? `${s.join(', ')} and ${more} more` : s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s.at(-1)}` : s[0] ?? ''; };
const r3 = (v: number) => String(Number(v.toPrecision(3))); const volts = (v: number) => `${r3(v)} V`; const ohms = (v: number) => (v >= 1e6 ? `${r3(v / 1e6)} MΩ` : v >= 1000 ? `${r3(v / 1000)} kΩ` : `${r3(v)} Ω`); const farads = (v: number) => (v >= 1e-6 ? `${r3(v * 1e6)} µF` : v >= 1e-9 ? `${r3(v * 1e9)} nF` : `${r3(v * 1e12)} pF`); const amps = (a: number) => (a >= 1 ? `${r3(a)} A` : a >= 1e-3 ? `${r3(a * 1000)} mA` : `${r3(a * 1e6)} µA`); const secs = (s: number) => (s >= 1 ? `${r3(s)} s` : s >= 1e-3 ? `${r3(s * 1000)} ms` : `${r3(s * 1e6)} µs`);
const on = (id: string) => id.split(':')[0]!; const spoken = (id: string) => id.replace(':', ' ');

type Tell = (x: { doc: ProjectDoc; lookup: Lookup; m: ElectricalModel }) => Here | null;
const live = (doc: ProjectDoc) => doc.parts.filter((p) => p.status !== 'rejected');
const valueOf = (doc: ProjectDoc, lookup: Lookup, kind: 'ohms' | 'farads') => live(doc).flatMap((p) => { const s = lookup(p.componentId); const r = kind === 'ohms' ? s?.ratings.resistanceOhm : s?.ratings.capacitanceNf; const v = (kind === 'ohms' ? p.ohms : p.farads) ?? (r && r.basis !== 'unknown' && r.typ !== undefined ? (kind === 'ohms' ? r.typ : r.typ / 1e9) : undefined); return v === undefined ? [] : [{ p, v }]; });
/** The two nets of a part with two connected sides. */
const sides = (m: ElectricalModel, ref: string) => { const n = m.nets.filter((x) => x.pins.some((p) => on(p) === ref)); return n.length === 2 ? n : null; };

const TELL: Record<string, Tell> = {
  voltage: ({ doc, m }) => {
    const l = [...m.rails].sort((a, b) => b.volts - a.volts); const sources = m.pins.filter((p) => p.role === 'power-out' && p.volts !== null && p.state === 'connected'); if (!l.length && !sources.length) return { says: ['No supply is on record in this circuit, so nothing says which voltage any wire has.'], refs: [], tab: 'power' };
    const says = l.length ? [`This circuit has ${l.length === 1 ? 'one supply' : `${l.length} supplies`}: ${and(l.map((r) => `${r.name} with ${volts(r.volts)}`))}.`] : [`${and(sources.map((p) => `${spoken(p.id)} gives ${volts(p.volts!)}${p.basis === 'verified' ? '' : ', by assumption'}`))}.`]; const made = l.find((r) => r.fedFrom && doc.rails.find((q) => q.id === r.fedFrom)?.volts !== r.volts); const from = made && doc.rails.find((r) => r.id === made.fedFrom); if (made && from) says.push(`${made.madeBy ?? 'A converter'} makes ${volts(made.volts)} out of ${volts(from.volts)}.`);
    return { says, refs: [...new Set([...l.flatMap((r) => (r.madeBy ? [r.madeBy] : [])), ...sources.map((p) => p.ref)])].slice(0, 6), tab: 'power' };
  },
  current: ({ doc, lookup }) => {
    const s = powerPlan(doc, lookup).supplies.filter((x) => x.total > 0).sort((a, b) => b.typMa - a.typMa); if (!s.length) return null; const x = s[0]!; const top = [...x.loads].filter((l) => l.typMa !== null).sort((a, b) => b.typMa! - a.typMa!)[0];
    return { says: [`On ${x.name}, the usual sum is ${x.typical}.${top ? ` The largest part of it is ${top.ref} with ${showMa(Math.round(top.typMa! * 1000) as MicroA)}.` : ''}`, x.unknown.length ? `Nobody has written down what ${and(x.unknown)} ${x.unknown.length > 1 ? 'draw' : 'draws'}, so the real sum is higher.` : ''].filter(Boolean), refs: x.loads.map((l) => l.ref).slice(0, 6), tab: 'power' };
  },
  resistance: ({ doc, lookup, m }) => {
    const l = valueOf(doc, lookup, 'ohms'); if (!l.length) return { says: ['No resistor with a known value is in this circuit.'], refs: [], tab: 'diagram' }; const { p, v } = l[0]!; const n = sides(m, p.ref); const says = [`${p.ref} has ${ohms(v)}${n ? ` and sits between ${n[0]!.name} and ${n[1]!.name}` : ''}. Every volt across it lets ${amps(1 / v)} through.`]; if (l.length > 1) says.push(`The others are ${and(l.slice(1).map((x) => `${x.p.ref} with ${ohms(x.v)}`))}.`); return { says, refs: l.map((x) => x.p.ref).slice(0, 6), tab: 'diagram' };
  },
  'led-resistor': ({ doc, lookup, m }) => {
    const led = live(doc).find((p) => lookup(p.componentId)?.family === 'led'); if (!led) return { says: ['No LED is drawn in this circuit.'], refs: [], tab: 'diagram' }; const s = lookup(led.componentId)!; const f = s.ratings.forwardV?.basis !== 'unknown' ? s.ratings.forwardV?.typ : undefined; const most = s.ratings.forwardMa?.basis !== 'unknown' ? s.ratings.forwardMa?.max : undefined; const mine = sides(m, led.ref); const r = mine && valueOf(doc, lookup, 'ohms').find((x) => { const n = sides(m, x.p.ref); return !!n && n.some((q) => q.kind !== 'ground' && mine.some((k) => k.id === q.id)); });
    if (!r) return { says: [`No resistor with a known value is drawn next to ${led.ref}, so nothing limits its current.`], refs: [led.ref], tab: 'diagram' }; const far = sides(m, r.p.ref)!.find((q) => !mine!.some((k) => k.id === q.id)); const v = far && (far.volts.find((x) => x > 0) ?? m.pins.find((p) => far.pins.includes(p.id) && p.role === 'signal' && p.volts !== null)?.volts ?? undefined);
    return { says: [`${r.p.ref} with ${ohms(r.v)} sits next to ${led.ref}.`, f === undefined ? `The voltage that ${led.ref} keeps for itself is not on record.` : `${led.ref} usually keeps about ${volts(f)} for itself.${v && v > f ? ` From ${volts(v)}, ${volts(v - f)} is left for ${r.p.ref}, and that lets about ${amps((v - f) / r.v)} through.` : ` What is left for ${r.p.ref} depends on the voltage before it.`}`, most === undefined ? '' : `The record of ${led.ref} allows at most ${r3(most)} mA.`].filter(Boolean), refs: [led.ref, r.p.ref], tab: 'diagram' };
  },
  divider: ({ doc, lookup, m }) => {
    const l = valueOf(doc, lookup, 'ohms').flatMap((x) => { const n = sides(m, x.p.ref); return n ? [{ ...x, n }] : []; }); const low = l.filter((x) => x.n.some((q) => q.kind === 'ground')); for (const b of low) { const mid = b.n.find((q) => q.kind !== 'ground')!; const a = l.find((x) => x !== b && x.n.some((q) => q.id === mid.id) && !x.n.some((q) => q.kind === 'ground')); if (!a) continue; const v = a.n.find((q) => q.id !== mid.id)!.volts.find((x) => x > 0); const more = [...new Set(mid.pins.map(on))].filter((r) => r !== a.p.ref && r !== b.p.ref); return { says: [`${a.p.ref} and ${b.p.ref} divide a voltage at ${mid.name}.`, v ? `${volts(v)} times ${ohms(b.v)} divided by ${ohms(a.v + b.v)} is ${volts((v * b.v) / (a.v + b.v))}.` : `The voltage above ${a.p.ref} is not on record.`, more.length ? `${and(more)} also ${more.length > 1 ? 'hang' : 'hangs'} there. What ${more.length > 1 ? 'they draw' : 'it draws'} pulls the real voltage down.` : ''].filter(Boolean), refs: [a.p.ref, b.p.ref, ...more].slice(0, 6), tab: 'sim' }; }
    return { says: ['No voltage divider is drawn in this circuit.'], refs: [], tab: 'diagram' };
  },
  watts: ({ doc, lookup }) => {
    const s = powerPlan(doc, lookup).supplies.filter((x) => x.known > 0); if (!s.length) return { says: ['No current is on record here, so no power can be worked out.'], refs: [], tab: 'power' }; const x = s[0]!; const w = (x.volts * x.typMa) / 1000; const c = powerPlan(doc, lookup).supplies.find((y) => y.converter?.heatW)?.converter;
    return { says: [`${x.name}: ${volts(x.volts)} times ${x.typical} is ${/^at least/.test(x.typical) ? 'at least ' : ''}${r3(w)} W in usual work.`, c?.heatW && c.heatW.typ >= 0.001 ? `${c.name} turns ${c.heatW.atLeast ? 'at least ' : ''}${r3(c.heatW.typ)} W of it into heat.` : ''].filter(Boolean), refs: x.loads.map((l) => l.ref).slice(0, 6), tab: 'power' };
  },
  domains: ({ m }) => {
    const l = m.domains.filter((d) => d.volts !== null && d.parts.length); const talks = new Set(m.wires.filter((w) => !['power', 'ground'].includes(w.signal)).flatMap((w) => [on(w.from), on(w.to)])); const dark = (m.domains.find((d) => d.volts === null)?.parts ?? []).filter((r) => talks.has(r)); if (!l.length) return { says: ['No part of this circuit has a documented signal voltage, so nobody can say where one area ends.'], refs: [], tab: 'diagram' }; const of = new Map(l.flatMap((d) => d.parts.map((p) => [p, d.volts!] as [string, number]))); const cross = m.wires.filter((w) => !['power', 'ground'].includes(w.signal)).filter((w) => { const [a, b] = [of.get(on(w.from)), of.get(on(w.to))]; return a !== undefined && b !== undefined && a !== b; });
    return { says: [`${and(l.map((d) => `${and(d.parts)} ${d.parts.length > 1 ? 'speak' : 'speaks'} with ${volts(d.volts!)}`))}.`, l.length === 1 ? 'That is the only documented area.' : cross.length ? `${cross.length === 1 ? 'One wire goes' : `${cross.length} wires go`} from one area to another: ${and(cross.map((w) => `${spoken(w.from)} to ${spoken(w.to)}`), 3)}.` : 'No signal wire goes from one of these areas to another.', ...noLevel(m, dark)].filter(Boolean), refs: l.flatMap((d) => d.parts).slice(0, 6), tab: 'diagram' };
  },
  ground: ({ m }) => {
    if (!m.grounds.length) return { says: ['No ground is wired in this circuit yet, so no voltage in it has a reference.'], refs: [], tab: 'diagram' }; const g = [...m.grounds].sort((a, b) => b.parts.length - a.parts.length); return { says: [`${and(g[0]!.parts, 6)} share one ground.`, g.length > 1 ? `${and(g[1]!.parts, 6)} ${g[1]!.parts.length > 1 ? 'have' : 'has'} another one, and no drawn wire joins both. A signal between them would have no reference.` : ''].filter(Boolean), refs: g[0]!.parts.slice(0, 6), tab: 'diagram' };
  },
  gpio: ({ doc, lookup, m }) => {
    const l = live(doc).filter((p) => isController(lookup(p.componentId))).map((p) => { const g = m.pins.filter((x) => x.ref === p.ref && x.fns.includes('gpio')); return { ref: p.ref, used: g.filter((x) => x.state === 'connected'), free: g.filter((x) => x.state === 'free').length, kept: g.filter((x) => x.state === 'reserved').length }; }); if (!l.length) return { says: ['No controller board is in this circuit, so it has no GPIO pins.'], refs: [], tab: 'diagram' };
    return { says: l.slice(0, 3).map((x) => `${x.ref} uses ${x.used.length ? `${x.used.length} of its GPIO pins, for example ${spoken(x.used[0]!.id)}` : 'none of its GPIO pins yet'}. ${x.free} are free${x.kept ? `, and ${x.kept} are kept by the board itself` : ''}.`), refs: l.map((x) => x.ref).slice(0, 6), tab: 'diagram' };
  },
  pullups: ({ doc, lookup, m }) => {
    const own = live(doc).filter((p) => { const r = lookup(p.componentId)?.ratings.busPullupOhm; return !!r && r.basis !== 'unknown'; }); const drawn = valueOf(doc, lookup, 'ohms').filter((x) => { const n = sides(m, x.p.ref); return !!n && n.some((q) => q.kind === 'power') && n.some((q) => q.kind === 'signal' && q.pins.some((p) => m.pins.find((y) => y.id === p)?.role === 'signal')); }); const lacks = m.findings.filter((f) => f.rule === 'i2c.pullup' && f.kind !== 'note'); const press = m.parts.filter((p) => p.family === 'button').map((p) => p.id);
    return { says: [drawn.length ? `${and(drawn.map((x) => `${x.p.ref} with ${ohms(x.v)}`))} ${drawn.length > 1 ? 'pull lines' : 'pulls a line'} up.` : own.length ? `${and(own.map((p) => p.ref))} ${own.length > 1 ? 'bring' : 'brings'} pull-ups for the bus on ${own.length > 1 ? 'their' : 'its'} own board, by the record.` : 'No pull-up is drawn or on record in this circuit.', lacks.length ? `${lacks[0]!.title}.` : '', press.length ? `${and(press)} ${press.length > 1 ? 'are buttons' : 'is a button'}. Its pin needs a rest level, from a resistor or from the pull-up inside the controller.` : ''].filter(Boolean), refs: [...drawn.map((x) => x.p.ref), ...own.map((p) => p.ref), ...press].slice(0, 6), tab: 'diagram' };
  },
  regulators: ({ doc, lookup }) => {
    const l = powerPlan(doc, lookup).supplies.filter((s) => s.converter); if (!l.length) return { says: ['Nothing in this circuit turns one voltage into another.'], refs: [], tab: 'power' }; return { says: l.slice(0, 3).map((s) => { const c = s.converter!; return `${c.ref ?? c.name} makes ${volts(c.outV)}${c.inV === null ? '' : ` out of ${volts(c.inV)}`}${c.kind === 'none' ? '' : `, as a ${c.kind} regulator`}.${c.dropout && c.spare !== null ? ` It needs ${volts(c.dropout.v)} more at its input than at its output, and ${c.spare >= 0 ? `has ${volts(c.spare)} to spare` : `is short of ${volts(-c.spare)}`}.` : ' What it needs between input and output is not on record.'}`; }), refs: l.flatMap((s) => (s.converter!.ref ? [s.converter!.ref] : [])).slice(0, 6), tab: 'power' };
  },
  analog: ({ doc, lookup, m }) => {
    const w = m.wires.filter((x) => x.signal === 'analog'); const can = live(doc).filter((p) => isController(lookup(p.componentId))).map((p) => ({ p, pins: m.pins.filter((x) => x.ref === p.ref && x.fns.includes('adc') && x.state !== 'reserved') })).filter((x) => x.pins.length);
    return { says: [w.length ? `${and(w.map((x) => `${spoken(x.from)} to ${spoken(x.to)}`), 3)} ${w.length > 1 ? 'are' : 'is'} drawn as analog.` : 'No wire of this circuit is drawn as analog. Every signal here is only on or off.', can.length ? `${and(can.map((x) => `${x.p.ref} has ${x.pins.length} pins that can read an analog voltage`))}, for example ${spoken(can[0]!.pins.find((x) => x.state === 'free')?.id ?? can[0]!.pins[0]!.id)}.` : ''].filter(Boolean), refs: [...new Set(w.flatMap((x) => [on(x.from), on(x.to)]))].slice(0, 6), tab: 'diagram' };
  },
  capacitor: ({ doc, lookup, m }) => {
    const l = valueOf(doc, lookup, 'farads'); const asks = m.findings.filter((f) => f.rule === 'part.support' && /capacitor|µF|nF/i.test(f.title)); if (!l.length) return { says: ['No capacitor is drawn in this circuit.', asks.length ? `The documents ask for one: ${asks[0]!.title}.` : 'Many boards carry their own, and that is not always on record.'], refs: asks.flatMap((f) => f.parts).slice(0, 4), tab: 'diagram' };
    const { p, v } = l[0]!; const says = [`${p.ref} holds ${farads(v)}.`]; const mine = sides(m, p.ref); const r = mine && valueOf(doc, lookup, 'ohms').find((x) => { const n = sides(m, x.p.ref); return !!n && n.some((q) => q.kind !== 'ground' && mine.some((k) => k.id === q.id)); }); if (r) says.push(`It fills through ${r.p.ref} with ${ohms(r.v)}. ${ohms(r.v)} times ${farads(v)} is ${secs(r.v * v)}. After that time it has made about 63 % of the way, and after ${secs(5 * r.v * v)} it is nearly full.`); return { says, refs: [p.ref, ...(r ? [r.p.ref] : [])], tab: r ? 'sim' : 'diagram' };
  },
  'digital-buses': ({ m }) => {
    const l = m.groups.filter((g) => ['i2c', 'spi', 'uart', 'usb', 'pwm'].includes(g.kind)); return { says: l.length ? l.slice(0, 4).map((g) => `${and(g.parts, 5)} ${g.parts.length > 1 ? 'share' : 'uses'} ${BUSES[g.kind as BusKind]?.name ?? g.kind.toUpperCase()} on ${and(g.nets.map((n) => m.nets.find((x) => x.id === n)?.name ?? n))}.`) : ['No bus is wired in this circuit yet.'], refs: [...new Set(l.flatMap((g) => g.parts))].slice(0, 6), tab: 'talk' };
  },
  simulation: ({ doc, lookup }) => {
    const l = lift(doc, lookup); if (!l.used.length) return { says: ['Nothing in this circuit can be simulated here. Only resistors, capacitors, LEDs and buttons have a model.'], refs: [], tab: 'sim' }; const ideal = l.used.filter((u) => u.ideal);
    return { says: [`${and(l.used.map((u) => u.ref), 6)} would be simulated.`, ideal.length ? `Simplified: ${and(ideal.map((u) => `${u.ref} counts as "${/^[A-Z][a-z]/.test(u.as) ? u.as.charAt(0).toLowerCase() + u.as.slice(1) : u.as}"`), 3)}.` : '', l.left.length ? `Left out: ${and(l.left.map((x) => x.ref))}. What they do to the rest is not in the result.` : ''].filter(Boolean), refs: l.used.map((u) => u.ref).slice(0, 6), tab: 'sim' };
  },
  measuring: ({ doc }) => {
    const l = doc.checks.filter((c) => c.method === 'measurement'); const passed = l.filter((c) => c.status === 'pass').length; if (!l.length) return { says: ['No measurement is planned for this circuit yet. Everything about it is a record or a calculation.'], refs: [], tab: 'diagram' }; const next = l.find((c) => c.status !== 'pass'); return { says: [`${l.length === 1 ? 'One measurement is' : `${l.length} measurements are`} planned here, and ${passed === 0 ? 'none has' : `${passed} ${passed === 1 ? 'has' : 'have'}`} been passed.`, next ? `Next: ${next.text}` : ''].filter(Boolean), refs: [], tab: 'diagram' };
  },
};
/** Lessons that can say something about the open circuit. */
/** A part without a level of its own may still have a documented limit. Then it is said what its wired pins take, and only the rest is open. */
function noLevel(m: ElectricalModel, dark: string[]): string[] {
  const wired = (r: string) => m.pins.filter((p) => p.ref === r && p.role === 'signal' && p.state === 'connected'); const top = new Map<number, string[]>(); const open: string[] = []; for (const r of dark) { const l = wired(r).map((p) => p.most); if (!l.length || l.some((x) => x === null)) open.push(r); else { const v = Math.min(...(l as number[])); top.set(v, [...(top.get(v) ?? []), r]); } }
  return [...[...top].map(([v, r]) => `${and(r)} ${r.length > 1 ? 'have' : 'has'} no fixed signal voltage on record. The wired pins take up to ${volts(v)}.`), open.length ? `The signal voltage of ${and(open)} is not on record, and neither is what ${open.length > 1 ? 'their' : 'its'} pins take, so whether ${open.length > 1 ? 'they fit' : 'it fits'} is open.` : ''];
}
export const HERE_IDS = Object.keys(TELL);
export function hereIn(id: string, doc: ProjectDoc, lookup: Lookup, m?: ElectricalModel): Here | null { const f = Object.hasOwn(TELL, id) ? TELL[id]! : null; if (!f || !live(doc).length) return null; const x = f({ doc, lookup, m: m ?? electrical(doc, lookup) }); return x && { ...x, refs: [...new Set(x.refs)] }; }
