// What counts as a plain order for a workbench. The reviews kept finding sentences that were no orders and still prepared something: a question, a thought, a report of what somebody said, an order with a condition.
// A list of what is no order never ends. So this says what an order IS: one sentence that begins with a verb from a short list, made of words that the workbenches know or that name something in the design. Everything else prepares nothing.
import type { ProjectDoc } from './project.ts';

const LEAD = /^(?:(?:please|now|then|next|also|ok|okay|and)[,\s]+|(?:can|could|would|will) you (?:please )?|let's |let us |i want (?:you )?to |i would like (?:you )?to |i'd like (?:you )?to )+/i;
/** Only behind one of these is a question mark still an order: "Can you make the lid removable?" */
const ASKS_FOR = /^(?:(?:please|now|then|ok|okay)[,\s]+)*(?:can|could|would|will) you\b/i;
const TAIL = /(?:[,\s]+(?:please|thanks|thank you|when you can|when you have time|no rush|for me|now))+$/i;
const VERBS = new Set('make create generate build design complete finish add give put place move shift turn rotate round keep limit set remove delete print prepare plan export write blink read widen lengthen shorten raise lower'.split(' '));
/** Words that turn an order into something else: a refusal, a condition, a comparison, another thing. No name in a design can bring them in. */
const TURNS = new Set('not no non never nor neither none nothing without except but if unless or maybe perhaps when whenever once until till while after before than less least fewer another other else instead only just dont do does did should would could might may must will shall cannot cant wont unused later told say said says ask asked'.split(' '));
const MATERIAL = new Set('petg pla abs asa tpu nylon polycarbonate acrylic plywood mdf aluminium aluminum cardboard'.split(' '));
const WORDS = new Set(`the a an of on to by in with and at for from into onto as its it this that my all both each every one two three four per is be
 enclosure case box housing shell lid cover top bottom base floor wall walls panel panels plate front back rear left right side sides inside outside inner outer corner corners edge edges radius hole holes mounting mount mounts standoff standoffs post posts screw screws opening openings cutout cutouts slot slots vent vents ventilation air clearance room space gap connector connectors port ports usb cable cables display screen button buttons board sensor controller keyboard module light led part parts body bodies raspberry pi pico esp32 arduino
 wide wider narrow narrower long longer short shorter tall taller high higher low lower deep deeper thick thicker thin thinner big bigger large larger small smaller removable screwed pressed snap rounded printable printed 3d print
 mm millimetre millimetres millimeter millimeters cm centimetre centimetres centimeter centimeters x below under above over most max maximum min minimum more up down forward backward
 bill materials material bom list shopping assembly guide order sequence steps instructions procurement worksheet petg pla abs asa tpu nylon polycarbonate acrylic plywood mdf aluminium aluminum cardboard laser cut hand piece pieces
 test tests experiment plan rail supply volt volts v voltage current measurement measurements reading readings
 firmware code program sketch pin pins file files header design project circuit invention blink blinking read every second seconds minute serial uart telemetry pwm fade dim brightness i2c spi log logging value values temperature
 rest whole complete everything export package`.split(/\s+/));
const NUMBER = /^\d+(?:[.,]\d+)?(?:mm|cm|v|ma|a|s|ms|k|hz|d)?$/;
/** Words that name something in this design: its parts, supplies and bodies. */
export function knownWords(doc: ProjectDoc | null): Set<string> { const out = new Set<string>(); if (!doc) return out; const add = (s: string | undefined) => { for (const x of (s ?? '').toLowerCase().split(/[^a-z0-9.]+/)) { const w = x.replace(/\.+$/, ''); /* A name gives its nouns and numbers. Its small words give nothing: a part called "NOT gate (do not populate if unused)" must not make "not" and "if" harmless. */ if (w.length > 1 && !TURNS.has(w)) out.add(w); } }; for (const p of doc.parts) { add(p.ref); add(p.name); add(p.role); } for (const r of doc.rails) { add(r.id); add(r.name); } for (const b of doc.mechanical?.bodies ?? []) add((b as { name?: string }).name); for (const b of doc.enclosure?.boards ?? []) add(b.name); for (const c of doc.enclosure?.cutouts ?? []) add(c.name); return out; }
/** The order without its polite words, or null when the message is no plain order. */
export function plainOrder(text: string, known: Set<string> = new Set()): string | null {
  let t = text.trim(); if (!t || t.length > 300 || /[\n\r]/.test(t) || /[^\x20-\x7e°µΩ×]/.test(t)) return null;
  /* A quoted, struck-out or commented line, or an entry of a list, is something that was copied and no order. So is anything with such marks inside. */ if (/^[^a-z0-9]/i.test(t) || /[~>*_#[\]`|\\<{}=]/.test(t)) return null;
  /* One question mark at the very end, behind "can you", is still an order. Any other is a question. */ if (t.includes('?') && (!/^[^?!]*\?$/.test(t) || !ASKS_FOR.test(t))) return null; t = t.replace(/[.!?]+$/, '').trim(); if (/[?!;:"()]/.test(t) || /[.]\s/.test(t)) return null;
  t = t.replace(TAIL, '').trim(); const lead = LEAD.exec(t)?.[0] ?? ''; const core = t.slice(lead.length).trim(); if (!core || /,/.test(core) || /'/.test(core)) return null;
  /* A size with a minus sign, a range or a fraction is not one number. Nothing is picked from it. */ if (/(?:^|\s)-\s*\d|\d\s*-\s*\d|\d\s*\/\s*\d|\//.test(core)) return null;
  const words = core.toLowerCase().split(/[^a-z0-9.]+/).map((w) => w.replace(/\.+$/, '')).filter(Boolean); const first = words[0]!; const starts = VERBS.has(first) || (/^(?:3d|laser|hand)$/.test(first) && /^(?:print|cut)$/.test(words[1] ?? '')); if (!starts || words.length < 2) return null;
  /* Two materials in one sentence are two wishes, and one of them would be dropped. */ if (words.filter((w) => MATERIAL.has(w)).length > 1) return null;
  return words.every((w, i) => (i === 0 && VERBS.has(w)) || (!TURNS.has(w) && (WORDS.has(w) || known.has(w) || NUMBER.test(w)))) ? core : null;
}
