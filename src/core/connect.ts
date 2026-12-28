// From one pin to another. For a pin that somebody picked, this looks at every pin of a second part and says what the records say about joining the two. It ranks and explains, and it recommends nothing.
import type { Pin } from './catalog.ts';
import type { PinPoint, ProjectDoc, Connection } from './project.ts';
import { cardsOf, type PinCard } from './pins.ts';
import type { ProposalItem } from './proposal.ts';
import { judge, VERDICT_ORDER, type VerdictKind } from './verdict.ts';
import { buildNets, key, pinsOf, type Lookup } from './wiring.ts';

type Signal = Connection['signal'];
/** The usual name for a wire between these two pins. A power pin on a signal pin stays what it is, so that the checks see it. */
export function signalBetween(a: Pin | undefined, b: Pin | undefined): Signal {
  const roles = [a?.role, b?.role]; if (roles.includes('ground')) return 'ground'; if (roles.includes('power-in') || roles.includes('power-out')) return 'power';
  const fa = a?.fns ?? []; const fb = b?.fns ?? []; const small = fa.length && (fa.length <= fb.length || !fb.length) ? fa : fb;
  for (const [re, s] of [[/^i2c/, 'i2c'], [/^spi/, 'spi'], [/^uart/, 'uart'], [/^usb/, 'usb'], [/analog-out/, 'analog']] as const) if (small.some((f) => re.test(f)) && (fa.some((f) => re.test(f)) && fb.some((f) => re.test(f)) ? small.length <= 4 : !small.includes('gpio'))) return s;
  return 'gpio';
}
const PAIRS: [string, string][] = [['i2c-sda', 'i2c-sda'], ['i2c-scl', 'i2c-scl'], ['spi-sck', 'spi-sck'], ['spi-mosi', 'spi-mosi'], ['spi-miso', 'spi-miso'], ['spi-cs', 'spi-cs'], ['uart-tx', 'uart-rx'], ['uart-rx', 'uart-tx'], ['adc', 'analog-out'], ['analog-out', 'adc']];
/** How well the two pins belong together by what their documents call them. Nothing here speaks about voltage. */
export function fits(a: Pin, b: Pin): { rank: 0 | 1 | 2; says: string } {
  const r = [a.role, b.role].sort().join('+'); if (a.role === 'nc' || b.role === 'nc') return { rank: 2, says: 'One of the two is not connected inside the part.' }; if (r === 'ground+ground') return { rank: 0, says: 'Both are ground.' }; if (r === 'power-in+power-out') return { rank: 0, says: 'One gives power and the other takes it.' }; if (r === 'power-in+power-in') return { rank: 1, says: 'Both take power. They can share a supply, but neither feeds the other.' };
  const p = PAIRS.find(([x, y]) => a.fns.some((f) => f === x) && b.fns.some((f) => f === y)); if (p) return { rank: p[1].startsWith('uart') || p[0].startsWith('uart') || a.fns.length < 5 || b.fns.length < 5 ? 0 : 1, says: p[0] === p[1] ? 'Both can do the same job on this bus.' : p[0].startsWith('uart') ? 'What one sends, the other receives.' : 'One gives an analog voltage and the other reads it.' };
  if (a.role === 'signal' && b.role === 'signal') return a.dir === 'out' && b.dir === 'out' ? { rank: 2, says: 'Both are outputs.' } : a.dir === 'in' && b.dir === 'in' ? { rank: 2, says: 'Both are inputs, so nothing drives this wire.' } : { rank: 1, says: 'Their documented functions do not name each other.' };
  if (r === 'passive+passive' || a.role === 'passive' || b.role === 'passive') return { rank: 1, says: 'A plain contact takes any role that the circuit gives it.' }; return { rank: 2, says: 'These two kinds of pins do not belong together.' };
}
export interface Goal { pin: PinCard; signal: Signal; kind: VerdictKind; /** What speaks against it, or which fact is missing. */ why: string[]; fit: string; rank: 0 | 1 | 2; /** Pins that already share a net with this one. */ on: string[]; /** The two are joined already. */ joined: boolean }
/** What is said about nearly every possible signal pin, such as a missing ground. It is worth saying once and not in every row. */
export function saidOfMost(l: Goal[]): string[] { const s = l.filter((g) => !g.joined && g.pin.role === 'signal'); const n = (w: string) => s.filter((g) => g.why.includes(w)).length; return s.length < 2 ? [] : [...new Set(s.flatMap((g) => g.why))].filter((w) => n(w) >= s.length * 0.7); }
/** Every pin of a part as the other end of a wire from `from`, best first. */
export function goals(doc: ProjectDoc, lookup: Lookup, from: PinPoint, ref: string): Goal[] {
  const p = doc.parts.find((x) => x.ref === ref); const q = doc.parts.find((x) => x.ref === from.ref); if (!p || !q) return []; const a = pinsOf(q, lookup).pins.find((x) => x.name === from.pin); const raw = pinsOf(p, lookup).pins; const nets = buildNets(doc, lookup); const mine = nets.find((n) => n.pins.some((x) => key(x) === key(from)));
  const until = performance.now() + 2500; return cardsOf(p, lookup).flatMap((pin): Goal[] => {
    if (ref === from.ref && pin.name === from.pin) return []; const b = raw.find((x) => x.name === pin.name)!; const signal = signalBetween(a, b); const net = nets.find((n) => n.pins.some((x) => x.ref === ref && x.pin === pin.name)); const on = net ? net.pins.map(key).filter((k) => k !== `${ref}.${pin.name}`) : []; const joined = !!net && net === mine; const f = a ? fits(a, b) : { rank: 1 as const, says: 'What the first pin does is not on record.' };
    if (joined || pin.role === 'nc') return [{ pin, signal, kind: 'note', why: [joined ? 'They are on the same net already.' : 'The document says that this pin is not connected inside.'], fit: f.says, rank: f.rank, on, joined }];
    /* Every pin is a full check of the whole design. On a very large one that would stop the page. */ if (performance.now() > until) return [{ pin, signal, kind: 'missing', why: ['This design is too large to compare every pin beforehand. Draw the wire, and it is compared.'], fit: f.says, rank: f.rank, on, joined }];
    const v = judge({ ...doc, connections: [...doc.connections, { id: '~try', from, to: { ref, pin: pin.name }, signal, status: 'provisional', basis: 'user' }] }, lookup, undefined, '~try').get('~try')!; const why = [...v.findings.filter((x) => x.severity !== 'info').map((x) => x.title), ...v.open]; return [{ pin, signal, kind: v.kind, why: [...new Set(why)], fit: f.says, rank: f.rank, on, joined }];
  }).sort((x, y) => Number(x.joined) - Number(y.joined) || Number(x.rank === 2) - Number(y.rank === 2) || Number(x.kind === 'incompatible') - Number(y.kind === 'incompatible') || x.rank - y.rank || (x.kind === 'possible' ? 1 : 0) - (y.kind === 'possible' ? 1 : 0) || Number(x.on.length > 0 && x.signal !== 'ground' && x.signal !== 'power') - Number(y.on.length > 0 && y.signal !== 'ground' && y.signal !== 'power') || VERDICT_ORDER.indexOf(y.kind) - VERDICT_ORDER.indexOf(x.kind));
}

/** Drawing makes a list of items, and only a proposal puts them into the design. These keep the list free of steps that take each other back. */
const nextId = (l: ProposalItem[]) => { for (let i = 1; ; i++) if (!l.some((x) => x.id === `d${i}`)) return `d${i}`; };
const same = (a: PinPoint, b: PinPoint, c: PinPoint, d: PinPoint) => [key(a), key(b)].sort().join() === [key(c), key(d)].sort().join();
export function drawWire(l: ProposalItem[], doc: ProjectDoc, lookup: Lookup, from: PinPoint, to: PinPoint, signal?: Signal): { items: ProposalItem[]; note: string | null } {
  const pin = (e: PinPoint) => { const p = doc.parts.find((x) => x.ref === e.ref); return p && pinsOf(p, lookup).pins.find((x) => x.name === e.pin); }; if (key(from) === key(to)) return { items: l, note: 'That is the same pin.' }; if (l.some((i) => i.op.op === 'connection.add' && same(i.op.from, i.op.to, from, to))) return { items: l, note: 'This wire is in the draft already.' };
  const old = doc.connections.find((c) => same(c.from, c.to, from, to)); if (old) { const back = l.find((i) => i.op.op === 'connection.remove' && i.op.id === old.id); return back ? { items: l.filter((i) => i !== back), note: 'The wire stays after all.' } : { items: l, note: 'These two pins are already connected.' }; }
  return { items: [...l, { id: nextId(l), why: '', op: { op: 'connection.add', from, to, signal: signal ?? signalBetween(pin(from), pin(to)) } }], note: null };
}
export function dropWire(l: ProposalItem[], id: string): ProposalItem[] { if (l.some((i) => i.id === id && i.op.op === 'connection.add')) return l.filter((i) => i.id !== id); const rest = l.filter((i) => !(i.op.op === 'connection.set' && i.op.id === id)); return rest.some((i) => i.op.op === 'connection.remove' && i.op.id === id) ? rest : [...rest, { id: nextId(rest), why: '', op: { op: 'connection.remove', id } }]; }
export function changeWire(l: ProposalItem[], doc: ProjectDoc, id: string, to: { signal?: Signal; net?: string; note?: string }): ProposalItem[] {
  const mine = l.find((i) => i.id === id && i.op.op === 'connection.add'); if (mine && mine.op.op === 'connection.add') { const { net, note, ...op } = { ...mine.op, ...to }; return l.map((i) => (i === mine ? { ...i, op: { ...op, ...(net ? { net } : {}), ...(note ? { note } : {}) } } : i)); }
  const c = doc.connections.find((x) => x.id === id); if (!c) return l; const was = l.find((i) => i.op.op === 'connection.set' && i.op.id === id); const o = { ...(was?.op.op === 'connection.set' ? was.op : { op: 'connection.set' as const, id }), ...to, ...(to.net !== undefined ? { net: to.net || null } : {}), ...(to.note !== undefined ? { note: to.note || null } : {}) };
  if (o.signal === c.signal) delete o.signal; if ((o.net ?? '') === (c.net ?? '')) delete o.net; if ((o.note ?? '') === (c.note ?? '')) delete o.note; const rest = l.filter((i) => i !== was); return o.signal === undefined && o.net === undefined && o.note === undefined ? rest : [...rest, { id: was?.id ?? nextId(rest), why: '', op: o }];
}
/** A short name for what was drawn. */
export function draftTitle(l: ProposalItem[]): string { const n = (o: string) => l.filter((i) => i.op.op === o).length; const w = (k: number, one: string, many: string) => (k ? [`${k} ${k === 1 ? one : many}`] : []); return [...w(n('connection.add'), 'new wire', 'new wires'), ...w(n('connection.remove'), 'wire to remove', 'wires to remove'), ...w(n('connection.set'), 'changed wire', 'changed wires')].join(', ') || 'Nothing drawn'; }
