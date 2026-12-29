// Sentences about the mechanical design. A closed list of forms: what fits one of them becomes operations for a proposal, what fits none is not answered here. A number needs its unit, and where something is missing there is a question and no guess.
import type { ProjectDoc } from './project.ts';
import { around, type Body, type MechOp, type MechSide } from './mech.ts';

export type MechWords = { ops: MechOp[]; /** What was understood, and what the owner should know about it. */ says: string[] } | { ask: string } | null;
const CASE = String.raw`(?:enclosure|case|box|housing|shell)`;
const UNIT = String.raw`(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?)`; const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
/** The first length in a sentence, in millimetres. "unit" says that a number stands there without one. */
function length(t: string): number | 'unit' | null { const m = new RegExp(`${NUM}\\s*${UNIT}\\b`, 'i').exec(t); if (m) { const n = Number(m[1]!.replace(',', '.')); return /^c/i.test(m[2]!) ? n * 10 : n; } return /(?<![\w.])\d+(?:[.,]\d+)?(?![\w.])/.test(t) ? 'unit' : null; }
const DIR: Record<string, ['l' | 'w' | 'h', 1 | -1]> = { longer: ['l', 1], shorter: ['l', -1], wider: ['w', 1], narrower: ['w', -1], deeper: ['w', 1], shallower: ['w', -1], taller: ['h', 1], higher: ['h', 1], lower: ['h', -1], flatter: ['h', -1] };
const AXIS_WORD = { l: 'length, from left to right', w: 'width, from front to back', h: 'height' } as const;
const SIDE_WORDS: [RegExp, MechSide[]][] = [[/\bboth sides\b|\bleft and (?:the )?right\b|\bright and (?:the )?left\b|\beach side\b/, ['left', 'right']], [/\bfront and (?:the )?back\b|\bback and (?:the )?front\b/, ['front', 'back']], [/\bleft\b/, ['left']], [/\bright\b/, ['right']], [/\bfront\b/, ['front']], [/\b(?:back|rear)\b/, ['back']], [/\b(?:lid|top)\b/, ['lid']], [/\b(?:floor|bottom|underside)\b/, ['floor']]];
const sides = (t: string): MechSide[] => { for (const [re, s] of SIDE_WORDS.slice(0, 2)) if (re.test(t)) return s; return [...new Set(SIDE_WORDS.slice(2).filter(([re]) => re.test(t)).flatMap(([, s]) => s))]; };
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !['the', 'my', 'a', 'an', 'its', 'our'].includes(w));
/** The bodies a phrase can mean: every word of it has to be in the name, the reference or the name of the part. */
function meant(doc: ProjectDoc, phrase: string): Body[] { const want = words(phrase); if (!want.length) return []; return doc.mechanical.bodies.filter((b) => { const p = doc.parts.find((x) => x.ref === b.ref); const hay = ` ${words(`${b.name} ${b.ref ?? ''} ${p?.name ?? ''} ${p?.role ?? ''}`).join(' ')} `; return want.every((w) => hay.includes(` ${w}`) ); }); }
/** One body, or the reason why none can be named. */
function one(doc: ProjectDoc, phrase: string): Body | { ask: string } | { says: string } { const l = meant(doc, phrase); if (l.length === 1) return l[0]!; if (l.length > 1) return { ask: `Which one do you mean: ${l.map((b) => b.name).join(', or ')}?` }; const want = words(phrase); const part = doc.parts.find((p) => want.length && want.every((w) => ` ${words(`${p.name} ${p.ref} ${p.role}`).join(' ')} `.includes(` ${w}`))); return { says: part ? `${part.name} is in the parts list, but it has no place in the mechanical design yet. Place it on the Mechanical page first.` : `Nothing in the mechanical design is called "${phrase.trim()}".` }; }

/** Reads one sentence. Null means that it is not about mechanics, or has a form that is not on the list. */
export function mechWords(text: string, doc: ProjectDoc): MechWords {
  const t = text.trim().replace(/\s+/g, ' '); const l = t.toLowerCase().replace(/[.!]+$/, ''); const m = doc.mechanical; const e = doc.enclosure; const n = length(l); let x: RegExpExecArray | null;
  const noCase = { ops: [], says: ['This project has no enclosure yet. Say "Generate an enclosure", or start one on the Mechanical page.'] };
  // "Keep the enclosure below 250 millimetres wide."
  if ((x = new RegExp(`\\b(?:keep|make sure|limit)\\b.*\\b${CASE}\\b.*\\b(?:below|under|within|at most|no more than|less than|smaller than|to)\\b.*\\b(wide|long|high|tall|deep)\\b`).exec(l)) || (x = new RegExp(`\\b${CASE}\\b.*\\b(?:must|should|may|can)(?: not|n't)? be (?:no |not )?(?:more|wider|longer|higher|taller|deeper) than\\b.*\\b(wide|long|high|tall|deep)\\b`).exec(l))) {
    if (n === null || n === 'unit') return { ask: 'How many millimetres is the limit?' }; const k = x[1] === 'long' ? 'maxL' : x[1] === 'wide' || x[1] === 'deep' ? 'maxW' : 'maxH';
    return { ops: [{ do: 'limit.set', [k]: n } as MechOp], says: [`The outside of the enclosure may be at most ${n} mm ${x[1]}. Here "${x[1]}" means the ${AXIS_WORD[k === 'maxL' ? 'l' : k === 'maxW' ? 'w' : 'h']}.`, 'Every later change of the size is refused when it would pass this limit.'] };
  }
  // "Make the enclosure 20 millimetres wider."
  if ((x = new RegExp(`\\b(?:make|change|get)\\b.*\\b${CASE}\\b.*\\b(${Object.keys(DIR).join('|')}|smaller|bigger|larger)\\b`).exec(l))) {
    /* Without a number, "smaller" belongs to the older reader, which works out the smallest size. */ if (n === null && (x[1] === 'smaller' || x[1] === 'bigger' || x[1] === 'larger')) return null;
    /* Two lengths or two directions in one sentence cannot be paired by a rule that knows one of each. It asks, and prepares nothing. */ const many = (l.match(new RegExp(`${NUM}\\s*${UNIT}\\b`, 'gi')) ?? []).length > 1 || (l.match(new RegExp(`\\b(?:${Object.keys(DIR).join('|')}|smaller|bigger|larger)\\b`, 'g')) ?? []).length > 1; if (many) return { ask: 'That names more than one size or direction. Say one change at a time, for example "Make the enclosure 10 mm wider".' };
    if (x[1] === 'smaller' || x[1] === 'bigger' || x[1] === 'larger') return n === null ? null : { ask: `In which direction: longer, wider or taller? ${x[1] === 'smaller' ? 'Or shorter, narrower or lower?' : ''}`.trim() };
    if (n === null) return { ask: `By how many millimetres should it be ${x[1]}?` }; if (n === 'unit') return { ask: 'Is that number in millimetres? Say it with its unit.' }; if (!e) return noCase; const [k, sign] = DIR[x[1]!]!;
    return { ops: [{ do: 'case.resize', [`d${k}`]: sign * n } as MechOp], says: [`The inside gets ${n} mm ${x[1]}: its ${AXIS_WORD[k]} goes from ${e.inner[k]} to ${Math.round((e.inner[k] + sign * n) * 1000) / 1000} mm.`, 'Nothing inside is moved. If a part, a mount or an opening would no longer fit, the change is refused.'] };
  }
  // "Make the lid removable."
  if (/\b(?:removable|detachable|screw(?:ed)?(?:-| )(?:on|down)) lid\b/.test(l) && !new RegExp(`\\b(?:generate|create|design|build|make)\\b.*\\b${CASE}\\b`).test(l) || /\b(?:make|have|want)\b.*\blid\b.*\b(?:removable|detachable|come off|screw)/.test(l) || /\bscrew\b.*\blid\b/.test(l)) {
    if (m.style === 'plate') return { ops: [], says: ['A mounting plate has no lid.'] }; if (m.lid === 'screws') return { ops: [], says: ['The lid is held by four screws already, so it comes off.'] };
    return { ops: [{ do: 'lid.set', kind: 'screws' }], says: ['The lid is pressed in with a lip now, which can be pulled off but wears with use. This holds it with four screws in posts in the corners instead.', 'The posts take room in the four corners. The checks say so when a part is in their way.'] };
  }
  // "Create ventilation openings on both sides."
  if (/\b(?:ventilation|vents?|air|cooling) (?:openings?|slots?|holes?|slits?)\b|\bvents?\b.*\b(?:add|create|cut|make|put)\b|\b(?:add|create|cut|make|put)\b.*\bvents?\b/.test(l)) {
    if (!e) return noCase; const s = sides(l.replace(/\bsides?\b(?! of)/, (w) => w)); if (/\b(?:remove|close|no|without|delete)\b/.test(l)) return s.length ? { ops: [{ do: 'vents.remove', sides: s }], says: [`The slots on the ${s.join(' and the ')} go away.`] } : { ask: 'On which side should the slots go away?' };
    if (!s.length) return { ask: 'On which sides: left, right, front, back, the lid or the floor?' };
    return { ops: [{ do: 'vents.set', sides: s, count: 6, slotW: 2, slotH: 14, pitch: 5 }], says: [`Six slots of 2 mm on the ${s.join(' and the ')}, in the middle of each.`, 'Whether this moves enough air is not worked out. That needs a measurement on the real thing.'] };
  }
  // "Add mounting holes for the Raspberry Pi."
  if ((x = /\b(?:add|create|make|put|give)\b.*\b(?:mounting holes?|standoffs?|mounts?|mounting posts?)\b.*?\b(?:for|under|to|below)\b (.+)$/.exec(l))) {
    if (!e) return noCase; const b = one(doc, x[1]!); if ('ask' in b) return b; if ('says' in b) return { ops: [], says: [b.says] };
    if (!b.holes.length || b.holesBasis === 'unknown') return { ops: [], says: [`No mounting holes of ${b.name} are on record, so nothing can be made for them. Enter their places from its drawing on the Mechanical page. They are never guessed.`] };
    return { ops: [{ do: 'mount.add', id: b.id, standoff: 5, postD: 6 }], says: [`${b.holes.length} posts of 5 mm under ${b.name}, where its own holes are. The places of these holes are ${b.holesBasis === 'verified' || b.holesBasis === 'reported' ? 'from a document' : b.holesBasis === 'user' ? 'entered by you' : 'an estimate'}.`] };
  }
  // "Give the USB ports more clearance."
  if ((x = /\b(?:give|leave|keep)\b (.+?) (?:(?:\d[\d.,]*\s*\w+\s+)?(?:of )?)?(?:more |extra |some )?(?:clearance|room|space|free space)\b/.exec(l)) || (x = /\b(?:more|extra) (?:clearance|room|space)\b.*?\b(?:for|around|in front of)\b (.+)$/.exec(l))) {
    const phrase = x[1]!.replace(new RegExp(`${NUM}\\s*${UNIT}?`, 'gi'), ' ').replace(/\b(?:ports?|connectors?|sockets?|jacks?|plugs?|of|more|extra|at least)\b/g, ' ').trim(); const want = words(phrase);
    const hits = m.bodies.flatMap((b) => b.connectors.filter((c) => want.length && want.every((w) => ` ${words(`${c.name} ${b.name}`).join(' ')} `.includes(` ${w}`))).map((c) => ({ b, c })));
    if (!hits.length) { const b = one(doc, phrase); if ('ask' in b) return b; if ('says' in b) return { ops: [], says: [`No connector called "${phrase}" is on record. Enter where the connectors are on the Mechanical page first.`] }; if (!b.connectors.length) return { ops: [], says: [`${b.name} has no connectors on record. Enter where they are on the Mechanical page first.`] }; hits.push(...b.connectors.map((c) => ({ b, c }))); }
    if (n === 'unit') return { ask: 'Is that number in millimetres? Say it with its unit.' }; if (n === null) return { ask: `How many millimetres should stay free in front of ${hits.map((h) => h.c.name).join(', ')}? Now it ${hits.length > 1 ? 'is' : 'is'} ${[...new Set(hits.map((h) => h.c.clear))].join(' and ')} mm.` };
    return { ops: hits.map((h) => ({ do: 'body.clear' as const, id: h.b.id, connector: h.c.id, clear: n })), says: [`${n} mm stay free in front of ${hits.map((h) => `${h.c.name} of ${h.b.name}`).join(', ')}.`, 'Nothing is moved by this. The checks now say where something is in the way, or where an opening is missing.'] };
  }
  // "Move the display to the front panel." and "Move the board 5 mm to the left."
  if ((x = /\b(?:move|put|place|mount|shift)\b (.+?) (?:\d[\d.,]*\s*\w+ )?(?:to|on|onto|against|at|towards?|in) (?:the )?(front|back|rear|left|right|lid|top|floor|bottom)(?: (?:panel|wall|side|face|plate))?$/.exec(l)) || (x = /\b(?:move|shift|slide)\b (.+?) (?:by )?\d[\d.,]*\s*\w+ (up|down|left|right|forwards?|back(?:wards?)?)$/.exec(l))) {
    const phrase = x[1]!.replace(new RegExp(`(?:by )?${NUM}\\s*${UNIT}?`, 'gi'), ' '); if (new RegExp(`^(?:the )?${CASE}$`).test(phrase.trim())) return null; const b = one(doc, phrase); if ('ask' in b) return b; if ('says' in b) return { ops: [], says: [b.says] }; const where = x[2]!;
    if (n === 'unit') return { ask: 'Is that number in millimetres? Say it with its unit.' };
    if (n !== null) { const by = where === 'left' ? { x: -n } : where === 'right' ? { x: n } : where.startsWith('forward') ? { y: -n } : where.startsWith('back') || where === 'rear' ? { y: n } : where === 'up' || where === 'top' || where === 'lid' ? { z: n } : where === 'down' || where === 'floor' || where === 'bottom' ? { z: -n } : { y: -n }; return { ops: [{ do: 'body.move', id: b.id, by }], says: [`${b.name} moves ${n} mm ${where === 'front' ? 'to the front' : where}.`] }; }
    if (!e) return noCase; const side: MechSide = where === 'rear' ? 'back' : where === 'top' ? 'lid' : where === 'bottom' ? 'floor' : (where as MechSide);
    return { ops: [{ do: 'body.face', id: b.id, side }], says: [`${b.name} goes against the ${side}, in the middle of it, and counts as fixed there.`, 'Its wires and its connectors are not looked at by this. The checks say what is in the way afterwards.'] };
  }
  // "Round the corners by 4 mm."
  if (/\bround(?:ed)?\b.*\bcorners?\b|\bcorner radius\b/.test(l)) { if (n === 'unit') return { ask: 'Is that number in millimetres? Say it with its unit.' }; if (n === null) return { ask: 'Which radius, in millimetres?' }; return { ops: [{ do: 'corner.set', r: n }], says: [`The four vertical outside edges get a radius of ${n} mm. The inside stays square.`] }; }
  // "Generate a 3D-printable enclosure." and "Create an enclosure with a removable lid."
  if (new RegExp(`\\b(?:generate|create|design|build|make|start|draft)\\b.*\\b${CASE}\\b`).test(l) || new RegExp(`\\b${CASE}\\b.*\\b(?:3d[- ]?print|print)`).test(l)) {
    const lid: MechOp[] = /\b(?:removable|detachable|screw)/.test(l) && m.lid !== 'screws' && m.style !== 'plate' ? [{ do: 'lid.set', kind: 'screws' }] : []; const print = 'Whether it can be printed depends on your printer and material, and is not checked here. Build the model on the Mechanical page, then print one corner first.';
    if (e) return { ops: lid, says: [`This project has an enclosure already, ${e.inner.l} by ${e.inner.w} by ${e.inner.h} mm inside.${lid.length ? ' Its lid gets four screws.' : ''}`, print] };
    const a = around(doc); if (!a) return { ask: 'How large should the inside be? No part is placed with a known size yet, so nothing can be worked out. Say it as length by width by height in millimetres, or place the parts first.' };
    return { ops: [{ do: 'case.start', l: a.l, w: a.w, h: a.h }, ...lid], says: [`An enclosure of ${a.l} by ${a.w} by ${a.h} mm inside: the smallest box around the parts where they stand, with 3 mm of air.${a.left.length ? ` Not counted, because their size is unknown: ${a.left.join(', ')}.` : ''}`, 'Walls of 2.4 mm and a gap of 0.3 mm for the lid are starting values and no measurements.', print] };
  }
  return null;
}
