// What counts as a plain order for a workbench. The reviews kept finding sentences that were no orders and still prepared something: a question, a thought, a report of what somebody said, an order with a condition.
// A list of what is no order never ends. So this says what an order IS: one sentence that begins with a verb from a short list, made of words that the workbenches know or that name something in the design. Everything else prepares nothing.
import type { ProjectDoc } from './project.ts';

const LEAD = /^(?:(?:please|now|then|next|also|ok|okay|and)[,\s]+|(?:can|could|would|will) you (?:please )?|let's |let us |i want (?:you )?to |i would like (?:you )?to |i'd like (?:you )?to )+/i;
/** Only behind one of these is a question mark still an order: "Can you make the lid removable?" */
const ASKS_FOR = /^(?:(?:please|now|then|ok|okay)[,\s]+)*(?:can|could|would|will) you\b/i;
const TAIL = /(?:[,\s]+(?:please|thanks|thank you|when you can|when you have time|no rush|for me|now))+$/i;
const VERBS = new Set('make create generate build design complete finish add give put place move shift turn rotate round keep limit set print prepare plan export write blink read widen lengthen shorten raise lower'.split(' '));
/** The one thing that a workbench can take away by a sentence is a row of ventilation slots. So these verbs are an order only beside that word. "Remove the removable lid" and "Delete the bill of materials" are none: a reader that can only add or set would have read them as what they name. */
const TAKES_AWAY = new Set(['remove', 'delete']); const TAKEN = /^(?:vents?|ventilation|slots?)$/;
/** A small word right behind the verb makes another verb of it: "give up", "move on", "turn off", "put off". None of those is an order here. */
const PARTICLE = new Set('up on off out away over back down in for to with from of as at by into onto sure'.split(' '));
/** Words of comparison. With more than one number beside one of them nobody can say which number is meant. */
const MORE = /^(?:wider|narrower|longer|shorter|taller|higher|lower|deeper|thicker|thinner|bigger|larger|smaller)$/;
/** Words that turn an order into something else: a refusal, a condition, a comparison, another thing. No name in a design can bring them in. */
const TURNS = new Set('not no non never nor neither none nothing without except but if unless or maybe perhaps when whenever once until till while after before than less least fewer another other else instead only just dont do does did should would could might may must will shall cannot cant wont unused later told say said says ask asked'.split(' '));
const MATERIAL = new Set('petg pla abs asa tpu nylon polycarbonate acrylic plywood mdf aluminium aluminum cardboard'.split(' '));
const WORDS = new Set(`the a an of on to by in with and at for from into onto as its it this that my all both each every one two three four per
 enclosure case box housing shell lid cover top bottom base floor wall walls panel panels plate front back rear left right side sides inside outside inner outer corner corners edge edges radius hole holes mounting mount mounts standoff standoffs post posts screw screws opening openings cutout cutouts slot slots vent vents ventilation air clearance room space gap connector connectors port ports usb cable cables display screen button buttons board sensor controller keyboard module light led part parts body bodies raspberry pi pico esp32 arduino
 wide wider narrow narrower long longer short shorter tall taller high higher low lower deep deeper thick thicker thin thinner big bigger large larger small smaller removable screwed pressed snap rounded printable printed 3d print
 mm millimetre millimetres millimeter millimeters cm centimetre centimetres centimeter centimeters x below under above over most max maximum min minimum more up down forward backward
 bill materials material bom list shopping assembly guide order sequence steps instructions procurement worksheet petg pla abs asa tpu nylon polycarbonate acrylic plywood mdf aluminium aluminum cardboard laser cut hand piece pieces
 test tests experiment plan rail supply volt volts v voltage current measurement measurements reading readings
 firmware code program sketch pin pins file files header design project circuit invention blink blinking read every second seconds minute serial uart telemetry pwm fade dim brightness i2c spi log logging value values temperature
 rest whole complete everything export package`.split(/\s+/));
const NUMBER = /^\d+(?:[.,]\d+)?(?:mm|cm|v|ma|a|s|ms|k|hz|d)?$/;
/** Words that name something in this design: its parts, supplies and bodies. */
/* A name in a design can come from a file of somebody else, so it gives very little: its reference, the pieces of it that carry a digit (a part number, "3.3"), and a word only when the record of that part in the library has the same word in its own name. It never gives a verb or one of the turning words. A body called "Keep wondering whether" makes nothing harmless. */
export function knownWords(doc: ProjectDoc | null, nameOf: (componentId: string | undefined) => string | undefined = () => undefined): Set<string> {
  const out = new Set<string>(); if (!doc) return out; const split = (s: string | undefined) => (s ?? '').toLowerCase().split(/[^a-z0-9.]+/).map((x) => x.replace(/\.+$/, '')).filter((w) => w.length > 1 && !TURNS.has(w) && !VERBS.has(w) && !TAKES_AWAY.has(w) && !PARTICLE.has(w));
  const add = (s: string | undefined, record?: string) => { const own = new Set(split(record)); for (const w of split(s)) if (/\d/.test(w) || own.has(w)) out.add(w); }; /* A reference or the name that a supply has in the records counts as one piece, and only when it is one: "bob-thinks" gives neither "bob" nor "thinks". */ const ref = (s: string | undefined) => { const w = (s ?? '').toLowerCase(); if (/^[a-z0-9.]+$/.test(w) && /\d/.test(w) && !TURNS.has(w) && !VERBS.has(w)) out.add(w); };
  const recordOf = new Map<string, string | undefined>(); for (const p of doc.parts) { const r = nameOf(p.componentId); recordOf.set(p.ref, r); ref(p.ref); add(p.name, r); add(p.role, r); } for (const r of doc.rails) { ref(r.id); add(r.name); }
  for (const b of doc.mechanical?.bodies ?? []) { const x = b as { name?: string; ref?: string }; add(x.name, x.ref ? recordOf.get(x.ref) : undefined); } for (const b of doc.enclosure?.boards ?? []) add(b.name); for (const c of doc.enclosure?.cutouts ?? []) add(c.name); return out;
}
/** The order without its polite words, or null when the message is no plain order. */
export function plainOrder(text: string, known: Set<string> = new Set()): string | null {
  let t = text.trim(); if (!t || t.length > 300 || /[\n\r]/.test(t) || /[^\x20-\x7e°µΩ×]/.test(t)) return null;
  /* A quoted, struck-out or commented line, or an entry of a list, is something that was copied and no order. So is anything with such marks inside. */ if (/^[^a-z0-9]/i.test(t) || /[~>*_#[\]`|\\<{}=]/.test(t)) return null;
  /* One question mark at the very end, behind "can you", is still an order. Any other is a question. */ if (t.includes('?') && (!/^[^?!]*\?$/.test(t) || !ASKS_FOR.test(t))) return null; t = t.replace(/[.!?]+$/, '').trim(); if (/[?!;:"()]/.test(t) || /[.]\s/.test(t)) return null;
  t = t.replace(TAIL, '').trim(); const lead = LEAD.exec(t)?.[0] ?? ''; const core = t.slice(lead.length).trim(); if (!core || /,/.test(core) || /'/.test(core)) return null;
  /* A size with a minus sign, a range or a fraction is not one number. Nothing is picked from it. */ if (/(?:^|\s)-\s*\d|\d\s*-\s*\d|\d\s*\/\s*\d|\//.test(core)) return null;
  const words = core.toLowerCase().split(/[^a-z0-9.]+/).map((w) => w.replace(/\.+$/, '')).filter(Boolean); const first = words[0]!; const away = TAKES_AWAY.has(first) && words.some((w) => TAKEN.test(w)); const starts = VERBS.has(first) || away || (/^(?:3d|laser|hand)$/.test(first) && /^(?:print|cut)$/.test(words[1] ?? '')); if (!starts || words.length < 2) return null; if (PARTICLE.has(words[1]!)) return null;
  /* Found by the fifth look, each read as something that was not said. "Read" is an order for a program only. "Make a test" and "make a plan" name no thing that a workbench makes. A size "per side" or "on the left and the right" is two sizes. What takes vents away says nothing about a lid. A print in wood or metal is no print. */
  if (first === 'read' && !words.some((w) => /^(?:sensor|button|buttons|pin|pins|value|values|temperature|i2c|spi|uart|serial)$/.test(w))) return null; if (/^(?:make|create|build)$/.test(first) && /^an?$/.test(words[1] ?? '') && /^(?:test|tests|plan|experiment)$/.test(words[2] ?? '')) return null;
  if (words.some((w) => MORE.test(w)) && (words.includes('per') || words.includes('each') || words.includes('both') || (words.includes('left') && words.includes('right')) || (words.includes('front') && words.includes('back')))) return null; if (away && words.some((w) => /^(?:lid|cover|removable|screwed|screws?|bill|guide|materials)$/.test(w))) return null;
  if ((first === 'print' || words[1] === 'print') && words.some((w) => /^(?:cardboard|plywood|mdf|acrylic|aluminium|aluminum)$/.test(w))) return null;
  /* "10 x 20 mm wider" and "10 mm wider x 2": two numbers beside one comparison. */ if (words.some((w) => MORE.test(w)) && words.filter((w) => /^\d/.test(w)).length > 1) return null;
  /* Two materials in one sentence are two wishes, and one of them would be dropped. */ if (words.filter((w) => MATERIAL.has(w)).length > 1) return null;
  return words.every((w, i) => (i === 0 && (VERBS.has(w) || away)) || (!TURNS.has(w) && (WORDS.has(w) || known.has(w) || NUMBER.test(w)))) ? core : null;
}
