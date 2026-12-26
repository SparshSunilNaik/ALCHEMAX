// Deterministic electrical checks. Each finding says what it looked at, how it decided, what it assumed and what to do.
import { isController, type Basis, type RatingKey } from './catalog.ts';
import { railBudgets, DERATE_PCT, efficiency } from './budget.ts';
import type { ProjectDoc } from './project.ts';
import { asMa, asW, mulDiv, showMa, showV, showW, volts, type MicroV } from './units.ts';
import { buildNets, key, netVolts, pinsOf, type Lookup, type Net, type NetPin } from './wiring.ts';

export const ENGINE_VERSION = '1.0.0';
export type Severity = 'error' | 'warning' | 'unknown' | 'info';
export interface Input { label: string; value: string; basis: Basis }
export interface Finding {
  id: string; rule: string; severity: Severity; title: string; explain: string;
  inputs: Input[]; calc?: string; assumptions: string[]; action: string; refs: string[]; connections: string[];
}
export interface CheckReport { engine: string; findings: Finding[]; counts: Record<Severity, number>; rulesRun: string[]; limits: string }

export const RULES: Record<string, { name: string; how: string }> = {
  'part.identity': { name: 'Exact part chosen', how: 'Every part should name an exact catalogue variant, because ratings belong to variants.' },
  'supply.range': { name: 'Supply voltage range', how: 'Rail voltage must lie within the documented supply range of each part on it.' },
  'net.short': { name: 'Shorted nets', how: 'No net may join a supply to ground, or two different supply voltages.' },
  'pin.exists': { name: 'Pin exists', how: 'Each connected pin must be in the documented pin list of that exact part.' },
  'pin.conflict': { name: 'Pin used twice', how: 'A signal pin should carry one kind of signal and one net name.' },
  'pin.restricted': { name: 'Boot, reserved and special pins', how: 'Pins the documentation marks as boot-strapping, reserved or limited are flagged.' },
  'pin.direction': { name: 'Signal direction', how: 'A net needs something that can drive it, and only one push-pull output.' },
  'logic.level': { name: 'Logic levels', how: 'The driver voltage must not exceed what the receiver tolerates, and should reach 70 % of the receiver logic level.' },
  'analog.interface': { name: 'Analog and digital', how: 'An analog signal needs a pin with a documented ADC function.' },
  'i2c.address': { name: 'I2C addresses', how: 'Two parts on one bus cannot share a 7-bit address.' },
  'i2c.pullup': { name: 'I2C pull-ups', how: 'SDA and SCL need pull-ups. In parallel they must not ask a device to sink over 3 mA.' },
  'i2c.lines': { name: 'I2C line order', how: 'SDA goes to SDA and SCL to SCL.' },
  'spi.select': { name: 'SPI chip select', how: 'Each SPI device on a shared clock needs its own chip-select net.' },
  'uart.cross': { name: 'UART crossover', how: 'TX of one side goes to RX of the other.' },
  'power.budget': { name: 'Rail current', how: `Peak load must fit the source rating. Typical load should stay under ${DERATE_PCT} % of it.` },
  'regulator.headroom': { name: 'Regulator headroom', how: 'Input minus output must exceed the dropout voltage of a linear regulator.' },
  'regulator.heat': { name: 'Regulator heat', how: 'Loss power times thermal resistance gives the temperature rise at the junction.' },
  'gpio.load': { name: 'GPIO load', how: 'Motors, fans and other loads must not hang directly off a GPIO pin.' },
  'led.resistor': { name: 'LED series resistor', how: 'An LED on a GPIO or a rail needs a resistor in its path.' },
  'ground.common': { name: 'Common ground', how: 'Parts that exchange signals need a shared ground net.' },
  'power.connected': { name: 'Power pins connected', how: 'A wired part needs its supply pins connected.' },
  'connector.pins': { name: 'Connector pinout', how: 'Mated connectors of the same type should join like-numbered pins.' },
};

const LIMITS = 'These rules compare stored design data. They do not replace KiCad ERC, measurement or a review by someone qualified, and they cannot see mistakes in the physical wiring.';

const val = (lookup: Lookup, p: NetPin, k: RatingKey, field: 'min' | 'typ' | 'max') => {
  const r = lookup(p.part.componentId)?.ratings[k];
  return r && r.basis !== 'unknown' && r[field] !== undefined ? { v: r[field]!, basis: r.basis } : undefined;
};
const v2 = (n: number) => showV(volts(n));

export function runChecks(doc: ProjectDoc, lookup: Lookup): CheckReport {
  const out: Finding[] = [];
  const seen = new Map<string, number>();
  const push = (f: Omit<Finding, 'id' | 'assumptions' | 'connections' | 'refs' | 'inputs'> & Partial<Finding>) => {
    const base = `${f.rule}:${(f.refs ?? []).join('+')}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    out.push({ assumptions: [], connections: [], refs: [], inputs: [], ...f, id: n > 1 ? `${base}#${n}` : base });
  };
  const nets = buildNets(doc, lookup);
  const active = doc.parts.filter((p) => p.status !== 'rejected');
  const cids = (n: Net) => n.connections.map((c) => c.id);
  const refsOf = (n: Net) => [...new Set(n.pins.map((p) => p.ref))];

  // Part identity
  for (const p of active) {
    if (!p.componentId) push({ rule: 'part.identity', severity: 'unknown', refs: [p.ref], title: `${p.ref} has no exact part yet`, explain: `${p.name} is a placeholder, so its voltage, current and pin ratings are unknown.`, action: 'Pick the exact board or part number in Parts.' });
    else if (!lookup(p.componentId)) push({ rule: 'part.identity', severity: 'unknown', refs: [p.ref], title: `${p.ref} points to a missing catalogue part`, explain: `"${p.componentId}" is not in this catalogue. A similar variant is never substituted.`, action: 'Choose a part that exists, or add this one to the catalogue.' });
  }

  // Supply range by rail assignment
  for (const p of active) {
    const rail = doc.rails.find((r) => r.id === p.railId);
    const spec = lookup(p.componentId);
    if (!rail || !spec) continue;
    const r = spec.ratings.supplyV;
    // Boards often accept a second voltage on a labelled pin, e.g. an UNO takes 7 to 12 V on VIN and 5 V on its 5V pin.
    if (spec.pins.some((x) => x.role !== 'signal' && x.volts !== undefined && volts(x.volts) === volts(rail.volts))) continue;
    if (r && r.basis !== 'unknown' && r.min === undefined && r.max === undefined && r.typ !== undefined) {
      if (Math.abs(rail.volts - r.typ) > Math.abs(r.typ) * 0.05)
        push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], title: `${p.ref} is specified for ${v2(r.typ)}`, explain: `The ${rail.name} rail is ${v2(rail.volts)}. The documentation gives only a nominal voltage, so how far it may deviate is unknown.`, inputs: [{ label: 'Rail voltage', value: v2(rail.volts), basis: rail.basis }, { label: 'Nominal supply', value: v2(r.typ), basis: r.basis }], assumptions: ['5 % deviation from nominal is accepted.'], action: `Supply it with ${v2(r.typ)}.` });
      continue;
    }
    if (!r || r.basis === 'unknown' || (r.min === undefined && r.max === undefined)) {
      if (r || ['passive', 'button', 'encoder', 'connector', 'led'].includes(spec.family) === false)
        push({ rule: 'supply.range', severity: 'unknown', refs: [p.ref], title: `${p.ref} supply range is unknown`, explain: `The catalogue has no documented supply range for ${spec.name}.`, inputs: [{ label: 'Rail', value: `${rail.name}, ${v2(rail.volts)}`, basis: rail.basis }], action: 'Read the supply range in the datasheet and add it to the part.' });
      continue;
    }
    const low = r.min !== undefined && volts(rail.volts) < volts(r.min);
    const high = r.max !== undefined && volts(rail.volts) > volts(r.max);
    if (low || high)
      push({
        rule: 'supply.range', severity: 'error', refs: [p.ref],
        title: high ? `${p.ref} would get too much voltage` : `${p.ref} would not get enough voltage`,
        explain: high ? `${p.name} is rated up to ${v2(r.max!)}. The ${rail.name} rail is ${v2(rail.volts)}, which can destroy it.` : `${p.name} needs at least ${v2(r.min!)}. The ${rail.name} rail is ${v2(rail.volts)}.`,
        inputs: [{ label: 'Rail voltage', value: v2(rail.volts), basis: rail.basis }, { label: 'Rated supply', value: `${r.min ?? '?'} to ${r.max ?? '?'} V${r.note ? ` (${r.note})` : ''}`, basis: r.basis }],
        calc: high ? `${v2(rail.volts)} > ${v2(r.max!)}` : `${v2(rail.volts)} < ${v2(r.min!)}`,
        assumptions: ['The rail sits exactly at its nominal voltage. Real supplies vary by a few percent.'],
        action: high ? 'Move the part to a lower rail or add a regulator.' : 'Move the part to a higher rail or choose a part rated for this one.',
      });
  }

  // Pin-level rules
  const pinUse = new Map<string, { signals: Set<string>; names: Set<string>; conns: string[]; ref: string; pin: string }>();
  for (const c of doc.connections) for (const e of [c.from, c.to]) {
    const u = pinUse.get(key(e)) ?? { signals: new Set(), names: new Set(), conns: [], ref: e.ref, pin: e.pin };
    u.signals.add(c.signal); if (c.net) u.names.add(c.net); u.conns.push(c.id);
    pinUse.set(key(e), u);
  }
  const undocumented = new Set<string>();
  for (const u of pinUse.values()) {
    const part = doc.parts.find((p) => p.ref === u.ref)!;
    const { pins, documented, basis, src } = pinsOf(part, lookup);
    const info = pins.find((p) => p.name === u.pin);
    if (!documented) { undocumented.add(u.ref); continue; }
    if (!info) {
      push({ rule: 'pin.exists', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} has no pin called ${u.pin}`, explain: `The documented pin list for ${part.name} does not include ${u.pin}. It may belong to a different board variant.`, inputs: [{ label: 'Pin list', value: `${pins.length} pins${src ? `, ${src}` : ''}`, basis: basis as Basis }], action: 'Reconnect to a pin that is on the board you actually have.' });
      continue;
    }
    if (info.role === 'nc') push({ rule: 'pin.exists', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is not connected inside`, explain: 'The documentation marks this pin as "no connect".', action: 'Move the wire to a working pin.' });
    if ((u.signals.size > 1 || u.names.size > 1) && info.role === 'signal')
      push({ rule: 'pin.conflict', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is assigned twice`, explain: `This pin is used for ${[...(u.signals.size > 1 ? u.signals : u.names)].join(' and ')}. One pin can do one job at a time.`, action: 'Move one of the signals to a free pin.' });
    if (info.reserved) push({ rule: 'pin.restricted', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is reserved`, explain: info.caution ?? 'The documentation says this pin is used on the board itself.', action: 'Use another pin.' });
    else if (info.strap) push({ rule: 'pin.restricted', severity: 'warning', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is read at boot`, explain: info.caution ?? 'The chip samples this pin at reset to choose its boot mode. A part that pulls it the wrong way can stop the board from starting or flashing.', action: 'Prefer another pin. If you keep it, make sure nothing drives it during reset.' });
    else if (info.caution && info.role === 'signal') push({ rule: 'pin.restricted', severity: 'info', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} has a documented limit`, explain: info.caution, action: 'Check that this use is compatible.' });
  }
  for (const ref of undocumented) push({ rule: 'pin.exists', severity: 'unknown', refs: [ref], title: `${ref} has no documented pins`, explain: 'Connections to it cannot be checked.', action: 'Choose a catalogue part with a pin list, or enter the pins from the datasheet yourself.' });

  // Net-level rules
  for (const net of nets) {
    const roles = (r: string) => net.pins.filter((p) => p.info?.role === r);
    const supplies = netVolts(net);
    const distinct = [...new Set(supplies.map((s) => volts(s.volts)))];
    if (roles('ground').length && (roles('power-out').length || roles('power-in').length)) {
      push({ rule: 'net.short', severity: 'error', refs: refsOf(net), connections: cids(net), title: `${net.name} shorts a supply to ground`, explain: `This net joins ${[...roles('power-out'), ...roles('power-in')].map((p) => `${p.ref} ${p.pin}`).join(', ')} to ${roles('ground').map((p) => `${p.ref} ${p.pin}`).join(', ')}.`, action: 'Remove the wrong wire before applying power.' });
      continue;
    }
    if (distinct.length > 1) push({ rule: 'net.short', severity: 'error', refs: refsOf(net), connections: cids(net), title: `${net.name} joins different supply voltages`, explain: `${supplies.map((s) => `${s.from} is ${v2(s.volts)}`).join(', ')}. Tying them together forces current from one supply into the other.`, action: 'Separate the two supplies.' });
    if (net.kind === 'power' && supplies.length) {
      // What each consumer sees on its supply pin
      for (const p of roles('power-in')) {
        const r = p.spec?.ratings.supplyV;
        const nominal = p.info?.volts;
        if (nominal !== undefined || !r || r.basis === 'unknown') continue;
        const s = supplies[0]!;
        if ((r.max !== undefined && s.volts > r.max) || (r.min !== undefined && s.volts < r.min))
          push({ rule: 'supply.range', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} is wired to ${v2(s.volts)}`, explain: `${p.part.name} is rated for ${r.min ?? '?'} to ${r.max ?? '?'} V, and ${s.from} supplies ${v2(s.volts)}.`, inputs: [{ label: 'Rated supply', value: `${r.min ?? '?'} to ${r.max ?? '?'} V`, basis: r.basis }], action: 'Connect it to a supply within its range.' });
      }
      for (const p of roles('power-in')) {
        const nominal = p.info?.volts;
        if (nominal !== undefined && !distinct.includes(volts(nominal)))
          push({ rule: 'supply.range', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} expects ${v2(nominal)}`, explain: `It is wired to ${supplies.map((s) => `${s.from} at ${v2(s.volts)}`).join(', ')}.`, action: 'Connect it to the supply the pin is labelled for.' });
      }
    }
    // A supply wired to a signal pin drives it just as an output would, only harder.
// Without a source on the net, a supply input still carries the voltage it is labelled for, or that of its part's rail.
    const fed = supplies.length ? supplies : roles('power-in').flatMap((p) => { const v = p.info?.volts ?? doc.rails.find((r) => r.id === p.part.railId)?.volts; return v === undefined ? [] : [{ volts: v, from: `${p.ref} ${p.pin}` }]; });
    const top = fed.reduce<(typeof fed)[number] | undefined>((m, x) => (!m || x.volts > m.volts ? x : m), undefined);
    if (top) for (const p of roles('signal')) {
      if (p.spec?.family === 'level-shifter') continue;
      const tol = val(lookup, p, 'ioMaxV', 'max'); const logic = val(lookup, p, 'logicV', 'typ') ?? val(lookup, p, 'logicV', 'max');
      const inputs: Input[] = [{ label: 'Supply on this net', value: `${v2(top.volts)}, ${top.from}`, basis: 'assumption' }];
      if (tol && volts(top.volts) > volts(tol.v))
        push({ rule: 'logic.level', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} is wired to ${v2(top.volts)}`, explain: `This signal pin is rated for ${v2(tol.v)} at most, and ${top.from} puts ${v2(top.volts)} on it. This can destroy the part.`, inputs: [...inputs, { label: `${p.ref} tolerates up to`, value: v2(tol.v), basis: tol.basis }], calc: `${v2(top.volts)} > ${v2(tol.v)}`, action: 'Remove this wire before applying power.' });
      else if (!tol && logic && volts(top.volts) > volts(logic.v) + 300_000)
        push({ rule: 'logic.level', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} may not survive ${v2(top.volts)}`, explain: `The part runs its signals at ${v2(logic.v)}, and its input limit is not documented here.`, inputs: [...inputs, { label: `${p.ref} logic level`, value: v2(logic.v), basis: logic.basis }], assumptions: ['An input is not assumed to tolerate more than its own logic supply.'], action: 'Look up "absolute maximum input voltage", or remove the wire.' });
    }
    if (net.kind !== 'signal') continue;
    signalNet(net);
  }

  function signalNet(net: Net) {
    const refs = refsOf(net);
    const conns = cids(net);
    const isI2c = net.connections.some((c) => c.signal === 'i2c');
    const isAnalog = net.connections.some((c) => c.signal === 'analog');
    const sig = net.pins.filter((p) => p.info?.role === 'signal');
    const hasShifter = sig.some((p) => p.spec?.family === 'level-shifter');
    // direction
    const outs = sig.filter((p) => p.info!.dir === 'out');
    if (outs.length > 1 && !isI2c) {
      const uart = net.connections.some((c) => c.signal === 'uart') || outs.every((p) => p.info!.fns.includes('uart-tx'));
      push({ rule: uart ? 'uart.cross' : 'pin.direction', severity: 'error', refs, connections: conns, title: uart ? `${net.name} joins two transmitters` : `${net.name} has two outputs`, explain: `${outs.map((p) => `${p.ref} ${p.pin}`).join(' and ')} both drive this net. When they disagree, a large current flows between them.`, action: uart ? 'Swap the wires so each TX goes to the other side\'s RX.' : 'Leave one output, or put a buffer or selector between them.' });
    }
    if (sig.length > 1 && sig.length === net.pins.length && sig.every((p) => p.info!.dir === 'in'))
      push({ rule: 'pin.direction', severity: 'warning', refs, connections: conns, title: `Nothing drives ${net.name}`, explain: `Every pin on this net is an input: ${sig.map((p) => `${p.ref} ${p.pin}`).join(', ')}.`, action: 'Check for swapped wires or an input-only pin used as an output.' });
    // UART swap on multi-function pins
    const u = net.connections.filter((c) => c.signal === 'uart');
    if (u.length) {
      const only = (p: NetPin, f: 'uart-tx' | 'uart-rx') => p.info!.fns.includes(f) && !p.info!.fns.includes(f === 'uart-tx' ? 'uart-rx' : 'uart-tx');
      const tx = outs.length > 1 ? [] : sig.filter((p) => only(p, 'uart-tx'));
      const rx = sig.filter((p) => only(p, 'uart-rx'));
      if (sig.length === 2 && (tx.length === 2 || rx.length === 2)) push({ rule: 'uart.cross', severity: 'error', refs, connections: conns, title: `${net.name} joins two ${tx.length === 2 ? 'TX' : 'RX'} pins`, explain: 'A serial link crosses over: what one side transmits, the other receives.', action: 'Swap the two wires at one end.' });
    }
    // logic levels
    if (!hasShifter && sig.length > 1 && !isAnalog) {
      const lv = sig.map((p) => ({ p, logic: val(lookup, p, 'logicV', 'typ') ?? val(lookup, p, 'logicV', 'max') ?? (isI2c ? pulledTo(p) : undefined), tol: val(lookup, p, 'ioMaxV', 'max') }));
      const missing = lv.filter((x) => !x.logic);
      const reported = new Set<string>();
      for (const d of lv) {
        if (!d.logic || d.p.info!.dir === 'in') continue;
        for (const r of lv) {
          if (r === d || r.p.ref === d.p.ref || r.p.info!.dir === 'out') continue;
          const pair = `${d.p.ref}>${r.p.ref}`;
          if (reported.has(pair)) continue;
          const inputs: Input[] = [{ label: `${d.p.ref} drives at`, value: v2(d.logic.v), basis: d.logic.basis }];
          if (r.tol) inputs.push({ label: `${r.p.ref} tolerates up to`, value: v2(r.tol.v), basis: r.tol.basis });
          if (r.logic) inputs.push({ label: `${r.p.ref} logic level`, value: v2(r.logic.v), basis: r.logic.basis });
          if (r.tol && volts(d.logic.v) > volts(r.tol.v)) {
            reported.add(pair);
            push({ rule: 'logic.level', severity: 'error', refs: [d.p.ref, r.p.ref], connections: conns, title: `${d.p.ref} drives ${r.p.ref} above its limit`, explain: `${d.p.pin} can put ${v2(d.logic.v)} on ${r.p.pin}, which is rated for ${v2(r.tol.v)} at most. This can damage the input.`, inputs, calc: `${v2(d.logic.v)} > ${v2(r.tol.v)}`, assumptions: ['The output swings all the way to its supply.'], action: 'Add a logic-level converter, or run both parts at the same voltage.' });
          } else if (!r.tol && r.logic && volts(d.logic.v) > volts(r.logic.v) + 300_000) {
            reported.add(pair);
            push({ rule: 'logic.level', severity: 'warning', refs: [d.p.ref, r.p.ref], connections: conns, title: `${d.p.ref} may overdrive ${r.p.ref}`, explain: `The driver is at ${v2(d.logic.v)} and the receiver runs at ${v2(r.logic.v)}. The receiver's input limit is not documented here.`, inputs, assumptions: ['An input is not assumed to tolerate more than its own logic supply.'], action: 'Look up "absolute maximum input voltage" for the receiver, or add a level converter.' });
          } else if (r.logic) {
            const need = mulDiv(volts(r.logic.v), 7, 10) as MicroV;
            if (volts(d.logic.v) < need && !isI2c) {
              reported.add(pair);
              push({ rule: 'logic.level', severity: 'warning', refs: [d.p.ref, r.p.ref], connections: conns, title: `${d.p.ref} may be too low for ${r.p.ref} to read as high`, explain: `A typical CMOS input wants 70 % of its supply to read a 1. That is ${showV(need)}, and the driver gives ${v2(d.logic.v)}.`, inputs, calc: `0.7 × ${v2(r.logic.v)} = ${showV(need)}`, assumptions: ['The receiver has a standard CMOS threshold. TTL-compatible inputs accept less; check VIH in its datasheet.'], action: 'Check VIH for the receiver, or use a 5 V buffer with TTL inputs such as 74AHCT125.' });
            }
          }
        }
      }
      if (missing.length && refs.length > 1)
        push({ rule: 'logic.level', severity: 'unknown', refs: [...new Set(missing.map((m) => m.p.ref))], connections: conns, title: `Logic level on ${net.name} is not fully known`, explain: `No documented logic level for ${[...new Set(missing.map((m) => m.p.ref))].join(', ')}, so this net was not cleared.`, action: 'Add the logic voltage from the datasheet.' });
    }
    // analog
    if (isAnalog || sig.some((p) => p.info!.fns.includes('analog-out'))) {
      for (const p of sig) {
        if (!isController(p.spec)) continue;
        if (!p.info!.fns.includes('adc')) push({ rule: 'analog.interface', severity: 'error', refs, connections: conns, title: `${p.ref} ${p.pin} cannot read an analog voltage`, explain: p.spec?.family === 'raspberry-pi' ? 'Raspberry Pi header pins are digital only. There is no ADC on the board.' : 'The documented functions of this pin do not include an ADC input.', action: 'Use an ADC-capable pin, or add an ADC chip.' });
      }
    }
    // I2C
    // On a controller, "can do I2C" says nothing. Only a declared bus or a module's own I2C pin makes this an I2C net.
    const onBus = isI2c || (!net.connections.some((c) => c.signal === 'spi') && sig.some((p) => !isController(p.spec) && (dedicated(p, 'i2c-sda') || dedicated(p, 'i2c-scl'))));
    const sda = onBus ? sig.filter((p) => dedicated(p, 'i2c-sda')) : [];
    const scl = onBus ? sig.filter((p) => dedicated(p, 'i2c-scl')) : [];
    if (sda.length && scl.length) push({ rule: 'i2c.lines', severity: 'error', refs, connections: conns, title: `${net.name} joins SDA to SCL`, explain: `${sda.map((p) => `${p.ref} ${p.pin}`).join(', ')} is data and ${scl.map((p) => `${p.ref} ${p.pin}`).join(', ')} is clock.`, action: 'Swap the two wires at one end.' });
    if (onBus) i2cPullups(net, refs, conns);
    if (sda.length && !scl.length) {
      const byAddr = new Map<number, { ref: string; basis: Basis }[]>();
      for (const p of sda) {
        const list = p.spec?.i2cAddresses ?? [];
        const a = p.part.i2cAddress ?? list[0];
        if (a === undefined) {
          if (!isController(p.spec) && !['level-shifter', 'connector', 'passive'].includes(p.spec?.family ?? 'passive')) push({ rule: 'i2c.address', severity: 'unknown', refs: [p.ref], connections: conns, title: `${p.ref} has no known I2C address`, explain: 'An address clash on this bus cannot be ruled out.', action: 'Find the 7-bit address in the datasheet, or scan the bus on the bench.' });
          continue;
        }
        if (p.part.i2cAddress !== undefined && list.length && !list.includes(p.part.i2cAddress)) push({ rule: 'i2c.address', severity: 'error', refs: [p.ref], connections: conns, title: `${p.ref} cannot use address ${hex(p.part.i2cAddress)}`, explain: `The documented addresses are ${list.map(hex).join(', ')}.`, action: 'Pick one of the documented addresses.' });
        byAddr.set(a, [...(byAddr.get(a) ?? []), { ref: p.ref, basis: p.part.i2cAddress !== undefined ? 'user' : 'assumption' }]);
      }
      for (const [a, who] of byAddr) if (who.length > 1) {
        const alt = who.map((w) => ({ ref: w.ref, free: (lookup(doc.parts.find((p) => p.ref === w.ref)?.componentId)?.i2cAddresses ?? []).filter((x) => x !== a && !byAddr.has(x)) })).find((x) => x.free.length);
        push({ rule: 'i2c.address', severity: 'error', refs: who.map((w) => w.ref), connections: conns, title: `I2C address ${hex(a)} is used by ${who.map((w) => w.ref).join(' and ')}`, explain: 'Both parts would answer at once and corrupt every transfer.', inputs: who.map((w) => ({ label: w.ref, value: hex(a), basis: w.basis })), assumptions: who.some((w) => w.basis === 'assumption') ? ['Parts without a set address are taken at their factory default.'] : [], action: alt ? `Set ${alt.ref} to ${alt.free.map(hex).join(' or ')}.` : 'Use a second I2C bus or an I2C multiplexer.' });
      }
      for (const p of sda) if (p.part.qty > 1 && p.spec && ((p.spec.i2cAddresses.length) || p.part.i2cAddress !== undefined)) push({ rule: 'i2c.address', severity: 'error', refs: [p.ref], connections: conns, title: `${p.part.qty} × ${p.ref} share one address`, explain: 'Identical modules answer at the same address unless each is configured differently.', action: 'List each module as its own part and give each an address.' });
    }
  }

  /** Many I2C breakouts pull SDA and SCL up to whatever feeds them, so their bus voltage is their supply voltage. */
  function pulledTo(p: NetPin): { v: number; basis: Basis } | undefined {
    const pull = p.spec?.ratings.busPullupOhm;
    if (!pull || pull.basis === 'unknown') return undefined;
    const fed = nets.find((n) => n.kind === 'power' && n.pins.some((x) => x.ref === p.ref && x.info?.role === 'power-in'));
    const v = (fed && netVolts(fed)[0]?.volts) ?? doc.rails.find((r) => r.id === p.part.railId)?.volts;
    return v === undefined ? undefined : { v, basis: 'assumption' };
  }

  function dedicated(p: NetPin, f: 'i2c-sda' | 'i2c-scl') {
    const other = f === 'i2c-sda' ? 'i2c-scl' : 'i2c-sda';
    return p.info!.fns.includes(f) && !p.info!.fns.includes(other);
  }

  function i2cPullups(net: Net, refs: string[], conns: string[]) {
    const pulls: { ref: string; ohm: number; basis: Basis }[] = [];
    for (const p of net.pins) {
      const b = p.spec?.ratings.busPullupOhm;
      if (b && b.basis !== 'unknown' && (b.typ ?? b.max) !== undefined) pulls.push({ ref: p.ref, ohm: (b.typ ?? b.max)!, basis: b.basis });
      if (p.info?.role === 'passive' && p.spec?.family === 'passive') {
        const other = nets.find((n) => n !== net && n.kind === 'power' && n.pins.some((q) => q.ref === p.ref));
        const ohm = p.part.ohms ?? p.spec.ratings.resistanceOhm?.typ;
        if (other && ohm) pulls.push({ ref: p.ref, ohm, basis: p.part.ohms ? 'user' : 'verified' });
      }
    }
    if (!pulls.length) {
      push({ rule: 'i2c.pullup', severity: 'warning', refs, connections: conns, title: `${net.name} has no known pull-up`, explain: 'I2C devices only pull the line low. Without a resistor to the logic supply it never returns high, and the bus does not work.', assumptions: ['No pull-up is documented for these modules. Some breakouts carry one that is not recorded here.'], action: 'Check the module schematics. If there is none, add about 4.7 kΩ from SDA and SCL to the 3.3 V rail.' });
      return;
    }
    const logic = net.pins.map((p) => val(lookup, p, 'logicV', 'typ')).filter((x) => !!x).map((x) => x!.v);
    const v = logic.length ? Math.max(...logic) : 3.3;
    const req = 1 / pulls.reduce((s, p) => s + 1 / p.ohm, 0);
    const sink = ((v - 0.4) / req) * 1000;
    if (sink > 3) push({ rule: 'i2c.pullup', severity: 'warning', refs: pulls.map((p) => p.ref), connections: conns, title: `Pull-ups on ${net.name} are too strong together`, explain: `${pulls.length} pull-ups in parallel come to ${Math.round(req)} Ω. Each device must then sink ${sink.toFixed(2)} mA, and standard I2C guarantees 3 mA.`, inputs: pulls.map((p) => ({ label: p.ref, value: `${p.ohm} Ω`, basis: p.basis })), calc: `(${v} V − 0.4 V) / ${Math.round(req)} Ω = ${sink.toFixed(2)} mA`, assumptions: [logic.length ? 'Pull-ups go to the highest logic supply on the net.' : 'Pull-ups go to 3.3 V.'], action: 'Remove the pull-ups from one of the modules.' });
  }

  // SPI chip selects
  for (const net of nets) {
    if (net.connections.some((c) => c.signal === 'i2c')) continue; // many modules share one clock pin between I2C and SPI
    const devs = net.pins.filter((p) => p.info?.fns.includes('spi-sck') && !isController(p.spec));
    if (devs.length < 2) continue;
    const cs = devs.map((d) => ({ ref: d.ref, net: nets.find((n) => n.pins.some((p) => p.ref === d.ref && p.info?.fns.includes('spi-cs'))) }));
    for (const c of cs) if (!c.net) push({ rule: 'spi.select', severity: 'error', refs: [c.ref], connections: cids(net), title: `${c.ref} has no chip select`, explain: 'Devices that share SCK listen only when their own select line is low.', action: `Wire the CS pin of ${c.ref} to its own GPIO.` });
    const groups = new Map<Net, string[]>();
    for (const c of cs) if (c.net) groups.set(c.net, [...(groups.get(c.net) ?? []), c.ref]);
    for (const [n, who] of groups) if (who.length > 1) push({ rule: 'spi.select', severity: 'error', refs: who, connections: cids(n), title: `${who.join(' and ')} share a chip select`, explain: 'Both would respond at once and fight over the data line.', action: 'Give each device its own chip-select GPIO.' });
  }

  // Rails
  for (const b of railBudgets(doc, lookup)) {
    const r = b.rail;
    const refs = b.loads.map((l) => l.ref);
    if (b.error) { push({ rule: 'power.budget', severity: 'error', refs: [], title: `${r.name}: ${b.error.toLowerCase()}`, explain: 'The rails cannot be added up until the loop is removed.', action: 'Correct the input rail of one of them.' }); continue; }
    if (b.unknown.length) push({ rule: 'power.budget', severity: 'unknown', refs: [...new Set(b.unknown)], title: `${r.name} total is incomplete`, explain: `No current figure for ${[...new Set(b.unknown)].join(', ')}. The totals below leave them out, so the real load is higher.`, action: 'Add typical and peak current from the datasheet, or measure them.' });
    const inputs: Input[] = [{ label: 'Typical load', value: showMa(b.typ), basis: 'calculated' }, { label: 'Peak load', value: showMa(b.peak), basis: 'calculated' }];
    if (b.capacity === null) {
      if (b.loads.length) push({ rule: 'power.budget', severity: 'unknown', refs, title: `${r.name} has no source rating`, explain: `The rail needs ${showMa(b.peak)} at peak, but its supply limit is not recorded.`, inputs, action: 'Enter what the supply can deliver.' });
    } else {
      inputs.push({ label: 'Source rating', value: showMa(b.capacity), basis: r.basis });
      const limit = mulDiv(b.capacity, DERATE_PCT, 100);
      const peakAssume = ['All peaks happen at the same moment. That is pessimistic and intended.'];
      if (b.peak > b.capacity) push({ rule: 'power.budget', severity: 'error', refs, title: `${r.name} is overloaded at peak`, explain: `Loads can ask for ${showMa(b.peak)} and the source is rated for ${showMa(b.capacity)}. Expect resets or a hot supply.`, inputs, calc: `${showMa(b.peak)} − ${showMa(b.capacity)} = ${showMa((b.peak - b.capacity) as typeof b.peak)} over`, assumptions: peakAssume, action: 'Use a stronger supply, or move loads to another rail.' });
      else if (b.typ > limit) push({ rule: 'power.budget', severity: 'warning', refs, title: `${r.name} runs close to its limit`, explain: `Typical load is ${showMa(b.typ)}, above ${DERATE_PCT} % of the source rating.`, inputs, calc: `${DERATE_PCT} % × ${showMa(b.capacity)} = ${showMa(limit as typeof b.typ)}`, assumptions: [`Continuous load is kept under ${DERATE_PCT} % of the rating.`], action: 'Choose a source with more margin.' });
    }
    if (r.source === 'regulator') {
      const input = doc.rails.find((x) => x.id === r.inputRailId);
      const spec = lookup(doc.parts.find((p) => p.ref === r.partRef)?.componentId);
      const pr = r.partRef ? [r.partRef] : [];
      if (!input) { push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} has no input rail`, explain: 'Headroom and heat cannot be worked out.', action: 'Set which rail feeds this regulator.' }); continue; }
      const vin = volts(input.volts); const vout = volts(r.volts);
      const vr = spec?.ratings.supplyV;
      if (vr && vr.basis !== 'unknown' && !spec?.pins.some((x) => x.role !== 'signal' && x.volts !== undefined && volts(x.volts) === volts(input.volts)) && ((vr.max !== undefined && input.volts > vr.max) || (vr.min !== undefined && input.volts < vr.min)))
        push({ rule: 'supply.range', severity: 'error', refs: pr, title: `${r.partRef} input is out of range`, explain: `${input.name} is ${v2(input.volts)}. The regulator accepts ${vr.min ?? '?'} to ${vr.max ?? '?'} V.`, inputs: [{ label: 'Input range', value: `${vr.min ?? '?'} to ${vr.max ?? '?'} V`, basis: vr.basis }], action: 'Use a regulator rated for this input.' });
      if (r.conversion === 'linear') {
        const drop = vin - vout;
        const d = spec?.ratings.dropoutV;
        const need = d && d.basis !== 'unknown' ? (d.max ?? d.typ) : undefined;
        if (drop <= 0) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} cannot be made from ${input.name}`, explain: `A linear regulator only steps down. The input is ${showV(vin)} and the output is ${showV(vout)}.`, action: 'Use a higher input, or a boost converter.' });
        else if (need === undefined) push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} dropout is unknown`, explain: `There is ${showV(drop as MicroV)} between input and output. Whether that is enough depends on the regulator.`, action: 'Look up "dropout voltage" at your load current.' });
        else if (drop < volts(need)) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} would fall out of regulation`, explain: `The regulator needs ${v2(need)} between input and output and gets ${showV(drop as MicroV)}.`, inputs: [{ label: 'Dropout', value: v2(need), basis: d!.basis }], calc: `${showV(vin)} − ${showV(vout)} = ${showV(drop as MicroV)} < ${v2(need)}`, action: 'Raise the input voltage or use a low-dropout part.' });
      }
      const loss = b.lossPeak;
      if (loss !== null && loss > 0) {
        const th = spec?.ratings.thetaJaCW; const theta = th && th.basis !== 'unknown' ? (th.typ ?? th.max) : undefined;
        const tj = spec?.ratings.tjMaxC; const tjMax = tj && tj.basis !== 'unknown' ? (tj.max ?? tj.typ) : undefined;
        const ambient = 40;
        const effNote = r.conversion === 'switching' ? efficiency(r, lookup, doc) : null;
        const assumptions = [`${ambient} °C air around the part`, ...(effNote?.basis === 'assumption' ? [`${effNote.pct} % converter efficiency`] : []), ...(tjMax === undefined ? ['125 °C junction limit'] : [])];
        const inputs2: Input[] = [{ label: 'Heat at peak', value: showW(loss), basis: 'calculated' }];
        if (theta !== undefined) {
          inputs2.push({ label: 'Thermal resistance', value: `${theta} °C/W`, basis: th!.basis });
          const t = ambient + asW(loss) * theta;
          const lim = tjMax ?? 125;
          if (t > lim) push({ rule: 'regulator.heat', severity: 'error', refs: pr, title: `${r.partRef ?? r.name} would overheat`, explain: `It has to turn ${showW(loss)} into heat, which takes the junction to about ${Math.round(t)} °C. The limit is ${lim} °C.`, inputs: inputs2, calc: `${ambient} + ${asW(loss).toFixed(2)} W × ${theta} °C/W = ${Math.round(t)} °C`, assumptions, action: 'Use a switching regulator, lower the input voltage, or add a heatsink.' });
          else if (t > lim - 30) push({ rule: 'regulator.heat', severity: 'warning', refs: pr, title: `${r.partRef ?? r.name} will run hot`, explain: `The junction reaches about ${Math.round(t)} °C at peak load.`, inputs: inputs2, calc: `${ambient} + ${asW(loss).toFixed(2)} W × ${theta} °C/W = ${Math.round(t)} °C`, assumptions, action: 'Give it copper area and airflow, and measure it.' });
        } else if (loss > 500_000 && r.conversion === 'linear') push({ rule: 'regulator.heat', severity: 'warning', refs: pr, title: `${r.name} regulator turns ${showW(loss)} into heat`, explain: 'More than half a watt in a small package gets hot. Its thermal resistance is not recorded, so the temperature is unknown.', inputs: inputs2, calc: `(${showV(vin)} − ${showV(vout)}) × ${showMa(b.peak)}`, assumptions, action: 'Look up thermal resistance, or use a switching regulator.' });
      }
    }
  }

  // Loads on GPIO, LEDs
  for (const net of nets) {
    const gpio = net.pins.filter((p) => isController(p.spec) && p.info?.role === 'signal');
    for (const p of net.pins) {
      const direct = p.spec && ((p.spec.family === 'motor' && !p.info?.fns.length && p.info?.role !== 'ground' && !p.spec.interfaces.length) || (p.spec.family === 'fan' && p.info?.role === 'power-in'));
      if (gpio.length && direct) push({ rule: 'gpio.load', severity: 'error', refs: [gpio[0]!.ref, p.ref], connections: cids(net), title: `${p.ref} is powered from a GPIO pin`, explain: `Motors and fans draw far more than a logic pin can give, and kick back voltage when switched off. This would damage ${gpio[0]!.ref}.`, action: 'Drive it through a motor driver or a transistor with a flyback diode, on its own supply.' });
    }
    for (const g of gpio) {
      const lim = val(lookup, g, 'gpioMaxMa', 'max') ?? val(lookup, g, 'gpioMaxMa', 'typ');
      for (const p of net.pins) if (p.info?.role === 'power-in' && p.part.typMa !== undefined && lim && p.part.typMa > lim.v)
        push({ rule: 'gpio.load', severity: 'error', refs: [g.ref, p.ref], connections: cids(net), title: `${p.ref} asks ${g.ref} ${g.pin} for too much current`, explain: `The load is ${p.part.typMa} mA and the pin is rated for ${lim.v} mA.`, inputs: [{ label: 'Pin limit', value: `${lim.v} mA`, basis: lim.basis }], action: 'Switch the load with a transistor.' });
    }
  }
  for (const p of active) {
    if (lookup(p.componentId)?.family !== 'led') continue;
    const mine = nets.filter((n) => n.pins.some((x) => x.ref === p.ref));
    if (mine.length < 2) continue;
    if (!mine.some((n) => n.pins.some((x) => x.ref !== p.ref && x.spec?.family === 'passive' && /resist/i.test(x.spec.name))))
      push({ rule: 'led.resistor', severity: 'error', refs: [p.ref], connections: mine.flatMap(cids), title: `${p.ref} has no series resistor`, explain: 'An LED does not limit its own current. Straight across a pin or supply it burns out, and can take the pin with it.', action: 'Add a resistor in series. For a red LED at 3.3 V, 330 Ω gives roughly 4 mA.' });
  }

  // Grounds and supply pins
  const groundNets = nets.filter((n) => n.kind === 'ground');
  const wired = active.filter((p) => nets.some((n) => n.pins.some((x) => x.ref === p.ref)));
  const groundOf = (ref: string) => groundNets.filter((n) => n.pins.some((x) => x.ref === ref));
  for (const p of wired) {
    const { pins } = pinsOf(p, lookup);
    if (pins.some((x) => x.role === 'ground') && !groundOf(p.ref).length)
      push({ rule: 'ground.common', severity: 'error', refs: [p.ref], title: `${p.ref} has no ground connection`, explain: 'Current needs a way back. Without ground the part has no reference, and signals may push current through its input protection.', action: `Connect a ground pin of ${p.ref} to the common ground.` });
    const pin = pins.filter((x) => x.role === 'power-in');
    if (pin.length && !nets.some((n) => n.kind === 'power' && n.pins.some((x) => x.ref === p.ref && (x.info?.role === 'power-in' || (isController(lookup(p.componentId)) && x.info?.role === 'power-out')))))
      push({ rule: 'power.connected', severity: isController(lookup(p.componentId)) ? 'info' : 'warning', refs: [p.ref], title: `${p.ref} has no supply wired`, explain: isController(lookup(p.componentId)) ? 'That is fine if the board is powered over its USB connector.' : `None of its supply pins (${pin.map((x) => x.name).join(', ')}) is connected.`, action: 'Wire the supply pin, or note how the part gets power.' });
  }
  const reportedPairs = new Set<string>();
  for (const net of nets) {
    if (net.kind !== 'signal') continue;
    const refs = refsOf(net).filter((r) => groundOf(r).length);
    for (let i = 1; i < refs.length; i++) {
      const a = refs[0]!; const b = refs[i]!; const pair = [a, b].sort().join();
      if (groundOf(a).some((g) => groundOf(b).includes(g)) || reportedPairs.has(pair)) continue;
      reportedPairs.add(pair);
      push({ rule: 'ground.common', severity: 'error', refs: [a, b], connections: cids(net), title: `${a} and ${b} do not share a ground`, explain: `They exchange signals on ${net.name}, but their grounds are on separate nets.`, assumptions: [`${a} and ${b} are not joined through a USB cable or a shared supply that is missing here.`], action: 'Join the two ground nets.' });
    }
  }

  // Mated connectors
  for (const c of doc.connections) {
    const a = doc.parts.find((p) => p.ref === c.from.ref)!; const b = doc.parts.find((p) => p.ref === c.to.ref)!;
    if (a.ref !== b.ref && a.componentId && a.componentId === b.componentId && lookup(a.componentId)?.family === 'connector' && c.from.pin !== c.to.pin)
      push({ rule: 'connector.pins', severity: 'warning', refs: [a.ref, b.ref], connections: [c.id], title: `${a.ref} pin ${c.from.pin} goes to ${b.ref} pin ${c.to.pin}`, explain: 'Cables between matching connectors usually join like-numbered pins. A crossed pair can put supply on a signal.', action: 'Confirm this crossover is intended.' });
  }

  const order: Record<Severity, number> = { error: 0, warning: 1, unknown: 2, info: 3 };
  out.sort((x, y) => order[x.severity] - order[y.severity] || x.id.localeCompare(y.id));
  const counts = { error: 0, warning: 0, unknown: 0, info: 0 };
  for (const f of out) counts[f.severity]++;
  return { engine: ENGINE_VERSION, findings: out, counts, rulesRun: Object.keys(RULES), limits: LIMITS };
}
export const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;
export { asMa };
