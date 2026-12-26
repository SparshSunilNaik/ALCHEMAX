// Proposals made by rules, without any language model. Each one follows from the stored design, so the same design always gives the same proposal.
import { runChecks } from './checks.ts';
import { pinsHeader } from './firmware.ts';
import type { Op, ProposalInput, ProposalItem } from './proposal.ts';
import type { ProjectDoc } from './project.ts';
import { stagesFor } from './stages.ts';
import { buildNets, pinsOf, type Lookup } from './wiring.ts';

export const TOPICS = {
  fixes: { name: 'Repair what the rules found', about: 'Resistors, rails and wires that would settle a finding' },
  tests: { name: 'Plan the measurements', about: 'One check for every open question and every rail' },
  assembly: { name: 'Plan the assembly', about: 'Bench steps in a careful order, from power off to first power-up' },
  stages: { name: 'Plan the stages', about: 'From requirements to a decision about portable use. Only you close a stage' },
  firmware: { name: 'Plan the firmware', about: 'A pin map from the wiring, and logic to test before a board exists' },
} as const;
export type Topic = keyof typeof TOPICS;
const R4K7 = 'yageo-cfr-25jb-52-4k7'; const R330 = 'yageo-cfr-25jb-52-330r';

export function advise(doc: ProjectDoc, lookup: Lookup, topic: Topic): ProposalInput | null {
  const items: ProposalItem[] = []; const add = (id: string, op: Op, why: string) => { if (items.length < 60) items.push({ id, op, why }); };
  const parts = doc.parts.filter((p) => p.status !== 'rejected'); const used = new Set(doc.parts.map((p) => p.ref)); const free = (k: string) => { let n = 1; while (used.has(`${k}${n}`)) n++; used.add(`${k}${n}`); return `${k}${n}`; };
  const r = runChecks(doc, lookup); const nets = buildNets(doc, lookup); const wire = (id: string) => doc.connections.find((c) => c.id === id); let n = 0; const id = (k: string) => `${k}-${++n}`;
  if (topic === 'stages') {
    const have = new Set(doc.milestones.map((m) => m.id)); for (const { status: _s, basis: _b, ...stage } of stagesFor(doc, lookup)) if (!have.has(stage.id)) add(stage.id, { op: 'stage.add', stage }, stage.goal);
    return items.length ? { title: TOPICS.stages.name, reason: 'A usual order for a first hardware build. Change the wording to fit yours.', items } : null;
  }
  if (topic === 'fixes') {
    for (const f of r.findings) {
      if (f.rule === 'led.resistor' && f.severity === 'error' && lookup(R330)) {
        const led = f.refs[0]!; const w = f.connections.map(wire).find((c) => c && [c.from, c.to].some((e) => e.ref === led && e.pin === 'A')); if (!w) continue;
        const [d, src] = w.from.ref === led ? [w.from, w.to] : [w.to, w.from]; const ref = free('R');
        add(id('cut'), { op: 'connection.remove', id: w.id }, `${led} is wired without a resistor.`); add(id('res'), { op: 'part.add', ref, componentId: R330, role: `Limits the current through ${led}`, qty: 1 }, '330 Ω gives a few milliamps from 3.3 V or 5 V, which is enough for an indicator.');
        add(id('wire'), { op: 'connection.add', from: src, to: { ref, pin: '1' }, signal: w.signal, ...(w.net ? { net: w.net } : {}) }, 'The resistor goes in the path of the LED.'); add(id('wire'), { op: 'connection.add', from: { ref, pin: '2' }, to: d, signal: w.signal }, 'The resistor goes in the path of the LED.');
      }
      if (f.rule === 'supply.range' && f.severity === 'error' && f.refs.length === 1) {
        const p = parts.find((x) => x.ref === f.refs[0]); const s = lookup(p?.componentId)?.ratings.supplyV; if (!p || !s || s.basis === 'unknown' || s.min === undefined || s.max === undefined) continue;
        const rail = doc.rails.find((x) => x.id !== p.railId && x.volts >= s.min! && x.volts <= s.max!); if (rail) add(id('rail'), { op: 'part.set', ref: p.ref, railId: rail.id }, `${rail.name} is inside the documented range of ${s.min} to ${s.max} V. Any wire to the old rail has to move as well.`);
      }
      if (f.rule === 'ground.common') { const g = parts.map((p) => ({ p, pin: pinsOf(p, lookup).pins.find((x) => x.role === 'ground')?.name })).filter((x) => x.pin); const a = g.find((x) => f.refs.includes(x.p.ref)); const b = g.find((x) => x.p.ref !== a?.p.ref && nets.some((net) => net.kind === 'ground' && net.pins.some((q) => q.ref === x.p.ref))) ?? g.find((x) => x.p.ref !== a?.p.ref); if (a && b) add(id('gnd'), { op: 'connection.add', from: { ref: a.p.ref, pin: a.pin! }, to: { ref: b.p.ref, pin: b.pin! }, signal: 'ground' }, 'Signals and supplies need a shared reference.'); }
      if (f.rule === 'i2c.pullup' && /no pull-up/i.test(f.title) && lookup(R4K7)) {
        const net = nets.find((x) => x.connections.some((c) => f.connections.includes(c.id))); const hub = net?.pins.find((p) => ['esp32-board', 'arduino-board', 'rp2-board', 'sbc'].includes(p.spec?.family ?? '')); const v = hub?.spec?.ratings.logicV?.typ; const src = hub?.spec?.pins.find((x) => (x.role === 'power-out' || x.role === 'power-in') && x.volts !== undefined && v !== undefined && Math.abs(x.volts - v) < 0.05); if (!hub || !src) continue; const ref = free('R');
        add(id('pull'), { op: 'part.add', ref, componentId: R4K7, role: `Pull-up for ${net!.name}`, qty: 1 }, 'I2C lines are only ever pulled low, so something has to pull them up.'); add(id('wire'), { op: 'connection.add', from: { ref, pin: '1' }, to: { ref: hub.ref, pin: hub.pin }, signal: 'i2c' }, 'One end on the line.'); add(id('wire'), { op: 'connection.add', from: { ref, pin: '2' }, to: { ref: hub.ref, pin: src.name }, signal: 'power' }, 'The other end on the supply of the pin, never on a higher one.');
      }
      if (f.rule === 'uart.cross') { const ws = f.connections.map(wire).filter((x) => !!x); const w = ws[0]; if (!w || ws.length !== 1) continue; const other = (e: { ref: string; pin: string }) => { const p = parts.find((x) => x.ref === e.ref); const pins = p ? pinsOf(p, lookup).pins : []; const me = pins.find((x) => x.name === e.pin); const want = me?.fns.includes('uart-tx') ? 'uart-rx' : 'uart-tx'; return pins.find((x) => x.fns.includes(want) && !x.fns.includes(want === 'uart-rx' ? 'uart-tx' : 'uart-rx'))?.name; }; const pin = other(w.to); if (pin) { add(id('cut'), { op: 'connection.remove', id: w.id }, 'Transmit is wired to transmit, or receive to receive.'); add(id('wire'), { op: 'connection.add', from: w.from, to: { ref: w.to.ref, pin }, signal: 'uart' }, 'Transmit goes to receive.'); } }
    }
  }
  if (topic === 'tests') {
    const has = (t: string) => doc.checks.some((c) => c.text.toLowerCase() === t.toLowerCase()); const test = (k: string, text: string, method: 'inspection' | 'measurement', why: string, expected?: string) => { if (!has(text)) add(id(k), { op: 'check.add', text, method, ...(expected ? { expected } : {}) }, why); };
    if (doc.rails.length) test('short', 'Measure the resistance from every supply rail to ground with power off', 'measurement', 'A short is cheapest to find before power is applied.', 'Clearly above 0 Ω. A rising value is a charging capacitor.');
    for (const x of doc.rails) test('rail', `Measure the ${x.name} rail with nothing else connected`, 'measurement', 'Every other check on this rail trusts its voltage.', `${x.volts} V within 5 %`);
    for (const f of r.findings.filter((x) => x.severity === 'unknown')) test('open', `${f.title}: find out`, /budget|range|headroom|load/.test(f.rule) ? 'measurement' : 'inspection', `${f.explain} ${f.action}`.slice(0, 900));
  }
  if (topic === 'assembly') return assemblyPlan(doc, lookup);
  if (topic === 'firmware') {
    const path = doc.firmware?.framework === 'arduino' ? 'firmware/pins.h' : doc.firmware?.framework === 'micropython' ? null : 'src/pins.h'; const mcu = parts.find((p) => ['esp32-board', 'arduino-board', 'rp2-board'].includes(lookup(p.componentId)?.family ?? ''));
    if (mcu && path && doc.connections.some((c) => [c.from.ref, c.to.ref].includes(mcu.ref))) add(id('pins'), { op: 'firmware.file', path, text: pinsHeader(doc, lookup), replaces: null }, 'The pin numbers come from the wiring, so firmware and drawing cannot disagree.');
    if (mcu) for (const [k, text] of [['start', 'The firmware drives every output to a safe level before it does anything else'], ['stuck', 'The firmware keeps working when a sensor does not answer'], ['debounce', 'One press of a button counts once']] as const) if (!doc.requirements.some((q) => q.text === text) && (k !== 'debounce' || parts.some((p) => ['button', 'encoder'].includes(lookup(p.componentId)?.family ?? '')))) add(id(k), { op: 'requirement.add', text, kind: 'software', priority: 'should' }, k === 'start' ? 'Pins float for a moment after reset.' : k === 'stuck' ? 'Loose wires are common on a bench.' : 'Contacts bounce for a few milliseconds.');
  }
  return items.length ? { title: TOPICS[topic].name, reason: 'Worked out by rules from the stored design. No language model was involved.', items } : null;
}

/** Bench steps with their parts, wires, tools and expected readings. Low voltage only. */
export function assemblyPlan(doc: ProjectDoc, lookup: Lookup): ProposalInput | null {
  const parts = doc.parts.filter((p) => p.status !== 'rejected'); const items: ProposalItem[] = []; const have = new Set(doc.steps.map((s) => s.id)); let last: string | null = null; if (!parts.length) return null;
  const nets = buildNets(doc, lookup); const top = Math.max(0, ...doc.rails.map((r) => Math.abs(r.volts))); if (top > 24) return null;
  const step = (sid: string, s: Omit<Extract<Op, { op: 'step.add' }>['step'], 'id' | 'needs'>, why: string) => { if (have.has(sid) || items.length >= 60) return; items.push({ id: sid, op: { op: 'step.add', step: { id: sid, ...s, ...(last ? { needs: [last] } : {}) } }, why }); last = sid; };
  const label = (e: { ref: string; pin: string }) => { const p = doc.parts.find((x) => x.ref === e.ref)!; const pos = pinsOf(p, lookup).pins.find((x) => x.name === e.pin)?.pos; return `${p.ref} ${e.pin}${pos ? ` (position ${pos})` : ''}`; };
  step('plan-off', { title: 'Disconnect every power source', detail: 'Unplug USB and the bench supply. Clear the bench of loose metal.', purpose: 'Wiring under power is how parts and ports get damaged.', tools: ['None'], view: 'electrical', criteria: ['Every supply is unplugged at the wall or at its connector', 'Nothing is lit'] }, 'The first step of every session.');
  step('plan-parts', { title: 'Compare the parts with the list', detail: 'Read the printing on each part and compare it with the part number in the project. Find pin 1 on each one.', purpose: 'A different variant can have other pins or another voltage.', parts: parts.map((p) => p.ref).slice(0, 40), tools: ['Magnifier'], view: 'exploded', criteria: ['Each part number matches', 'Pin 1 is found on every part'], note: 'Write down any variant that differs. The rules only know the part in the project.' }, 'All checks rest on the exact variant.');
  const rank = (s: string) => (s === 'ground' ? 0 : s === 'power' ? 1 : 2); const groups = new Map<string, typeof doc.connections>();
  const live = new Set(parts.map((p) => p.ref)); for (const c of [...doc.connections].filter((x) => live.has(x.from.ref) && live.has(x.to.ref)).sort((a, b) => rank(a.signal) - rank(b.signal))) { const net = nets.find((x) => x.connections.includes(c)); const k = rank(c.signal) === 2 ? net?.name ?? 'Signals' : c.signal === 'ground' ? 'Ground' : net?.name ?? 'Power'; groups.set(k, [...(groups.get(k) ?? []), c]); }
  let g = 0; for (const [name, cs] of groups) { const kind = rank(cs[0]!.signal); const open = cs.filter((c) => c.status === 'provisional').length;
    step(`plan-wire-${++g}`, { title: kind === 0 ? 'Connect the grounds' : kind === 1 ? `Connect the supply ${name}` : `Connect ${name}`, detail: cs.map((c) => `${label(c.from)} to ${label(c.to)}`).join('. ').slice(0, 1900) + '.', purpose: kind === 0 ? 'Every voltage is measured against ground, so it comes first.' : kind === 1 ? 'Supplies come before signals, so no signal pin feeds an unpowered part.' : 'Signals come last.', parts: [...new Set(cs.flatMap((c) => [c.from.ref, c.to.ref]))].slice(0, 40), tools: ['Multimeter with continuity beeper'], connections: cs.map((c) => c.id).slice(0, 60), view: 'electrical', ...(open ? { warning: `${open} of these connections are provisional. Compare them with both datasheets first.` } : {}), criteria: ['The meter beeps between the pins named here', 'It stays silent to the neighbouring pins'] }, `${cs.length} connection${cs.length === 1 ? '' : 's'} on one net.`); }
  if (groups.size) {
    step('plan-short', { title: 'Look for shorts before power', detail: 'With power still off, measure the resistance from each supply rail to ground.', purpose: 'A short found now costs nothing.', tools: ['Multimeter'], view: 'electrical', measure: doc.rails.slice(0, 10).map((r) => ({ id: `short-${r.id}`.slice(0, 48), what: `Resistance from ${r.name} to ground`, unit: 'Ω' })), criteria: ['No reading is close to 0 Ω. A rising value is a capacitor charging'] }, 'The last check before power.');
    step('plan-power', { title: 'First power-up', detail: 'Use a supply with a current limit, set a little above the typical budget. Switch on and watch the current for ten seconds.', purpose: 'A current limit turns a mistake into a reading instead of smoke.', tools: ['Bench supply with current limit', 'Multimeter'], view: 'electrical', warning: 'Switch off at once if the current hits the limit, or if anything smells or gets hot.', measure: doc.rails.slice(0, 10).map((r) => ({ id: `volt-${r.id}`.slice(0, 48), what: `Voltage of ${r.name}`, unit: 'V', expected: r.volts, tolerance: Number((Math.abs(r.volts) * 0.05).toFixed(3)), from: 'calculated' as const })), criteria: ['The current settles', 'Each rail is within 5 % of its value', 'Nothing gets hot to the touch'] }, 'The voltages come from the project. The 5 % is a rule of thumb.');
  }
  return items.length ? { title: TOPICS.assembly.name, reason: 'Built by rules from the parts and the wiring. Steps that already exist are left alone.', items } : null;
}
