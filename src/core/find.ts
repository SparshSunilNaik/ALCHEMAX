// Finds the exact library part that a phrase stands for. If several fit, all of them go back to the owner, and nothing is picked quietly.
import { FAMILIES, type CatalogPart, type Family } from './catalog.ts';
import { searchLibrary, words } from './identity.ts';
import { familyOf, free, identify, type OwnedRow } from './owned.ts';
import type { Choice } from './talk.ts';
import { spelled, tidy } from './wish.ts';

export type FoundPart = { kind: 'part'; part: CatalogPart; owned: boolean } | { kind: 'which'; ask: string; options: Choice[]; how?: string } | { kind: 'none'; name: string };
/** Everyday words for a kind of part. "An encoder" names no model, so it leads to a choice. */
const KINDS: [RegExp, Family, RegExp?][] = [
  [/^(?:rotary )?(?:encoders?|knobs?|dials?)$/, 'encoder'], [/^(?:push ?|tactile )?(?:buttons?|switch(?:es)?)$/, 'button', /tactile/i], [/^(?:small |tiny |little )?(?:oled|status)(?: display| screen)?$/, 'display', /oled/i], [/^(?:touch ?)(?:screen|display)$/, 'display', /touch/i], [/^(?:small |tiny |little |bigger |larger )?(?:displays?|screens?)$/, 'display'], [/^(?:temperature|climate|humidity|pressure|weather)(?: and \w+)?(?: sensor)?$/, 'sensor', /temperature|bme/i], [/^(?:light|brightness)(?: sensor)$/, 'sensor', /light/i], [/^(?:motion|tilt|acceleration)(?: sensor)?$|^(?:accelerometer|gyro(?:scope)?|imu)$/, 'sensor', /accel/i], [/^sensors?$/, 'sensor'],
  [/^(?:(?:red|blue|green) )?leds?$/, 'led'], [/^(?:fans?|coolers?|cooling)$/, 'fan'], [/^(?:servos?|motors?)$/, 'motor'], [/^(?:voltage )?regulators?$/, 'regulator'], [/^(?:power )?suppl(?:y|ies)$/, 'power'], [/^resistors?$/, 'passive', /resistor/i], [/^capacitors?$/, 'passive', /capacitor/i], [/^level (?:shifters?|converters?)$/, 'level-shifter'], [/^usb hubs?$/, 'usb', /hub/i], [/^keyboards?$/, 'usb', /keyboard/i], [/^esp32(?: board)?$/, 'esp32-board'], [/^arduino(?: board)?$/, 'arduino-board'], [/^(?:raspberry pi )?pico(?: board)?$/, 'rp2-board'], [/^raspberry pi$/, 'raspberry-pi', /raspberry pi (?!m\.2)/i],
];
const choice = (p: CatalogPart): Choice => ({ id: p.id, name: p.name, note: p.manufacturer });
/** A name without the detail in brackets. "Arduino UNO R3" and "Raspberry Pi 5" are whole names. */
const plain = (s: string) => words(s.replace(/\s*\([^)]*\)/g, ''));

const SMALL = new Set(['the', 'a', 'an', 'for', 'with', 'and', 'of', 'model', 'board', 'module', 'part', 'new', 'one', 'my', 'some', 'small', 'little']);
export function findPart(phrase: string, parts: CatalogPart[], owned: OwnedRow[] = []): FoundPart {
  const mine = /\b(?:my|our)\b|\b(?:i|we) (?:have|own)\b/i.test(phrase); const q = spelled(tidy(phrase)).slice(0, 160); const by = (id: string | undefined) => parts.find((p) => p.id === id); if (!q) return { kind: 'none', name: phrase.trim().slice(0, 160) };
  const same = by(phrase.trim()); if (same) return { kind: 'part', part: same, owned: owned.some((o) => o.doc.componentId === same.id) };
  const w = words(q); const has = owned.filter((o) => { const n = words(`${o.doc.name} ${by(o.doc.componentId)?.name ?? ''}`); return w.length > 0 && w.every((x) => n.includes(x)); });
  // "My Raspberry Pi 3" is the one on the list, if its model is settled there.
  const settled = [...new Map(has.filter((o) => o.doc.componentId && by(o.doc.componentId)).map((o) => [o.doc.componentId!, o])).values()]; if (settled.length === 1 && (mine || identify(q, parts).kind !== 'exact')) return { kind: 'part', part: by(settled[0]!.doc.componentId)!, owned: true };
  const m = identify(q, parts); if (m.kind === 'exact') return { kind: 'part', part: m.part, owned: settled.some((o) => o.doc.componentId === m.part.id) };
  if (m.kind === 'which') { const f = m.family; return { kind: 'which', ask: `There are several boards called ${f.title}. Which one do you have?`, how: f.how, options: f.options.map((o) => { const p = parts.find((x) => identify(o.name, [x]).kind === 'exact'); return { id: p?.id ?? `name:${o.name}`, name: o.name, note: `${o.tell}${p ? '' : ' Not in your library yet.'}` }; }) }; }
  const open = has.find((o) => familyOf(o.doc)); if (mine && open) return findPart(familyOf(open.doc)!.title, parts, []);
  const full = parts.filter((p) => { const n = plain(p.name); return n.length === w.length && w.every((x, i) => n[i] === x); }); if (full.length === 1) return { kind: 'part', part: full[0]!, owned: false };
  const low = q.toLowerCase().replace(/^(?:small|tiny|little|simple|second|another|extra) /, ''); const kind = KINDS.find(([re]) => re.test(low)); const several = (l: CatalogPart[]): FoundPart => (l.length === 1 ? { kind: 'part', part: l[0]!, owned: owned.some((o) => o.doc.componentId === l[0]!.id) } : { kind: 'which', ask: `Your library has several parts that fit "${q}". Which one should it be?`, options: [...l].sort((a, b) => Number(owned.some((o) => o.doc.componentId === b.id && free(o.doc) > 0)) - Number(owned.some((o) => o.doc.componentId === a.id && free(o.doc) > 0))).slice(0, 8).map((p) => (owned.some((o) => o.doc.componentId === p.id && free(o.doc) > 0) ? { ...choice(p), note: 'You have it' } : choice(p))) });
  if (kind) { const l = parts.filter((p) => p.family === kind[1] && (!kind[2] || kind[2].test(`${p.name} ${p.summary}`))); if (l.length) return several(l); }
  /* A resistor is its value. Ten ohms and ten kilohms share a number and nothing else. */ const ohm = /^(\d+(?:[.,]\d+)?)\s*(k|kilo|m|mega|meg|r)?\s*(?:ohms?|Ω|r)?\s*(?:pull-?\s?(?:up|down)\s*)?(resistors?|ohms?|Ω)?$/i.exec(q); if (ohm && (ohm[3] || /ohm|Ω|[kr]$/i.test(q))) { const v = Number(ohm[1]!.replace(',', '.')) * (/^k/i.test(ohm[2] ?? '') ? 1e3 : /^m/i.test(ohm[2] ?? '') ? 1e6 : 1); const l = parts.filter((p) => p.family === 'passive' && p.ratings.resistanceOhm?.typ === v); return l.length ? several(l) : { kind: 'none', name: q }; }
  const hits = searchLibrary(q, parts, (p) => FAMILIES[p.family]).filter((h) => !h.related); const exact = hits.filter((h) => h.exact); if (exact.length === 1) return several([exact[0]!.part]);
  // One hit that shares only some of the words is a suggestion. A number alone says nothing.
  if (hits.length === 1) { const p = hits[0]!.part; const all = new Set(words(`${p.manufacturer} ${p.name} ${p.mpn} ${p.variant} ${FAMILIES[p.family]} ${p.summary} ${p.interfaces.join(' ')}`)); const lacks = w.filter((x) => !SMALL.has(x) && !all.has(x) && ![...all].some((y) => x.length > 3 && (y.startsWith(x) || x.startsWith(y) && y.length > 3 || y.includes(x)))); if (lacks.length) return lacks.length < w.filter((x) => !SMALL.has(x)).length && /[a-z]{3}/.test(w.filter((x) => !lacks.includes(x) && !SMALL.has(x)).join(' ')) ? { kind: 'which', ask: `Nothing in your library is called "${q}". This is the nearest. Is it the one?`, options: [choice(p)] } : { kind: 'none', name: q }; }
  return hits.length ? several(hits.slice(0, 8).map((h) => h.part)) : { kind: 'none', name: q };
}
