// What happens when one part takes the place of another. Everything here is worked out from the stored design and the two library records.
// It changes nothing. The result is a report for reading and a list of proposal items, which the owner accepts or not.
import { FAMILIES, isController, ratingText, TRAITS, type CatalogPart, type Pin, type RatingKey, type TraitKey } from './catalog.ts';
import { openLoads, partCurrent, peakText, railBudgets, typText } from './budget.ts';
import { names, plugsIn, VARIANT_FAMILIES } from './identity.ts';
import { applyItems, previewItems, type Op, type Preview, type ProposalItem } from './proposal.ts';
import type { Connection, ProjectDoc, ProjectPart, Replacement } from './project.ts';
import { showMa } from './units.ts';
import { pinsOf, type Lookup } from './wiring.ts';

export const VERDICTS = {
  lost: { name: 'Cannot come along', says: 'It does not work with the new part.' },
  modify: { name: 'Has to be changed', says: 'It needs a change to the design, the hardware or a text before it can work.' },
  unknown: { name: 'Nobody knows yet', says: 'The documents that were read do not say.' },
  verify: { name: 'Check on the real part', says: 'Only a look, a measurement or a trial can settle it.' },
  changes: { name: 'Different', says: 'The value changes. Calculations use the new one.' },
  same: { name: 'Stays as it is', says: 'Documented for both parts.' },
} as const;
export type Verdict = keyof typeof VERDICTS;
export const RAREAS = { power: 'Power', wires: 'Wires and pins', parts: 'Connected parts', ability: 'What it can do', size: 'Size and enclosure', firmware: 'Firmware', needs: 'Requirements', build: 'Assembly', proof: 'Evidence' } as const;
export type RArea = keyof typeof RAREAS;
export interface Row { id: string; area: RArea; title: string; was: string; now: string; verdict: Verdict; why: string; src?: string; refs?: string[] }
export interface RailChange { id: string; name: string; was: { typ: string; peak: string; limit: string; open: string[] }; now: { typ: string; peak: string; limit: string; open: string[] } }
export interface ReplaceReport { ref: string; from: { id: string | null; name: string }; to: { id: string; name: string }; rows: Row[]; counts: Record<Verdict, number>; items: ProposalItem[]; rails: RailChange[]; preview: Preview }
export interface Proofs { evidence?: { id: string; title: string; kind: string; created: string }[] }

export const shortName = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, '').trim() || s;
const BUS = ['i2c-sda', 'i2c-scl', 'spi-mosi', 'spi-miso', 'spi-sck', 'spi-cs', 'uart-tx', 'uart-rx'];
const HOSTED = ['usb', 'hdmi', 'dsi', 'csi', 'pcie', 'ethernet'] as const;
const LABEL: Record<string, string> = { usb: 'USB', hdmi: 'HDMI', dsi: 'the display ribbon (DSI)', csi: 'the camera ribbon (CSI)', pcie: 'PCI Express', ethernet: 'Ethernet', wifi: 'Wi-Fi', bluetooth: 'Bluetooth', gpio: 'GPIO', i2c: 'I2C', spi: 'SPI', uart: 'serial', analog: 'analog inputs', pwm: 'PWM', '1-wire': '1-Wire', quadrature: 'quadrature' };
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export interface WirePlan { id: string; pin: string; to: string; next: string | null; state: 'kept' | 'moved' | 'dropped'; why: string }
/** Finds a pin with the same job. A pin with the same name but another job is not the same pin. */
export function planWires(doc: ProjectDoc, part: ProjectPart, next: CatalogPart, lookup: Lookup): WirePlan[] {
  const old = pinsOf(part, lookup).pins; const pins = next.pins; const used = new Set<string>(); const chosen = new Map<string, { pin: string | null; why: string }>();
  const mine = doc.connections.flatMap((c) => [c.from, c.to].filter((e) => e.ref === part.ref).map((e) => ({ c, pin: e.pin, other: e === c.from ? c.to : c.from })));
  const does = (was: Pin | undefined, c: Connection, x: Pin): boolean => {
    if (x.reserved || x.role === 'nc') return false; if (!was) return false; if (was.role === 'ground') return x.role === 'ground'; if (was.role === 'power-in' || was.role === 'power-out') return x.role === was.role && (was.volts === undefined || x.volts === was.volts);
    if (x.role !== was.role) return false; if (was.role === 'passive') return x.name === was.name;
    const bus = was.fns.filter((f) => BUS.includes(f) && f.startsWith(c.signal)); if (bus.length) return bus.some((f) => x.fns.includes(f as never)); if (c.signal === 'analog') return x.fns.some((f) => f.startsWith('adc') || f === 'dac'); if (c.signal === 'pwm') return x.fns.includes('pwm' as never) || (x.fns.includes('gpio') && !was.fns.includes('pwm' as never));
    return (!was.fns.includes('gpio') || x.fns.includes('gpio')) && !(was.dir === 'io' && x.dir === 'in') && !(was.dir === 'out' && x.dir === 'in');
  };
  // Same names first, so that a moved wire never takes a pin that another wire already has.
  for (const { c, pin } of mine) { const same = pins.find((x) => x.name === pin); if (!chosen.has(pin) && same && does(old.find((x) => x.name === pin), c, same)) { chosen.set(pin, { pin, why: `${pin} does the same job on both.` }); used.add(pin); } }
  return mine.map(({ c, pin, other }) => {
    const to = `${other.ref} ${other.pin}`; if (!pins.length) return { id: c.id, pin, to, next: null, state: 'dropped' as const, why: `The pins of ${next.name} are not in your library. Add them in its review, then wire it again.` };
    let hit = chosen.get(pin);
    if (!hit) { const was = old.find((x) => x.name === pin); const fit = pins.filter((x) => (x.role === 'ground' || !used.has(x.name)) && does(was, c, x)).sort((a, b) => Number(!!a.caution || !!a.strap) - Number(!!b.caution || !!b.strap)); const x = fit[0]; hit = x ? { pin: x.name, why: `${pin} ${pins.some((y) => y.name === pin) ? 'has another job' : 'does not exist'} on ${shortName(next.name)}. ${x.name} can do what ${pin} did.${x.caution ? ` Careful: ${x.caution}` : ''}` } : { pin: null, why: was ? `${shortName(next.name)} has no free pin that does what ${pin} did.` : `Nobody recorded what ${pin} does, so no counterpart can be found.` }; if (x) used.add(x.name); chosen.set(pin, hit); }
    return { id: c.id, pin, to, next: hit.pin, state: hit.pin === null ? 'dropped' as const : hit.pin === pin ? 'kept' as const : 'moved' as const, why: hit.why };
  });
}

const NEEDS: [RegExp, string, TraitKey | null][] = [[/\bethernet\b|wired network/i, 'ethernet', 'network'], [/\bwi-?fi\b|wireless/i, 'wifi', 'wireless'], [/bluetooth/i, 'bluetooth', 'wireless'], [/\busb\b/i, 'usb', 'usb'], [/\bhdmi\b/i, 'hdmi', 'video'], [/\bcamera\b/i, 'csi', 'camera'], [/\bnvme\b|\bpcie\b|m\.2/i, 'pcie', null]];
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
/** "2 × USB 3.0 ports and 2 × USB 2.0 ports" is four ports. Undefined when the text gives no number. */
export function usbPorts(t: string | undefined): number | undefined { if (!t) return undefined; const m = [...t.matchAll(/(\d+)\s*(?:[×x*]\s*)?(?:full-size\s+)?USB/gi)]; return m.length ? m.reduce((n, x) => n + Number(x[1]), 0) : undefined; }

/** Text in the design that still speaks of the old part. A program cannot rewrite reasons, so they are listed. */
export function mentions(doc: ProjectDoc, name: string): { where: string; text: string }[] {
  const n = shortName(name); const out: { where: string; text: string }[] = []; const say = (where: string, text: string | undefined) => { if (text && names(text, n)) out.push({ where, text }); };
  say('Target hardware', doc.targetHardware); say('Summary', doc.summary); for (const r of doc.requirements) if (r.status !== 'rejected') say('Requirement', r.text); for (const k of ['electrical', 'software', 'mechanical'] as const) for (const c of doc.architecture[k]) if (c.status !== 'rejected') say('Architecture', c.text); for (const c of doc.unknowns) say('Open question', c.text); for (const r of doc.risks) { say('Risk', r.title); say('Risk', r.mitigation); } for (const c of doc.checks) say('Check', c.text); for (const s of doc.steps) say('Assembly step', `${s.title}. ${s.detail}`); return out;
}

export function replaceReport(doc: ProjectDoc, ref: string, componentId: string, lookup: Lookup, proofs: Proofs = {}, at = '1970-01-01T00:00:00.000Z'): ReplaceReport {
  const part = doc.parts.find((p) => p.ref === ref); if (!part) throw new Error(`${ref} is not in this project`); const next = lookup(componentId); if (!next) throw new Error('That part is not in your library'); if (part.componentId === componentId) throw new Error(`${ref} already is ${next.name}`);
  const old = lookup(part.componentId); const oldName = shortName(old?.name ?? part.name); const newName = shortName(next.name); const rows: Row[] = []; const items: ProposalItem[] = []; const seen = new Set<string>();
  const row = (r: Omit<Row, 'id'>) => rows.push({ id: `row${rows.length + 1}`, ...r }); const item = (id: string, op: Op, why: string) => { let x = id.slice(0, 40); for (let i = 2; seen.has(x); i++) x = `${id.slice(0, 40)}-${i}`; seen.add(x); items.push({ id: x, op, why: cut(why, 1000) }); };
  const alive = doc.parts.filter((p) => p.status !== 'rejected' && p.ref !== ref); const block = doc.blocks.filter((b) => b.partRef === ref); const src = (u: string | undefined) => (u ? { src: u } : {});

  // The part and its wires. This item is all or nothing.
  const wires = planWires(doc, part, next, lookup);
  item('replace', { op: 'part.replace', ref, componentId, keep: wires.filter((w) => w.next !== null).map((w) => ({ id: w.id, pin: w.next! })), drop: [...new Set(wires.filter((w) => w.next === null).map((w) => w.id))].filter((id) => !wires.some((w) => w.id === id && w.next !== null)) }, `${next.name} takes the place of ${part.name}. Currents, pins and prices that were entered for the old part are taken off, because they do not describe the new one.`);
  for (const w of wires) row({ area: 'wires', title: `${ref} ${w.pin} to ${w.to}`, was: w.pin, now: w.next ?? 'no pin', verdict: w.state === 'kept' ? 'same' : w.state === 'moved' ? 'modify' : next.pins.length ? 'lost' : 'unknown', why: w.why, ...src(next.pinsSrc) });
  if (wires.length && next.pins.length && next.pinsBasis !== 'verified') row({ area: 'wires', title: 'Pin list of the new part', was: old ? 'documented' : 'unknown', now: 'not verified', verdict: 'verify', why: `The pin list of ${newName} does not come straight from its maker. Compare it with the board before you connect anything.` });

  // Ratings and features, side by side.
  const curWas = partCurrent(part, lookup); const curNow = partCurrent({ ref, name: next.name, componentId, qty: part.qty } as ProjectPart, lookup); const amps = (c: typeof curWas) => (c.typ === null ? 'unknown' : `${showMa(c.typ)}${c.peakKnown && c.peak !== null ? `, up to ${showMa(c.peak)}` : ', peak unknown'}`);
  row({ area: 'power', title: 'Its own current', was: `${amps(curWas)}${curWas.basis === 'assumption' ? ' (assumed)' : ''}`, now: amps(curNow), verdict: curNow.typ === null || !curNow.peakKnown ? 'unknown' : 'changes', why: curNow.typ === null ? 'No document gives a figure. The power budget counts it as unknown.' : curNow.peakKnown ? 'The power budget uses the new figure.' : 'Only a typical figure is documented. The peak has to be measured, and the budget says so.', ...src(next.ratings.supplyMa?.src) });
  for (const k of ['supplyV', 'logicV', 'ioMaxV', 'gpioMaxMa', 'usbTotalMa', 'outputV', 'outputMaxMa', 'tempC'] as RatingKey[]) {
    const [a, b] = [old?.ratings[k], next.ratings[k]]; const [ta, tb] = [ratingText(k, a), ratingText(k, b)]; if (ta === 'unknown' && tb === 'unknown') continue; const names2: Partial<Record<RatingKey, string>> = { supplyV: 'Supply voltage', logicV: 'Logic level', ioMaxV: 'Most a signal pin tolerates', gpioMaxMa: 'Current per pin', usbTotalMa: 'Limit for all USB devices', outputV: 'Output voltage', outputMaxMa: 'Rated output current', tempC: 'Working temperature' };
    const signals = wires.some((w) => doc.connections.some((c) => c.id === w.id && c.signal !== 'power' && c.signal !== 'ground')); row({ area: k === 'tempC' ? 'size' : 'power', title: names2[k]!, was: ta, now: tb, verdict: tb === 'unknown' ? 'unknown' : ta === tb ? 'same' : k === 'logicV' && signals ? 'modify' : 'changes', why: tb === 'unknown' ? `Not found in the documents of ${newName}.` : ta === tb ? '' : k === 'logicV' && signals ? 'Every signal wire needs another look at its levels.' : ta === 'unknown' ? 'Not recorded for the old part.' : '', ...src(b?.src) });
  }
  for (const k of Object.keys(TRAITS) as TraitKey[]) { if (k === 'powerInput' || k === 'powerOutput') continue; const [a, b] = [old?.traits?.[k]?.text, next.traits?.[k]?.text]; if (!a && !b) continue; row({ area: k === 'fit' || k === 'weight' ? 'size' : 'ability', title: TRAITS[k], was: a ?? 'not recorded', now: b ?? 'not found', verdict: !b ? 'unknown' : a === b ? 'same' : 'changes', why: !b ? `The documents of ${newName} that were read do not mention it.` : '', ...src(next.traits?.[k]?.src) }); }

  // Where its power comes from.
  const feeds = doc.links.filter((l) => l.kind === 'power' && block.some((b) => b.id === l.to)).map((l) => doc.blocks.find((b) => b.id === l.from)?.partRef); const supply = alive.find((p) => feeds.includes(p.ref)) ?? alive.find((p) => !p.railId && lookup(p.componentId)?.family === 'power' && !doc.rails.some((r) => r.partRef === p.ref)); const sup = lookup(supply?.componentId);
  if (supply && part.railId) {
    const input = next.traits?.powerInput; const said = [input && { text: input.text, src: input.src }, ...(['recommendedSupplyMa', 'supplyV'] as const).map((k) => next.ratings[k]).map((r) => r && { text: `${r.note ?? ''} ${r.from?.quote ?? ''}`, src: r.src })].find((x) => x && plugsIn(x.text).length); const [a, b] = [plugsIn(`${sup?.name ?? ''} ${sup?.package ?? ''} ${sup?.traits?.powerOutput?.text ?? ''}`), plugsIn(said?.text ?? '')]; const fit = a.length > 0 && b.length > 0 && b.some((x) => a.includes(x));
    row({ area: 'power', title: `Plug of ${supply.ref}`, was: a.join(' or ') || 'not recorded', now: b.length ? `needs ${b.join(' or ')}` : 'not found', verdict: !a.length || !b.length ? 'unknown' : fit ? 'same' : 'modify', why: !b.length ? `No power socket was recognised in the documents of ${newName} that were read.` : fit ? 'The same kind of plug.' : `${supply.name} does not plug into ${newName}. It needs a supply with ${b.join(' or ')}.`, ...src(said?.src), refs: [supply.ref] });
    if (!fit && a.length && b.length) item('supply', { op: 'question.add', text: cut(`Which supply with ${b.join(' or ')} will feed ${newName}?`, 300), note: `${supply.ref} (${supply.name}) ends in ${a.join(' or ')}. ${next.ratings.recommendedSupplyMa?.typ ? `The maker of ${newName} recommends a supply of ${next.ratings.recommendedSupplyMa.typ} mA.` : 'How much the supply should deliver is not documented here.'}` }, 'The present supply does not plug in.');
    const want = next.ratings.recommendedSupplyMa?.typ; const has = sup?.ratings.outputMaxMa?.max; const was = old?.ratings.recommendedSupplyMa?.typ; row({ area: 'power', title: `Strength of ${supply.ref}`, was: has === undefined ? 'unknown' : `delivers up to ${has} mA${was ? `, ${was} mA recommended` : ''}`, now: want === undefined ? 'recommendation not found' : `${want} mA recommended`, verdict: want === undefined || has === undefined ? 'unknown' : has >= want ? 'same' : 'modify', why: want === undefined ? '' : 'This is what a supply should be able to deliver. The board itself draws less.', ...src(next.ratings.recommendedSupplyMa?.src), refs: [supply.ref] });
  }
  // A limit is raised only when it was the figure of the old part and nobody wrote a word of their own beside it. A fuse or a thin cable stays as weak as it was.
  const MARK = 'Your note was: '; const theirs = (note: string | undefined) => { const n = (note ?? '').trim(); const i = n.indexOf(MARK); return i < 0 ? n : n.slice(i + MARK.length).trim(); };
  const plain = (note: string | undefined) => { const n = theirs(note); if (!n || [oldName, old?.name].some((x) => x && (n.startsWith(`Limit of ${x}. Source: `) || n === `Limit of ${x}.` || n.startsWith(`Limit of ${x} not found.`))) || /^Made by the regulator on the [\w ]+ board\.$/.test(n)) return true; const known = new Set(`${ref} ${oldName} ${old?.name ?? ''} ${old?.mpn ?? ''} supply power wall adapter fed feeds by from at the a an this rail is`.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u)); return n.toLowerCase().replace(/\b\d+(?:[.,]\d+)? ?(?:v|a|ma|w)\b/g, ' ').split(/[^\p{L}\p{M}\p{N}]+/u).every((w) => !w || known.has(w)); };
  const keep = (note: string | undefined, says: string) => cut(plain(note) ? says : `${says} ${MARK}${theirs(note)}`, 500);
  const stays = (r: ProjectDoc['rails'][number], max: number, src2: string | undefined) => { row({ area: 'power', title: `Limit of ${r.name}`, was: `${r.maxMa} mA`, now: `${r.maxMa} mA`, verdict: 'verify', why: `${newName} could deliver ${max} mA. The lower limit stays, because something else may have set it, such as a fuse or a cable.`, ...src(src2) }); };
  const ask = (id: string, text: string, note: string, why: string) => { const t = cut(text, 300); if (!doc.unknowns.some((u) => u.text === t)) item(id, { op: 'question.add', text: t, note }, why); };
  for (const r of doc.rails.filter((x) => x.partRef === ref)) {
    const usb = old?.ratings.usbTotalMa; const isUsb = /usb/i.test(r.name) || (usb && usb.basis !== 'unknown' && usb.max === r.maxMa && r.maxMa !== undefined); const n = isUsb ? next.ratings.usbTotalMa : next.ratings.outputMaxMa; const max = n && n.basis !== 'unknown' ? n.max ?? n.typ : undefined; if (max === r.maxMa) { row({ area: 'power', title: `Limit of ${r.name}`, was: `${r.maxMa ?? 'unknown'} mA`, now: `${max ?? 'unknown'} mA`, verdict: max === undefined ? 'unknown' : 'same', why: '' }); continue; }
    const o = isUsb ? old?.ratings.usbTotalMa : old?.ratings.outputMaxMa; if (max !== undefined && r.maxMa !== undefined && max > r.maxMa && !(plain(r.note) && (o?.max ?? o?.typ) === r.maxMa)) { stays(r, max, n?.src); continue; }
    row({ area: 'power', title: `Limit of ${r.name}`, was: r.maxMa === undefined ? 'unknown' : `${r.maxMa} mA`, now: max === undefined ? 'unknown' : `${max} mA`, verdict: max === undefined ? 'unknown' : 'changes', why: `${ref} makes this rail, so its limit belongs to ${ref}.`, ...src(n?.src) });
    item(`rail-${r.id}`, { op: 'rail.set', id: r.id, maxMa: max ?? null, note: keep(r.note, max === undefined ? `Limit of ${newName} not found. The old limit belonged to ${oldName}.` : `Limit of ${newName}.${n?.src ? ` Source: ${n.src}` : ''}`) }, `${r.name} comes out of ${ref}. ${max === undefined ? 'Its limit is no longer known.' : `Its limit becomes ${max} mA.`}`);
  }

  // A rail fed from outside is as strong as its supply. The figure of the old supply says nothing about the new one.
  if (old?.family === 'power' || next.family === 'power') for (const r of doc.rails.filter((x) => x.source === 'external' && x.partRef === undefined)) {
const n = next.ratings.outputMaxMa; const max = n && n.basis !== 'unknown' ? n.max ?? n.typ : undefined; const was = old?.ratings.outputMaxMa?.max; const others = alive.filter((p) => p.ref !== ref && lookup(p.componentId)?.family === 'power' && !doc.rails.some((x) => x.partRef === p.ref)); const says = (p: { ref: string; name: string }) => new RegExp(`\\b${p.ref}\\b`).test(r.note ?? '') || names(r.note ?? '', p.name); const mine = says({ ref, name: oldName });
    // A rail of another voltage, or one that names another supply, hangs on something else.
    const v = old?.ratings.outputV; const [lo, hi] = [v?.min ?? v?.typ, v?.max ?? v?.typ]; /* A rail with exactly the figure of the old supply is looked at in any case. */ if (!mine && was !== r.maxMa && (others.some(says) || lo !== undefined && hi !== undefined && (r.volts < lo * 0.9 || r.volts > hi * 1.1))) {
      // It stays, and that is said when the new supply could not deliver as much.
      if (r.maxMa !== undefined && (max === undefined || max < r.maxMa)) { row({ area: 'power', title: `Limit of ${r.name}`, was: `${r.maxMa} mA`, now: `${r.maxMa} mA`, verdict: 'unknown', why: `It was not changed, because this rail seems to hang on another supply. If ${ref} feeds it, ${max === undefined ? 'its limit is unknown now' : `it can carry ${max} mA at most`}.`, ...src(n?.src) }); ask(`feeds-${r.id}`, `Which supply feeds ${r.name}? Its limit of ${r.maxMa} mA was left as it is.`, `${newName} delivers ${max === undefined ? 'an unknown current' : `${max} mA at most`}.`, `This rail seems to hang on another supply than ${ref}.`); }
      continue;
    }
    // Only the figure of the old supply is replaced. Any other limit, such as a fuse, was set by somebody and is never raised.
    const fixed = !plain(r.note);
    const own = r.maxMa !== undefined && was === r.maxMa && (!fixed || max === undefined || max < r.maxMa) && (mine || !others.length && !(lo !== undefined && hi !== undefined && (r.volts < lo * 0.9 || r.volts > hi * 1.1))); if (max !== undefined && was === r.maxMa && r.maxMa !== undefined && max > r.maxMa && !own) { stays(r, max, n?.src); continue; } if (max === r.maxMa || !own && (r.maxMa === undefined || max !== undefined && max >= r.maxMa)) continue;
    row({ area: 'power', title: `Limit of ${r.name}`, was: r.maxMa === undefined ? 'unknown' : `${r.maxMa} mA`, now: max === undefined ? 'unknown' : `${max} mA`, verdict: max === undefined ? 'unknown' : 'changes', why: `${ref} feeds this rail, so its limit belongs to ${ref}.`, ...src(n?.src) });
    item(`rail-${r.id}`, { op: 'rail.set', id: r.id, maxMa: max ?? null, note: keep(r.note, max === undefined ? `Limit of ${newName} not found. ${own ? `The old limit belonged to ${oldName}.` : `The limit so far was ${r.maxMa} mA.`}` : `Limit of ${newName}.${n?.src ? ` Source: ${n.src}` : ''}`) }, `${own ? `${r.name} is fed by ${ref}.` : `${r.name} may be fed by ${ref}, so the lower limit counts until you know better.`} ${max === undefined ? 'Its limit is no longer known.' : `Its limit becomes ${max} mA.`}`);
  }
  // The new part with the limits of the old one would be a wrong record.
  { const rails = items.filter((i) => i.op.op === 'rail.set').map((i) => i.id); if (rails.length) items[0]!.needs = rails; }

  // Everything that hangs on the old part.
  const gone: string[] = []; const joined = new Set(doc.links.flatMap((l) => (block.some((b) => b.id === l.from || b.id === l.to) ? [l.from, l.to] : [])).map((id) => doc.blocks.find((b) => b.id === id)?.partRef).filter((x): x is string => !!x)); const fed = new Set(doc.rails.filter((r) => r.partRef === ref).map((r) => r.id));
  for (const p of alive) {
    if (p.ref === supply?.ref) continue; const s = lookup(p.componentId); const f = s?.fits; const hit = (n: string) => !!f && f.models.some((m) => names(n, m)); const why = f?.note ?? '';
    if (f && old && hit(old.name)) {
      if (hit(next.name)) row({ area: 'parts', title: `${p.ref}, ${p.name}`, was: `made for ${oldName}`, now: `made for ${newName} too`, verdict: 'verify', why, ...src(f.src), refs: [p.ref] });
      else if (alive.some((x) => x.ref !== p.ref && isController(lookup(x.componentId)) && hit(lookup(x.componentId)!.name))) row({ area: 'parts', title: `${p.ref}, ${p.name}`, was: `made for ${oldName}`, now: 'can stay with the other computer', verdict: 'verify', why, ...src(f.src), refs: [p.ref] });
      else { gone.push(p.ref); row({ area: 'parts', title: `${p.ref}, ${p.name}`, was: `made for ${oldName}`, now: `not made for ${newName}`, verdict: 'lost', why: `Its maker lists ${f.models.join(', ')}. ${why}`.trim(), ...src(f.src), refs: [p.ref] }); }
      continue;
    }
    if (!joined.has(p.ref) && !(p.railId && fed.has(p.railId))) continue; const need = HOSTED.filter((i) => s?.interfaces.includes(i) && (!old || old.interfaces.includes(i))); if (!need.length) { if (joined.has(p.ref)) row({ area: 'parts', title: `${p.ref}, ${p.name}`, was: `joined to ${oldName}`, now: 'not documented', verdict: 'unknown', why: 'Neither record says which computers it works with.', refs: [p.ref] }); continue; }
    const miss = need.filter((i) => !next.interfaces.includes(i)); row({ area: 'parts', title: `${p.ref}, ${p.name}`, was: `uses ${need.map((i) => LABEL[i]).join(', ')}`, now: !miss.length ? `${newName} has it too` : next.interfaces.length ? `not found on ${newName}` : 'not documented', verdict: !miss.length ? 'same' : next.interfaces.length ? 'verify' : 'unknown', why: miss.length ? `The documents of ${newName} that were read do not mention ${miss.map((i) => LABEL[i]).join(', ')}.` : 'Both use a standard connection.', refs: [p.ref] });
  }
  for (const r of gone) { const p = doc.parts.find((x) => x.ref === r)!; item(`leave-${r}`, { op: 'part.reject', ref: r }, `${p.name} is not made for ${newName}. It stays in the project, marked as left out, so you can bring it back.`); }
  const lonely = new Set(doc.blocks.filter((b) => b.partRef && gone.includes(b.partRef)).map((b) => b.id)); for (const l of doc.links) if (lonely.has(l.from) || lonely.has(l.to)) item(`link-${l.id}`, { op: 'link.remove', id: l.id }, 'One end of this line is left out.');
  for (const b of block) if (names(b.label, oldName)) item(`block-${b.id}`, { op: 'block.set', id: b.id, label: cut(b.label.length <= oldName.length + 2 ? newName : `${newName} (was ${b.label})`, 200) }, 'The architecture drawing names the old part.');

  // Size.
  const d = (x: CatalogPart['dims']) => (x ? `${[x.l, x.w, x.h].filter((v) => v !== undefined).join(' × ')} mm` : 'unknown'); if (old?.dims || next.dims) row({ area: 'size', title: 'Size', was: d(old?.dims), now: d(next.dims), verdict: !next.dims ? 'unknown' : old?.dims && old.dims.l === next.dims.l && old.dims.w === next.dims.w ? 'same' : 'changes', why: next.dims ? next.dims.note ?? '' : `No document that was read gives the size of ${newName}. Measure it.`, ...src(next.dims?.src) });
  for (const e of doc.envelope.filter((x) => names(x.item, oldName) || (!!old?.dims?.src && x.source === old.dims.src && x.dims.l === old.dims.l && x.dims.w === old.dims.w))) {
    const kept = !!e.measured && Object.keys(e.measured).length > 0; if (kept) row({ area: 'size', title: `Your measurement of ${e.item}`, was: 'measured', now: 'kept, but it describes the old part', verdict: 'verify', why: 'A new entry is added for the new part. Your reading is not touched.' });
    item(`size-${e.id}`, { op: 'envelope.part', id: kept ? null : e.id, componentId, item: cut(names(e.item, oldName) && e.item.length > oldName.length && !kept ? `${newName} board` : newName, 200) }, next.dims ? `The dimension sheet gets ${d(next.dims)} from the library.` : 'The size of the new part is unknown, and the dimension sheet should say so.');
  }
  for (const b of doc.enclosure?.boards.filter((x) => names(x.name, oldName)) ?? []) {
    if (next.dims) item(`mount-${b.id}`, { op: 'enclosure.board', id: b.id, componentId }, 'The outline follows the library. Mounting holes are taken out until you enter those of the new board.'); const cuts = doc.enclosure!.cutouts.filter((c) => c.side !== 'lid').map((c) => c.name);
    row({ area: 'size', title: `Mount for ${b.name}`, was: `${b.l} × ${b.w} mm, ${b.holes.length} holes`, now: next.dims ? `${next.dims.l} × ${next.dims.w} mm, holes unknown` : 'unknown', verdict: 'modify', why: 'The library does not record mounting holes. Take them from the mechanical drawing of the new board, or measure them.' }); if (cuts.length) row({ area: 'size', title: 'Openings for connectors', was: cuts.join(', '), now: 'position unknown', verdict: 'verify', why: `They were placed for the sockets of ${oldName}. Measure where the sockets of ${newName} are before you print.` });
  }

  // Code, requirements, steps, checks.
  const runs = doc.firmware && (doc.firmware.board === part.componentId || (isController(old) && wires.some((w) => w.state !== 'kept'))); const moved = wires.filter((w) => w.state !== 'kept' && doc.connections.some((c) => c.id === w.id && c.signal !== 'power' && c.signal !== 'ground'));
  if (doc.firmware && doc.firmware.board === part.componentId) { row({ area: 'firmware', title: 'Board the firmware is built for', was: oldName, now: newName, verdict: 'modify', why: `The build settings and board files were made for ${oldName}. Create them again and build once more.` }); if (old?.family === next.family) item('firmware', { op: 'firmware.set', board: componentId }, 'The firmware setup names the old board.'); else item('firmware', { op: 'question.add', text: `How will the firmware move from ${oldName} to ${newName}?`.slice(0, 300), note: 'The two boards belong to different families, so the project files cannot be taken over as they are.' }, 'The firmware was written for another family of boards.'); }
  if (runs && moved.length) row({ area: 'firmware', title: 'Pin numbers in the code', was: moved.map((w) => w.pin).join(', '), now: moved.map((w) => w.next ?? 'none').join(', '), verdict: 'modify', why: 'The pin map has to be written again before anything is flashed.' });
  if (!doc.firmware && isController(next) && old && !isController(old)) row({ area: 'firmware', title: 'Firmware', was: 'not needed', now: 'needed', verdict: 'modify', why: 'The new part runs code of its own.' });
  for (const r of doc.requirements.filter((x) => x.status !== 'rejected')) {
    const hits = NEEDS.filter(([re]) => re.test(r.text)); const num = r.text.match(/\b(one|two|three|four|five|six|\d+)\b[^.]{0,12}USB/i); if (hits.length && (isController(old) || old?.family === 'raspberry-pi' || old?.family === 'computer')) { const miss = hits.filter(([, i, t]) => !next.interfaces.includes(i as never) && !(t && next.traits?.[t])); const ports = num ? usbPorts(next.traits?.usb?.text) : undefined; const want = num ? NUM[num[1]!.toLowerCase()] ?? Number(num[1]) : 0; const few = num && ports !== undefined && ports < want; row({ area: 'needs', title: cut(r.text, 160), was: 'met by the old part or its add-ons', now: miss.length ? `${miss.map(([, i]) => LABEL[i]).join(', ')} not found` : few ? `only ${ports} USB ports` : num && ports === undefined ? 'number of ports not found' : hits.map(([, i, t]) => (t && next.traits?.[t]?.text) || LABEL[i]!).filter((x, i, a) => a.indexOf(x) === i).join('; '), verdict: miss.length || (num && ports === undefined) ? 'unknown' : few ? 'lost' : 'same', why: '' }); }
    else if (old?.traits?.processor && old.traits.processor.text !== next.traits?.processor?.text && /\blinux\b|browser|processor|compile|memory|fast|speed/i.test(r.text)) row({ area: 'needs', title: cut(r.text, 160), was: `planned with ${oldName}`, now: 'has to be tried', verdict: 'verify', why: `${newName} has another processor${next.traits?.memory ? ` and ${next.traits.memory.text}` : ''}. Whether that is enough depends on what you run.` });
  }
  const orphans = new Set(gone); for (const s of doc.steps) { if (!(s.parts ?? []).some((x) => x === ref || orphans.has(x)) && !(s.connections ?? []).some((c) => wires.some((w) => w.id === c && w.state !== 'kept')) && !names(`${s.title}. ${s.detail}`, oldName)) continue; const without = (s.parts ?? []).filter((x) => orphans.has(x)); item(`step-${s.id}`, { op: 'step.reopen', id: s.id, note: cut(`${ref} is now ${newName}. Read this step again before you do it.${without.length ? ` ${without.join(' and ')} no longer ${without.length === 1 ? 'belongs' : 'belong'} to it.` : ''}`, 500), without }, s.done ? 'You did this step with the old part, so it is open again. The log keeps what you did.' : 'The step was written for the old part.'); row({ area: 'build', title: s.title, was: s.done ? 'done' : 'open', now: s.done ? 'open again' : 'open, with a note', verdict: s.done ? 'modify' : 'changes', why: without.length ? `${without.join(' and ')} ${without.length === 1 ? 'is' : 'are'} taken out of it.` : '' }); }
  for (const c of doc.checks) if ((c.status === 'pass' || c.status === 'fail') && (c.method !== 'inspection' || names(c.text, oldName))) { item(`check-${c.id}`, { op: 'check.reopen', id: c.id, note: `Settled with ${oldName} as ${ref}. ${newName} needs its own check.`.slice(0, 500) }, 'It was settled with the old part in place.'); row({ area: 'proof', title: c.text, was: c.status === 'pass' ? 'passed' : 'failed', now: 'open again', verdict: 'modify', why: 'The old evidence stays in the record.' }); }
  const ev = proofs.evidence ?? []; if (ev.length) row({ area: 'proof', title: `${ev.length} earlier ${ev.length === 1 ? 'result' : 'results'}`, was: 'about the design with the old part', now: 'kept, marked as older than the replacement', verdict: 'modify', why: `${[...new Set(ev.map((e) => e.title))].slice(0, 5).join(', ')}. Nothing is deleted. The rules and the power budget run again as soon as you accept.` });
  const fam = VARIANT_FAMILIES.find((f) => f.options.some((o) => o.name === next.name)); if (fam) row({ area: 'parts', title: `Which ${fam.title} is on your bench`, was: '', now: next.name, verdict: 'verify', why: `${fam.how} Everything here holds for ${next.name} only.`, src: fam.source });

  // Whatever is left open becomes a question in the project, not a silent gap.
  const gaps = [...(curNow.typ === null ? ['its own current'] : !curNow.peakKnown ? ['its peak current'] : []), ...(ratingText('supplyV', next.ratings.supplyV) === 'unknown' ? ['its supply voltage'] : []), ...(!next.dims ? ['its size'] : []), ...(wires.length && !next.pins.length ? ['its pins'] : []), ...(doc.enclosure?.boards.some((b) => names(b.name, oldName)) ? ['its mounting holes'] : [])];
  if (gaps.length) item('gaps', { op: 'question.add', text: `Still unknown about ${newName}: ${gaps.join(', ')}.`, note: 'The checks report these as unknown until somebody finds or measures them.' }, 'What the documents did not say has to stay visible.');
  const said = mentions(doc, old?.name ?? part.name); if (said.length) { item('texts', { op: 'question.add', text: `${said.length} ${said.length === 1 ? 'text still names' : 'texts still name'} ${oldName}. Do they hold for ${newName}?`, note: cut(said.map((m) => `${m.where}: ${cut(m.text, 180)}`).join('\n'), 2000) }, 'Reasons and notes were written with the old part in mind. A program should not rewrite them.'); row({ area: 'needs', title: `Texts that name ${oldName}`, was: `${said.length}`, now: 'have to be read again', verdict: 'modify', why: said.slice(0, 3).map((m) => `${m.where}: ${cut(m.text, 90)}`).join(' ') }); }
  const doc1 = next.datasheetUrl ?? next.sourceUrl; if (doc1 && !doc.references.some((r) => r.url === doc1)) item('source', { op: 'reference.add', title: cut(next.name, 200), url: doc1 }, 'The document behind the new values.');

  const order = Object.keys(VERDICTS) as Verdict[]; rows.sort((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict)); const counts = Object.fromEntries(order.map((v) => [v, rows.filter((r) => r.verdict === v).length])) as Record<Verdict, number>;
  const preview = previewItems(doc, items, lookup, 'calculated', at); const after = applyItems(doc, items, lookup, 'calculated', at).doc; const show = (x: ProjectDoc) => new Map(railBudgets(x, lookup).map((b) => [b.rail.id, { name: b.rail.name, typ: typText(b), peak: peakText(b), limit: b.capacity === null ? 'unknown' : showMa(b.capacity), open: [...new Set([...b.unknown, ...b.typOnly.map((r) => `${r} (peak)`)])] }])); const [x, y] = [show(doc), show(after)];
  const rails = [...y].flatMap(([id, now]) => { const was = x.get(id); return was ? [{ id, name: now.name, was, now }] : []; });
  return { ref, from: { id: part.componentId ?? null, name: part.name }, to: { id: next.id, name: next.name }, rows, counts, items, rails, preview };
}

export interface Alternative { id: string; name: string; maker: string; family: string; counts: Record<Verdict, number>; good: string[]; bad: string[] }
/** Library parts that could stand in, best first. "Best" means the fewest things that break or stay unknown. It is no judgement about quality. */
export function alternatives(doc: ProjectDoc, ref: string, parts: CatalogPart[], lookup: Lookup, max = 8): Alternative[] {
  const part = doc.parts.find((p) => p.ref === ref); const old = lookup(part?.componentId); if (!part || !old) return []; const linux = (p: CatalogPart) => p.family === 'raspberry-pi' || p.family === 'computer';
  // A computer and a microcontroller both have pins, but one does not do the work of the other.
  const kin = (p: CatalogPart) => p.id !== old.id && isController(p) === isController(old) && (p.family === old.family || (isController(p) && linux(p) === linux(old)));
  return parts.filter(kin).slice(0, 60).map((p) => { const r = replaceReport(doc, ref, p.id, lookup); const say = (v: Verdict) => r.rows.filter((x) => x.verdict === v && (v !== 'same' || x.area !== 'wires')).map((x) => x.title); return { id: p.id, name: p.name, maker: p.manufacturer, family: FAMILIES[p.family], counts: r.counts, good: say('same').slice(0, 4), bad: [...say('lost'), ...say('modify')].slice(0, 4) }; })
    .sort((a, b) => (a.counts.lost * 5 + a.counts.modify * 2 + a.counts.unknown) - (b.counts.lost * 5 + b.counts.modify * 2 + b.counts.unknown) || a.name.localeCompare(b.name)).slice(0, max);
}

/** Which part stood where when a result was made. It is written into the result, because the design goes back and forth and the clock does not. */
export const standing = (doc: Pick<ProjectDoc, 'parts'>): Record<string, string> => Object.fromEntries(doc.parts.filter((p) => p.status !== 'rejected' && p.componentId).map((p) => [p.ref, `${p.componentId}${p.ohms === undefined ? '' : `|${p.ohms}`}`]));
const CODE = /^(firmware|fw|host|test|build|image|twin|syntax|object)/;
/** The part that is another one now than when a result was made, or null when the result still speaks of this design. This is for results from before version 1.3, which say no more than that. What later ones stand on is in subject.ts. A result without it is judged by the replacements on record. */
export function outlived(doc: Pick<ProjectDoc, 'parts' | 'replacements' | 'firmware'>, e: { created: string; kind: string; inputs?: unknown }): { ref: string; /** Null when the part is gone. */ now: string | null } | null {
  const said = (e.inputs as { design?: unknown } | null | undefined)?.design; /* A circuit calls something else its design. */ const then = said && typeof said === 'object' && !Array.isArray(said) && Object.values(said).every((x) => typeof x === 'string') ? (said as Record<string, unknown>) : null; if (!then) { const r = olderThan(doc, e); return r && { ref: r.ref, now: r.to.name }; }
  const now = standing(doc); const board = doc.firmware?.board; for (const [ref, x] of Object.entries(then)) { const there = Object.hasOwn(now, ref); if (there && now[ref] === x) continue; const id = (s: unknown) => String(s).split('|')[0]; /* Code runs on the board. What hangs beside it changes no test of the code. */ if (CODE.test(e.kind) && id(x) !== board && id(now[ref]) !== board) continue; return { ref, now: there ? doc.parts.find((p) => p.ref === ref)!.name : null }; } return null;
}
/** Results from before a replacement describe another design. Host tests of code are only touched when the board under the code changed. */
export function olderThan(doc: { replacements: Replacement[]; firmware: ProjectDoc['firmware'] }, e: { created: string; kind: string }): Replacement | null {
  const code = /^(firmware|fw|host|test|build|image|twin)/.test(e.kind); return [...doc.replacements].reverse().find((r) => e.created < r.at && (!code || r.from.componentId === doc.firmware?.board || r.to.componentId === doc.firmware?.board)) ?? null;
}
