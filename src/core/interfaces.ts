// Can two parts of a design exchange data, and over which pins? Every answer comes from the pin lists and values on record, and from the same comparison that judges a drawn wire.
// Nothing is universal here. That two parts both "have I2C" says little: voltage, ground, address and the resistors on the bus decide as well, and each of them is answered or listed as open.
import { isController, type CatalogPart, type Pin, type Proof } from './catalog.ts';
import { canRoute, hex, lackOf, runChecks, type Finding } from './checks.ts';
import type { Connection, PinPoint, ProjectDoc } from './project.ts';
import type { ProposalItem } from './proposal.ts';
import { judge, kindOf, VERDICT_ORDER, type VerdictKind } from './verdict.ts';
import { buildNets, key, pinsOf, type Lookup, type Net } from './wiring.ts';

export const BUSES = {
  i2c: { name: 'I2C', plain: 'Two shared lines, one for data and one for the beat. One part asks, and every other part answers only to its own address. A resistor has to pull each line up, because the parts can only pull it down.' },
  spi: { name: 'SPI', plain: 'One line for the beat, one for each direction, and one select line for every device. The device whose select line is low is the one that listens.' },
  uart: { name: 'Serial (UART)', plain: 'Two parts that talk whenever they like. What one sends, the other receives, so the two lines cross over. Both have to be set to the same speed.' },
  gpio: { name: 'GPIO', plain: 'One line that is either on or off. One side sets it, and the other reads it.' },
  pwm: { name: 'PWM', plain: 'One line that is switched on and off very quickly. How long it stays on carries the message, for example a brightness or the angle of a servo.' },
  analog: { name: 'Analog', plain: 'The voltage itself is the message. The reading side needs an input that measures, not one that only knows on and off.' },
  usb: { name: 'USB', plain: 'One side is the host, usually the computer, and the other is the device. Two hosts or two devices have nothing to say to each other.' },
} as const;
export type BusKind = keyof typeof BUSES;
export const BUS_KINDS = Object.keys(BUSES) as BusKind[];
/** What nobody can read from a pin list. It is said with every answer and never counted as a pass. */
const TIMING: Record<BusKind, string> = {
  i2c: 'Speed, wire length and capacitance of the bus are not compared.', spi: 'Clock speed and clock mode are not compared.', uart: 'Speed and data format are set in the firmware and are not compared.', gpio: 'How fast the line changes is not compared.',
  pwm: 'Frequency and pulse length that the receiver expects are not compared.', analog: 'Accuracy, reference voltage and source resistance are not compared.', usb: 'Speed class, cable and driver are not compared.',
};

export type Side = 'controller' | 'device' | 'sender' | 'receiver' | 'either' | 'unknown';
export interface Line { /** What the line does, for example SDA. */ job: string; a: string | null; b: string | null; /** Joined in the design already. */ wired: boolean; /** Not every device needs it. */ optional: boolean; note: string; /** Where it is written that the chip can do this on that pin. */ from?: Proof; src?: string }
export interface Point { about: string; kind: VerdictKind; says: string }
export interface Talk {
  kind: BusKind; a: string; b: string; sides: [Side, Side]; lines: Line[]; /** One answer for each question that decides. */ points: Point[]; /** Never compared, with every answer. */ open: string[]; result: VerdictKind; says: string;
  /** Wires that are missing for it, ready for a drawing. Empty when a line has no pin on record. */ wires: { from: PinPoint; to: PinPoint; signal: Connection['signal'] }[];
}
type Role = { pin: (p: Pin) => boolean; route: 'i2c' | 'spi' | 'uart' | 'pwm' | null };
const has = (...f: Pin['fns']) => (p: Pin) => f.some((x) => p.fns.includes(x)); const drives = (p: Pin) => p.dir !== 'in'; const reads = (p: Pin) => p.dir !== 'out';
/** Lines of an interface: what the first part needs, and what the second one needs. */
const LINES: Record<Exclude<BusKind, 'usb'>, { job: string; a: Role; b: Role; optional?: true }[]> = {
  i2c: [{ job: 'SDA, data', a: { pin: has('i2c-sda'), route: 'i2c' }, b: { pin: has('i2c-sda'), route: 'i2c' } }, { job: 'SCL, beat', a: { pin: has('i2c-scl'), route: 'i2c' }, b: { pin: has('i2c-scl'), route: 'i2c' } }],
  spi: [{ job: 'SCK, beat', a: { pin: has('spi-sck'), route: 'spi' }, b: { pin: has('spi-sck'), route: null } }, { job: 'MOSI, to the device', a: { pin: has('spi-mosi'), route: 'spi' }, b: { pin: has('spi-mosi'), route: null }, optional: true }, { job: 'MISO, from the device', a: { pin: has('spi-miso'), route: 'spi' }, b: { pin: has('spi-miso'), route: null }, optional: true }, { job: 'CS, select', a: { pin: (p) => has('spi-cs', 'gpio')(p) && drives(p), route: null }, b: { pin: has('spi-cs'), route: null } }],
  uart: [{ job: 'A sends, B receives', a: { pin: has('uart-tx'), route: 'uart' }, b: { pin: has('uart-rx'), route: 'uart' }, optional: true }, { job: 'B sends, A receives', a: { pin: has('uart-rx'), route: 'uart' }, b: { pin: has('uart-tx'), route: 'uart' }, optional: true }],
  gpio: [{ job: 'On or off', a: { pin: (p) => has('gpio')(p) && drives(p), route: null }, b: { pin: (p) => (has('gpio', 'control', 'enable', 'data', 'clock')(p) || !p.fns.length), route: null } }],
  pwm: [{ job: 'Pulses', a: { pin: (p) => has('pwm')(p) && drives(p), route: 'pwm' }, b: { pin: (p) => has('pwm', 'control')(p) && reads(p), route: null } }],
  analog: [{ job: 'Voltage', a: { pin: has('analog-out', 'dac'), route: null }, b: { pin: has('adc'), route: null } }],
};
const SIGNAL: Record<BusKind, Connection['signal']> = { i2c: 'i2c', spi: 'spi', uart: 'uart', gpio: 'gpio', pwm: 'pwm', analog: 'analog', usb: 'usb' };
const linux = (s: CatalogPart | undefined) => s?.family === 'raspberry-pi'; const num = (p: Pin) => Number(/(\d+)/.exec(p.name)?.[1] ?? NaN);
/** Rules that answer the question "does the voltage fit", and so on. A finding that belongs to none of these is shown under its own name. */
const ABOUT: Record<string, string> = { 'logic.level': 'Voltage', 'voltage.path': 'Voltage', 'pull.voltage': 'Voltage', 'switch.path': 'Voltage', 'supply.range': 'Voltage', 'ground.common': 'Ground', 'pin.direction': 'Direction', 'output.path': 'Direction', 'uart.cross': 'Direction', 'i2c.address': 'Address', 'i2c.control': 'Who starts', 'i2c.pullup': 'Resistors on the bus', 'part.support': 'Resistors on the bus', 'i2c.lines': 'Lines', 'spi.select': 'Select line', 'pin.function': 'Function of the pins', 'pin.conflict': 'Pins', 'pin.restricted': 'Pins', 'pin.exists': 'Pins' };
/** The other kinds, by what both parts have on record. The first one is the most special. */
export function kindsFor(doc: ProjectDoc, lookup: Lookup, a: string, b: string): BusKind[] {
  const of = (r: string) => doc.parts.find((p) => p.ref === r); const [p, q] = [of(a), of(b)]; if (!p || !q) return []; const [s, t] = [lookup(p.componentId), lookup(q.componentId)];
  return BUS_KINDS.filter((k) => (k === 'usb' ? !!s?.interfaces.includes('usb') && !!t?.interfaces.includes('usb') : LINES[k].some((l) => [[p, q], [q, p]].some(([x, y]) => pick(x!, l.a, lookup).length > 0 && pick(y!, l.b, lookup).length > 0)))).filter((k, _, l) => k !== 'gpio' || l.length === 1 || (!s?.interfaces.includes('i2c') && !t?.interfaces.includes('i2c')) || isController(s) !== isController(t));
}
const pick = (p: ProjectDoc['parts'][number], r: Role, lookup: Lookup): Pin[] => { const s = lookup(p.componentId); return pinsOf(p, lookup).pins.filter((x) => x.role === 'signal' && !x.reserved && (r.pin(x) || (!!r.route && canRoute(s, x, r.route)))); };

export function talk(doc: ProjectDoc, lookup: Lookup, first: string, second: string, kind: BusKind): Talk {
  const part = (r: string) => doc.parts.find((p) => p.ref === r && p.status !== 'rejected'); let [p, q] = [part(first), part(second)]; const base = { kind, a: first, b: second, sides: ['unknown', 'unknown'] as [Side, Side], lines: [] as Line[], open: [TIMING[kind]], wires: [] as Talk['wires'] };
  const stop = (k: VerdictKind, about: string, says: string): Talk => ({ ...base, points: [{ about, kind: k, says }], result: k, says }); const name = BUSES[kind].name;
  if (!p || !q) return stop('missing', 'Parts', `${!p ? first : second} is not in this design.`); if (first === second) return stop('missing', 'Parts', 'Choose two different parts.');
  if (kind === 'usb') return usb(base, p.ref, q.ref, lookup(p.componentId), lookup(q.componentId));
  for (const x of [p, q]) if (!pinsOf(x, lookup).documented) return stop('missing', 'Pins', `The pins of ${x.ref} are not on record, so nobody can say.`);
  let [s, t] = [lookup(p.componentId), lookup(q.componentId)];
  // The side that starts the conversation comes first.
  const lines = LINES[kind]; const can = (x: typeof p, y: typeof q) => lines.filter((l) => pick(x!, l.a, lookup).length && pick(y!, l.b, lookup).length).length; const bus = kind === 'i2c' || kind === 'spi'; const [cp, cq] = [isController(s), isController(t)];
  if (bus || kind === 'gpio' || kind === 'pwm' ? (cq && !cp) || (cp === cq && can(q, p) > can(p, q)) : can(q, p) > can(p, q)) { [p, q] = [q, p]; [s, t] = [t, s]; } base.a = p.ref; base.b = q.ref;
  const points: Point[] = []; if (kind === 'i2c' || kind === 'spi') { const [x, y] = [isController(s), isController(t)]; base.sides = [x ? 'controller' : 'device', y ? (x ? 'either' : 'controller') : 'device']; if (!x) points.push({ about: 'Who starts', kind: 'possible', says: `Neither ${p.ref} nor ${q.ref} starts a conversation. Both can hang on the bus of a computer board, but alone they stay silent.` }); else if (y) points.push({ about: 'Who starts', kind: 'missing', says: `Both are computers. One of them would have to answer as a device, and nothing on record says that its firmware does.` }); } else base.sides = kind === 'uart' ? ['either', 'either'] : ['sender', 'receiver'];

  const nets = buildNets(doc, lookup); const netOf = (ref: string, pin: string) => nets.find((n) => n.pins.some((x) => x.ref === ref && x.pin === pin)); const used = new Set<string>(); const wires: Talk['wires'] = [];
  /** A pin that is free, or on a net where this interface is at home already. Boot pins and pins with a warning come last. */
  const rank = (x: Pin, r: Role, ref: string, busy: Net | undefined) => (busy ? 0 : 1) + (r.pin(x) ? 0 : 4) + (x.strap ? 20 : 0) + (!x.caution ? 0 : /^ADC\d? /.test(x.caution) && kind !== 'analog' ? /* It speaks of measuring only. */ 0.3 : 8) + (x.fns.includes('adc') && kind !== 'analog' ? 0.5 : 0);
  let near: number | null = null; const shares = (n: Net | undefined) => !!n && bus && n.connections.every((c) => c.signal === SIGNAL[kind]);
  for (const l of lines) {
    const [as, bs] = [pick(p, l.a, lookup), pick(q, l.b, lookup)]; const joined = as.flatMap((x) => bs.map((y) => [x, y] as const)).find(([x, y]) => { const n = netOf(p!.ref, x.name); return !!n && n === netOf(q!.ref, y.name) && n.kind === 'signal'; });
    if (joined) { base.lines.push({ job: job(l.job, p.ref, q.ref), a: joined[0].name, b: joined[1].name, wired: true, optional: !!l.optional, note: 'Joined in the design already.' }); used.add(key({ ref: p.ref, pin: joined[0].name })); used.add(key({ ref: q.ref, pin: joined[1].name })); near = num(joined[0]); continue; }
    // Two pins of one bus belong together on most boards, so the second one is looked for next to the first.
    const free = (ref: string, x: Pin) => { const n = netOf(ref, x.name); return !used.has(key({ ref, pin: x.name })) && (!n || (shares(n) && !l.job.startsWith('CS') && /* The net has to be this very line of the bus. */ n.pins.some((z) => z.info && !isController(z.spec) && l.b.pin(z.info)))); }; const best = (ref: string, list: Pin[], r: Role) => list.filter((x) => free(ref, x)).map((x, i) => ({ x, i, n: rank(x, r, ref, netOf(ref, x.name)) + (near !== null && ref === p!.ref ? (Math.abs(num(x) - near) === 1 ? -0.4 : 0.4) : 0) })).sort((m, n) => m.n - n.n || m.i - n.i)[0]?.x;
    const [x, y] = [best(p.ref, as, l.a), best(q.ref, bs, l.b)]; const why = (ref: string, list: Pin[]) => (list.length ? `Every pin of ${ref} for this is taken.` : `${ref} has no pin for this on record.`); const viaChip = x && !l.a.pin(x) ? s!.routes!.find((r) => l.a.route && r.jobs.includes(l.a.route)) : undefined;
    base.lines.push({ job: job(l.job, p.ref, q.ref), a: x?.name ?? null, b: y?.name ?? null, wired: false, optional: !!l.optional, note: !x ? why(p.ref, as) : !y ? why(q.ref, bs) : viaChip ? `The pin list of ${p.ref} does not name it for this pin, but the maker says that the chip can put it on any GPIO pin.` : '', ...(viaChip ? { from: viaChip.from, src: viaChip.src } : {}) });
    if (x && y) { used.add(key({ ref: p.ref, pin: x.name })); used.add(key({ ref: q.ref, pin: y.name })); wires.push({ from: { ref: p.ref, pin: x.name }, to: { ref: q.ref, pin: y.name }, signal: SIGNAL[kind] }); if (near === null) near = num(x); }
  }
  const ok = (l: Line) => l.a !== null && l.b !== null; const need = base.lines.filter((l) => !l.optional && !ok(l)); const some = base.lines.filter((l) => l.optional && ok(l)).length; const none = need.length > 0 || (lines.some((l) => l.optional) && !some);
  if (none) { const miss = need[0] ?? base.lines.find((l) => !ok(l))!; const full = base.lines.every((l) => ok(l) || !/no pin for this on record/.test(l.note)); points.unshift({ about: 'Lines', kind: full ? 'possible' : 'missing', says: `${miss.job}: ${miss.note}` }); return { ...base, points, result: worst(points), says: full ? `Not without freeing a pin first. ${miss.note}` : `Nothing on record says that ${p.ref} and ${q.ref} can use ${name} together. ${miss.note}`, wires: [] }; }

  // The rest is asked by drawing the wires on a copy, so that the answer is the one that a real drawing gets. Ground belongs to every interface.
  const ground = (r: typeof p) => pinsOf(r!, lookup).pins.filter((x) => x.role === 'ground').map((x) => x.name); const [ga, gb] = [ground(p), ground(q)]; const together = ga.some((x) => { const n = netOf(p!.ref, x); return !!n && gb.some((y) => netOf(q!.ref, y) === n); }); const all: Talk['wires'] = []; if (!together && ga[0] && gb[0]) all.push({ from: { ref: p.ref, pin: ga.find((x) => netOf(p!.ref, x)) ?? ga[0] }, to: { ref: q.ref, pin: gb.find((x) => netOf(q!.ref, x)) ?? gb[0] }, signal: 'ground' }); all.push(...wires);
  const tried: Connection[] = all.map((w, i) => ({ id: `~talk${i}`, ...w, status: 'provisional', basis: 'user' })); const d2: ProjectDoc = { ...doc, connections: [...doc.connections, ...tried] }; const report = runChecks(d2, lookup); const v = judge(d2, lookup, report); const n2 = buildNets(d2, lookup);
  const mine = n2.filter((n) => base.lines.some((l) => ok(l) && n.pins.some((x) => x.ref === p!.ref && x.pin === l.a))).flatMap((n) => n.connections.filter((c) => c.signal !== 'power').map((c) => c.id)); const seen = new Map<string, Finding>(); const lacks = new Set<string>(); for (const id of mine) { const x = v.get(id)!; for (const f of x.findings) seen.set(f.id, f); for (const o of x.open) lacks.add(o); }
  if (!ga.length || !gb.length) points.push({ about: 'Ground', kind: 'missing', says: `No ground pin of ${!ga.length ? p.ref : q.ref} is on record.` });
  for (const f of seen.values()) if (f.severity !== 'info' || /^(?:pin\.|i2c\.|uart\.|spi\.)/.test(f.rule)) points.push({ about: ABOUT[f.rule] ?? 'Also', kind: kindOf(f), says: `${f.title}. ${f.explain}` });
  for (const o of lacks) points.push({ about: /ground/i.test(o) ? 'Ground' : /voltage|supply|puts out|takes|feeds/i.test(o) ? 'Voltage' : 'Pins', kind: 'missing', says: o });
  const addr = kind === 'i2c' ? [...new Set(n2.filter((n) => mine.some((id) => n.connections.some((c) => c.id === id))).flatMap((n) => n.pins.map((x) => x.ref)))].flatMap((r) => { const x = doc.parts.find((y) => y.ref === r)!; const a = x.i2cAddress ?? lookup(x.componentId)?.i2cAddresses[0]; return a === undefined ? [] : [`${r} at ${hex(a)}${x.i2cAddress === undefined ? ', its usual address' : ''}`]; }) : [];
  const said = new Set(points.map((x) => x.about)); if (!said.has('Lines')) points.push({ about: 'Lines', kind: 'clear', says: base.lines.filter(ok).map((l) => `${l.job}: ${p!.ref} ${l.a} to ${q!.ref} ${l.b}`).join('. ') + '.' }); for (const l of base.lines) if (!ok(l)) points.push({ about: l.job, kind: 'note', says: `${l.note} Not every device needs this line.` });
  if (!said.has('Voltage')) points.push({ about: 'Voltage', kind: 'clear', says: 'What each side puts out lies within what the other one takes, by the values on record.' }); if (!said.has('Ground')) points.push({ about: 'Ground', kind: 'clear', says: together ? 'They share a ground already.' : 'A ground wire is part of the plan.' }); if (kind === 'i2c' && !said.has('Address')) points.push({ about: 'Address', kind: addr.length ? 'clear' : 'note', says: addr.length ? `${addr.join(', ')}. ${addr.length > 1 ? 'No two are the same.' : 'No other address is on this bus.'}` : 'No address is on record here.' });
  if (kind === 'i2c' && !said.has('Resistors on the bus')) points.push({ about: 'Resistors on the bus', kind: 'clear', says: 'Pull-ups are on record, and their value lies in the usual range.' });
  points.sort((x, y) => VERDICT_ORDER.indexOf(x.kind) - VERDICT_ORDER.indexOf(y.kind)); const result = worst(points); const first3 = points[0]!;
  const says = { incompatible: `No, not like this. ${first3.says}`, possible: `Perhaps, but something speaks against it. ${first3.says}`, missing: `It cannot be said yet. ${first3.says}`, note: `The implemented checks found nothing against ${name} between ${p.ref} and ${q.ref}. ${TIMING[kind]}`, clear: `The implemented checks found nothing against ${name} between ${p.ref} and ${q.ref}. ${TIMING[kind]}` }[result];
  return { ...base, points: points.filter((x, i) => points.findIndex((y) => y.about === x.about && y.says === x.says) === i), result, says, wires: all };
}
const job = (j: string, a: string, b: string) => j.replace(/^A sends, B receives$/, `${a} sends, ${b} receives`).replace(/^B sends, A receives$/, `${b} sends, ${a} receives`);
const worst = (l: Point[]): VerdictKind => { const k = VERDICT_ORDER.find((x) => l.some((y) => y.kind === x))!; return k === 'note' ? 'clear' : k; };
/** The library says that a part has USB, and in its own words what kind. It has no field for host or device, so most of this stays a question. */
function usb(base: Omit<Talk, 'points' | 'result' | 'says'>, a: string, b: string, s: CatalogPart | undefined, t: CatalogPart | undefined): Talk {
  const points: Point[] = []; for (const [r, x] of [[a, s], [b, t]] as const) if (!x?.interfaces.includes('usb')) points.push({ about: 'USB', kind: 'missing', says: `Nothing on record says that ${r} has USB.` }); else points.push({ about: 'USB', kind: 'note', says: `${r}: ${x.traits?.usb && x.traits.usb.basis !== 'unknown' ? x.traits.usb.text : 'it has USB, and nothing more is on record.'}` });
  const host = (x: CatalogPart | undefined) => linux(x); const sides: [Side, Side] = [host(s) ? 'controller' : 'unknown', host(t) ? 'controller' : 'unknown']; if (host(s) && host(t)) points.push({ about: 'Host and device', kind: 'possible', says: `${a} and ${b} are both computers that act as host. A plain cable does not join two hosts.` }); else points.push({ about: 'Host and device', kind: 'missing', says: host(s) || host(t) ? `${host(s) ? a : b} is the host. Which plug the cable needs, and whether ${host(s) ? b : a} works as a device there, is not on record.` : 'Which of them is the host is not on record.' });
  points.sort((x, y) => VERDICT_ORDER.indexOf(x.kind) - VERDICT_ORDER.indexOf(y.kind)); const result = worst(points); return { ...base, sides, points, result, says: `${result === 'possible' ? 'Perhaps not.' : 'It cannot be said yet.'} ${points[0]!.says}`, wires: [] };
}
/** The missing wires as steps of a drawing. */
export const talkItems = (t: Talk, used: string[] = []): ProposalItem[] => { let n = 0; const id = () => { do n++; while (used.includes(`d${n}`)); return `d${n}`; }; return t.wires.map((w) => ({ id: id(), why: `For ${BUSES[t.kind].name} between ${t.a} and ${t.b}.`, op: { op: 'connection.add', ...w } })); };

/** An interface that is wired in the design, with the lines it has and the lines a member lacks. */
export interface Bus { kind: BusKind; nets: { name: string; pins: string[]; wire: string }[]; members: { ref: string; side: Side; address?: string }[]; lacks: { ref: string; job: string; wire: string }[] }
export function buses(doc: ProjectDoc, lookup: Lookup): Bus[] {
  const alive = { ...doc, connections: doc.connections.filter((c) => [c.from, c.to].every((e) => doc.parts.find((p) => p.ref === e.ref)?.status !== 'rejected')) }; const nets = buildNets(alive, lookup).filter((n) => n.kind === 'signal'); const out: Bus[] = [];
  for (const kind of BUS_KINDS) {
    const left = nets.filter((n) => n.connections[0]!.signal === SIGNAL[kind]); const dev = (n: Net) => n.pins.filter((p) => !isController(p.spec) && !['passive', 'level-shifter', 'connector'].includes(p.spec?.family ?? '')).map((p) => p.ref);
    while (left.length) {
      const g = [left.shift()!]; for (let grew = true; grew && kind !== 'gpio' && kind !== 'pwm' && kind !== 'analog';) { grew = false; const r = new Set(g.flatMap(dev)); for (const n of [...left]) if (dev(n).some((x) => r.has(x))) { g.push(n); left.splice(left.indexOf(n), 1); grew = true; } }
      const refs = [...new Set(g.flatMap((n) => n.pins.map((p) => p.ref)))]; const on = (ref: string, f: Pin['fns'][number]) => g.some((n) => n.pins.some((p) => p.ref === ref && p.info?.fns.includes(f)));
      const lacks = refs.flatMap((ref) => { const p = doc.parts.find((x) => x.ref === ref)!; if (isController(lookup(p.componentId))) return []; return lackOf(kind, pinsOf(p, lookup).pins, (f) => on(ref, f)).map((job) => ({ ref, job, wire: g.find((n) => n.pins.some((x) => x.ref === ref))!.connections[0]!.id })); });
      out.push({ kind, nets: g.map((n) => ({ name: n.name, pins: n.pins.map((p) => `${p.ref} ${p.pin}`), wire: n.connections[0]!.id })), members: refs.map((ref) => { const p = doc.parts.find((x) => x.ref === ref)!; const s = lookup(p.componentId); const a = p.i2cAddress ?? s?.i2cAddresses[0]; return { ref, side: isController(s) ? 'controller' : 'device', ...(kind === 'i2c' && a !== undefined ? { address: `${hex(a)}${p.i2cAddress === undefined ? ', usual' : ''}` } : {}) }; }), lacks });
    }
  }
  return out;
}
