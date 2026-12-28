// The connection graph. Nets are derived from stored connections only; nothing is inferred from a drawing.
import type { CatalogPart, Pin } from './catalog.ts';
import type { Connection, PinPoint, ProjectDoc, ProjectPart } from './project.ts';

export type Lookup = (componentId: string | undefined) => CatalogPart | undefined;
export const key = (p: PinPoint) => `${p.ref}.${p.pin}`;

export interface NetPin extends PinPoint { part: ProjectPart; spec: CatalogPart | undefined; info: Pin | undefined }
export interface Net { id: string; name: string; pins: NetPin[]; connections: Connection[]; kind: 'power' | 'ground' | 'signal' }

export function pinsOf(part: ProjectPart, lookup: Lookup): { pins: Pin[]; documented: boolean; basis: string; src?: string } {
  // Pins of a part that a model suggested are no better than the suggestion, and those in a project from somebody else are what that person says.
  if (part.pins?.length) return { pins: part.pins, documented: true, basis: part.basis === 'ai' || part.basis === 'assumption' || part.basis === 'reported' ? part.basis : 'user' };
  const spec = lookup(part.componentId);
  if (spec?.pins.length) return { pins: spec.pins, documented: true, basis: spec.pinsBasis, ...(spec.pinsSrc ? { src: spec.pinsSrc } : {}) };
  return { pins: [], documented: false, basis: 'unknown' };
}

export function buildNets(doc: ProjectDoc, lookup: Lookup): Net[] {
  const parent = new Map<string, string>();
  const find = (a: string): string => {
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r)!;
    while (parent.get(a) !== r) { const n = parent.get(a)!; parent.set(a, r); a = n; }
    return r;
  };
  const points = new Map<string, PinPoint>();
  for (const c of doc.connections) {
    for (const e of [c.from, c.to]) if (!parent.has(key(e))) { parent.set(key(e), key(e)); points.set(key(e), e); }
    parent.set(find(key(c.from)), find(key(c.to)));
  }
  const parts = new Map(doc.parts.map((p) => [p.ref, p]));
  const groups = new Map<string, Net>();
  for (const [k, p] of points) {
    const root = find(k);
    let g = groups.get(root);
    if (!g) { g = { id: '', name: '', pins: [], connections: [], kind: 'signal' }; groups.set(root, g); }
    const part = parts.get(p.ref)!;
    g.pins.push({ ...p, part, spec: lookup(part.componentId), info: pinsOf(part, lookup).pins.find((x) => x.name === p.pin) });
  }
  for (const c of doc.connections) groups.get(find(key(c.from)))!.connections.push(c);
  let n = 0;
  const nets = [...groups.values()];
  for (const net of nets) {
    n++;
    net.pins.sort((a, b) => key(a).localeCompare(key(b)));
    const has = (r: Pin['role']) => net.pins.some((p) => p.info?.role === r);
    // The pins decide. A label on a wire counts only when no pin contradicts it.
    const says = (k: 'ground' | 'power') => !has('signal') && net.connections.some((c) => c.signal === k);
    net.kind = has('ground') ? 'ground' : has('power-in') || has('power-out') ? 'power' : says('ground') ? 'ground' : says('power') ? 'power' : 'signal';
    const named = net.connections.map((c) => c.net?.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()).find((x) => x);
    net.name = named ?? (net.kind === 'ground' ? 'GND' : net.kind === 'power' ? `PWR_${n}` : `N${n}`);
    net.id = net.pins.map(key).join('|');
  }
  /* Two nets with one name would be one net in every program that joins by name. */ const taken = new Set<string>(); const own = (net: Net) => net.connections.some((c) => !!c.net); for (const net of [...nets].sort((a, b) => Number(b.kind === 'ground' && b.name === 'GND') - Number(a.kind === 'ground' && a.name === 'GND') || Number(own(b)) - Number(own(a)) || a.id.localeCompare(b.id))) { const base = net.name; for (let k = 2; taken.has(net.name); k++) net.name = `${base}_${k}`; taken.add(net.name); }
  return nets.sort((a, b) => a.name.localeCompare(b.name));
}

/** Voltage of a power net, from pins that document one, else from the rail of the supply part. */
export function netVolts(net: Net): { volts: number; from: string }[] {
  const out: { volts: number; from: string }[] = [];
  for (const p of net.pins) if (p.info?.role === 'power-out' && p.info.volts !== undefined) out.push({ volts: p.info.volts, from: `${p.ref} ${p.pin}` });
  return out;
}

const cell = (s: string) => {
  // Neutralise spreadsheet formulas, then quote.
  const v = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
};
export function connectionCsv(doc: ProjectDoc, lookup: Lookup): string {
  const nets = buildNets(doc, lookup);
  const netOf = (c: Connection) => nets.find((n) => n.connections.includes(c))?.name ?? '';
  const name = (ref: string) => doc.parts.find((p) => p.ref === ref)?.name ?? '';
  const rows = [['id', 'from', 'from part', 'from pin', 'to', 'to part', 'to pin', 'signal', 'net', 'status', 'basis', 'note']];
  for (const c of doc.connections) rows.push([c.id, c.from.ref, name(c.from.ref), c.from.pin, c.to.ref, name(c.to.ref), c.to.pin, c.signal, netOf(c), c.status, c.basis, c.note ?? '']);
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

export function bomCsv(doc: ProjectDoc, lookup: Lookup): string {
  const rows = [['ref', 'name', 'manufacturer', 'part number', 'qty', `unit cost (${doc.budget.currency})`, 'cost basis', 'status', 'basis']];
  for (const p of doc.parts) {
    const s = lookup(p.componentId);
    rows.push([p.ref, p.name, s?.manufacturer ?? 'unknown', s?.mpn ?? 'unknown', String(p.qty), p.unitCost?.toString() ?? 'unknown', p.costBasis, p.status, p.basis]);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

/** Orders connections the way a careful person wires a bench prototype: ground, power, then signals. */
export function assemblySteps(doc: ProjectDoc, lookup: Lookup): { title: string; detail: string; verify: string; warning?: string }[] {
  const rank = (c: Connection) => (c.signal === 'ground' ? 0 : c.signal === 'power' ? 1 : 2);
  const label = (p: PinPoint) => {
    const part = doc.parts.find((x) => x.ref === p.ref)!;
    const pos = pinsOf(part, lookup).pins.find((x) => x.name === p.pin)?.pos;
    return `${part.name} (${p.ref}) pin ${p.pin}${pos ? `, position ${pos}` : ''}`;
  };
  const out: { title: string; detail: string; verify: string; warning?: string }[] = [
    { title: 'Disconnect every power source', detail: 'Unplug USB and the bench supply. Lay the parts out as in the diagram and identify pin 1 on each one.', verify: 'Nothing is lit, and the supply lead is physically out.' },
  ];
  for (const c of [...doc.connections].sort((a, b) => rank(a) - rank(b))) {
    const step = {
      title: `${c.signal === 'ground' ? 'Ground' : c.signal === 'power' ? 'Power' : 'Signal'}: ${c.from.ref} ${c.from.pin} to ${c.to.ref} ${c.to.pin}`,
      detail: `Connect ${label(c.from)} to ${label(c.to)}.${c.note ? ` ${c.note.replace(/\s+/g, ' ').trim()}` : ''}`,
      verify: 'With power off, check continuity between the two pins (meter beeps), and none to the neighbouring pins.',
    };
    out.push(c.status === 'provisional' ? { ...step, warning: 'This connection is provisional. Check it against both datasheets before wiring.' } : step);
  }
  if (doc.connections.length) {
    out.push({ title: 'Check for shorts before power', detail: 'Measure resistance between each supply rail and ground with power still off.', verify: 'The reading is not close to 0 Ω. A reading that climbs is capacitors charging, which is normal.' });
    out.push({ title: 'First power-up with a current limit', detail: 'Set the bench supply to the rail voltage and its current limit just above the typical budget. Switch on and watch the current.', verify: 'Current settles near the calculated typical value, and nothing gets hot to the touch.', warning: 'If current hits the limit, switch off at once and look for a short.' });
  }
  return out;
}

/** The connections on one net between the first pin and the others, so that a current is shown on the wires that carry it and on no others. */
export function along(net: Net, pins: string[]): string[] {
  const [start, ...rest] = [...new Set(pins)]; if (!start) return []; const touching = (k: string) => net.connections.filter((c) => key(c.from) === k || key(c.to) === k); if (!rest.length) return touching(start).map((c) => c.id);
  const from = new Map<string, { id: string; back: string } | null>([[start, null]]); const queue = [start]; for (let i = 0; i < queue.length; i++) for (const c of touching(queue[i]!)) { const y = key(c.from) === queue[i] ? key(c.to) : key(c.from); if (!from.has(y)) { from.set(y, { id: c.id, back: queue[i]! }); queue.push(y); } }
  const out = new Set<string>(); for (const k of rest) { if (!from.has(k)) { for (const c of touching(k)) out.add(c.id); for (const c of touching(start)) out.add(c.id); continue; } for (let s = from.get(k); s; s = from.get(s.back)) out.add(s.id); } return [...out];
}
