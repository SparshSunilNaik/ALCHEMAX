// A structured engineering request: what a message asks for, as data. A language model may fill it in, and it decides nothing by doing so. Every operation comes from a closed list, and each is carried out by saying the one sentence that the fixed readers already know. So the rules, the gates and the checks stay where they are, and a model can only choose among things that the owner could have typed.
import { z } from 'zod';
import type { ProjectDoc } from './project.ts';

/** The operations, each with the sentence that carries it out. `changes` are the ones that end in a proposal; the others only show or answer. `bench` are read by a workbench, the others by the older readers. */
export const OPS = {
  'part.remove': { changes: true, bench: false, needs: ['ref'], says: 'Leave a part out of the design' }, 'part.add': { changes: true, bench: false, needs: ['what'], says: 'Add a part' }, 'part.replace': { changes: true, bench: false, needs: ['ref', 'what'], says: 'Put another part in the place of one' },
  'wire.move': { changes: true, bench: false, needs: ['ref', 'pin2'], says: 'Move the signal wire of a part to another pin' }, 'wire.disconnect': { changes: true, bench: false, needs: ['ref'], says: 'Take the wires of a part away' }, 'wire.connect': { changes: true, bench: false, needs: ['ref', 'pin', 'ref2', 'pin2'], says: 'Connect two named pins' },
  'enclosure.shrink': { changes: true, bench: false, needs: [], says: 'Make the enclosure as small as its content allows' }, 'enclosure.make': { changes: true, bench: true, needs: [], says: 'Work out an enclosure around the parts' }, 'enclosure.resize': { changes: true, bench: true, needs: ['mm', 'direction'], says: 'Change one size of the enclosure by a number of millimetres' },
  'lid.removable': { changes: true, bench: true, needs: [], says: 'A lid that can be taken off' }, vents: { changes: true, bench: true, needs: [], says: 'Ventilation openings' }, limit: { changes: true, bench: true, needs: ['mm', 'direction'], says: 'A limit for the outside size of the enclosure' },
  'firmware.generate': { changes: true, bench: true, needs: [], says: 'Write a program from the wiring' }, bom: { changes: true, bench: true, needs: [], says: 'Bill of materials and assembly steps' }, 'bench.plan': { changes: true, bench: true, needs: ['ref'], says: 'A test plan for one supply' }, 'plan.complete': { changes: true, bench: true, needs: [], says: 'The plan across all workbenches' }, print: { changes: true, bench: true, needs: ['what'], says: 'Make the enclosure from a material' },
  buy: { changes: false, bench: true, needs: [], says: 'What still has to be bought' }, 'measure.first': { changes: false, bench: true, needs: [], says: 'What to measure first' }, export: { changes: false, bench: true, needs: [], says: 'The invention as one file' }, readiness: { changes: false, bench: true, needs: [], says: 'How far the invention has come' }, unverified: { changes: false, bench: true, needs: [], says: 'What is not verified' },
  impact: { changes: false, bench: true, needs: ['ref'], says: 'What replacing a part touches' }, where: { changes: false, bench: true, needs: ['ref'], says: 'Where a part is used' }, 'show.wiring': { changes: false, bench: false, needs: [], says: 'The wiring' }, 'show.power': { changes: false, bench: false, needs: [], says: 'The power of each supply' }, 'show.pins': { changes: false, bench: false, needs: [], says: 'The pins that are free' }, check: { changes: false, bench: false, needs: [], says: 'What the rules find' }, next: { changes: false, bench: false, needs: [], says: 'What to do next' },
  /** A question that the records may answer. The owner's own words are read, not a sentence of the model. */ answer: { changes: false, bench: false, needs: ['what'], says: 'A question about the design' },
  /** Something that ALCHEMAX does not do. It is named, and nothing is done about it. */ unsupported: { changes: false, bench: false, needs: ['what'], says: 'Not something ALCHEMAX does' },
} as const satisfies Record<string, { changes: boolean; bench: boolean; needs: readonly ('ref' | 'ref2' | 'pin' | 'pin2' | 'mm' | 'direction' | 'what')[]; says: string }>;
export type OpName = keyof typeof OPS; export const OP_NAMES = Object.keys(OPS) as [OpName, ...OpName[]];
export const DIRECTIONS = ['wider', 'narrower', 'longer', 'shorter', 'taller', 'lower', 'wide', 'long', 'high'] as const; export const SIDES = ['both', 'left', 'right', 'front', 'back'] as const;
const Word = z.string().trim().min(1).max(80);
export const Operation = z.object({ op: z.enum(OP_NAMES), /** A part or a supply of this design, by its reference or id. */ ref: Word.optional(), ref2: Word.optional(), pin: Word.optional(), pin2: Word.optional(), /** A length in millimetres, as the message gives it. */ mm: z.number().finite().positive().max(2000).optional(), direction: z.enum(DIRECTIONS).optional(), side: z.enum(SIDES).optional(), /** Words of the message itself: the part that is asked for, or what cannot be done. */ what: Word.optional() }).strict();
export type Operation = z.infer<typeof Operation>;
export const Request = z.object({
  /** One sentence about what the owner wants. Shown, and never acted on. */ objective: z.string().max(300).default(''),
  /** Whether the message orders something, asks, or only thinks aloud. */ kind: z.enum(['order', 'question', 'hedge']),
  operations: z.array(Operation).max(6).default([]),
  /** Conditions of the owner, word for word from the message. */ constraints: z.array(z.string().trim().min(2).max(200)).max(6).default([]),
  /** What the message leaves open and has to be asked. */ missing: z.array(z.string().max(200)).max(4).default([]),
}).strict();
export type Request = z.infer<typeof Request>;

const flat = (s: string) => ` ${s.toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/(?<!\d)\.|\.(?!\d)/g, ' ').replace(/[^a-z0-9.'µω°+\-]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
/** Whether these words stand in the message as they are. A model may point at words of the owner. It may not bring its own. */
export const saidIn = (message: string, words: string): boolean => { const w = flat(words).trim(); return w.length > 0 && flat(message).includes(` ${w} `); };
/** Whether a number stands in the message: as it is, or as centimetres of it. */
const numberIn = (message: string, mm: number): boolean => { const l = [...message.matchAll(/(\d+(?:[.,]\d+)?)\s*(cm|centimet\w*|mm|millimet\w*|m\b)?/gi)].map((m) => ({ n: Number(m[1]!.replace(',', '.')), u: (m[2] ?? '').toLowerCase() })); return l.some((x) => (x.u.startsWith('c') ? Math.abs(x.n * 10 - mm) < 1e-6 : x.u === 'm' ? false : Math.abs(x.n - mm) < 1e-6)); };
export interface Rendered { op: Operation; /** The sentence that carries it out, or null for a question that is read in the owner's words and for what is not supported. */ sentence: string | null; label: string }
export interface Refused { label: string; why: string }
/** Turns each operation into the sentence that the fixed readers know, or says why it is left out. Nothing here is carried out. */
export function render(r: Request, message: string, doc: ProjectDoc): { ok: Rendered[]; refused: Refused[]; constraints: string[]; dropped: string[] } {
  const ok: Rendered[] = []; const refused: Refused[] = []; const parts = doc.parts.filter((p) => p.status !== 'rejected'); const part = (x: string | undefined) => parts.find((p) => p.ref.toLowerCase() === (x ?? '').toLowerCase())?.ref; const rail = (x: string | undefined) => doc.rails.find((q) => q.id.toLowerCase() === (x ?? '').toLowerCase() || q.name.toLowerCase() === (x ?? '').toLowerCase());
  for (const given of r.operations.slice(0, 6)) {
    /* A field that the operation has no use for is not read at all, whatever stands in it. */ const use: readonly string[] = [...OPS[given.op].needs, ...(given.op === 'wire.move' ? ['pin'] : given.op === 'vents' ? ['side'] : [])]; const o = Object.fromEntries(Object.entries(given).filter(([k]) => k === 'op' || use.includes(k))) as Operation;
    const spec = OPS[o.op]; const label = spec.says; const no = (why: string) => { refused.push({ label, why }); };
    const lacks = spec.needs.find((k) => o[k] === undefined); if (lacks) { no(`It did not say ${lacks === 'mm' ? 'by how much' : lacks === 'direction' ? 'in which direction' : lacks.startsWith('pin') ? 'which pin' : lacks === 'what' ? 'what' : 'which part'}.`); continue; }
    /* A part has to be in this design, and a supply for a test plan as well. */ const a = o.op === 'bench.plan' ? rail(o.ref)?.id : o.ref === undefined ? undefined : part(o.ref); const b = o.ref2 === undefined ? undefined : part(o.ref2); if ((o.ref !== undefined && !a) || (o.ref2 !== undefined && !b)) { no(`"${o.ref !== undefined && !a ? o.ref : o.ref2}" is ${o.op === 'bench.plan' ? 'no supply' : 'no part'} of this design.`); continue; }
    /* Numbers, pins and names of new parts have to stand in the message. */ if (o.mm !== undefined && !numberIn(message, o.mm)) { no(`The message does not say ${o.mm} mm.`); continue; } const pinBad = [o.pin, o.pin2].find((x) => x !== undefined && !saidIn(message, x)); if (pinBad) { no(`The message does not name the pin ${pinBad}.`); continue; } if (o.what !== undefined && !saidIn(message, o.what)) { no(`"${o.what}" does not stand in the message.`); continue; }
    const d = o.direction; const size = d && ['wider', 'narrower', 'longer', 'shorter', 'taller', 'lower'].includes(d); const dim = d && ['wide', 'long', 'high'].includes(d);
    let s: string | null;
    switch (o.op) {
      case 'part.remove': s = `Remove ${a}`; break; case 'part.add': s = `Add ${/^(?:a|an|the|another|one|two|three|\d)\b/i.test(o.what!) ? '' : /^[aeiou]/i.test(o.what!) ? 'an ' : 'a '}${o.what}`; break; case 'part.replace': s = `Replace ${a} with ${o.what}`; break;
      case 'wire.move': s = `Move ${a}${o.pin ? ` from ${o.pin}` : ''} to ${o.pin2}`; break; case 'wire.disconnect': s = `Disconnect ${a}`; break; case 'wire.connect': s = `Connect ${o.pin} of ${a} to ${o.pin2} of ${b}`; break;
      case 'enclosure.shrink': s = 'Make the enclosure smaller'; break; case 'enclosure.make': s = doc.enclosure ? null : 'Generate a 3D-printable enclosure'; if (!s) { no('This design has an enclosure already.'); continue; } break;
      case 'enclosure.resize': if (!size) { no('It did not say in which direction.'); continue; } s = `Make the enclosure ${o.mm} mm ${d}`; break; case 'lid.removable': s = doc.enclosure ? 'Make the lid removable' : 'Create an enclosure with a removable lid'; break;
      case 'vents': s = `Create ventilation openings on ${!o.side || o.side === 'both' ? 'both sides' : `the ${o.side} side`}`; break; case 'limit': if (!dim) { no('It did not say which size is limited.'); continue; } s = `Keep the enclosure below ${o.mm} millimetres ${d}`; break;
      case 'firmware.generate': s = 'Generate firmware for the design'; break; case 'bom': s = 'Prepare a bill of materials and assembly guide'; break; case 'bench.plan': s = `Plan a test of the ${rail(o.ref)!.volts} V rail`; break; case 'plan.complete': s = 'Complete the plan'; break; case 'print': s = `Print the enclosure in ${o.what!.replace(/^(?:in|from|with) /i, '')}`; break;
      case 'buy': s = 'What do I still need to buy?'; break; case 'measure.first': s = 'What should I measure first?'; break; case 'export': s = 'Export the complete invention'; break; case 'readiness': s = 'How ready is this invention?'; break; case 'unverified': s = 'Tell me which parts of this invention are not yet verified'; break;
      case 'impact': s = `What does replacing ${a} affect?`; break; case 'where': s = `Where is ${a} used?`; break; case 'show.wiring': s = 'Show the wiring'; break; case 'show.power': s = 'Explain the power budget'; break; case 'show.pins': s = 'Which pins are still unused?'; break; case 'check': s = 'Check the design'; break; case 'next': s = 'What should I do next?'; break;
      case 'answer': case 'unsupported': s = null; break;
    }
    ok.push({ op: o, sentence: s, label: o.op === 'unsupported' ? `${label}: ${o.what}` : label });
  }
  /* A condition is the owner's own words, or it is not one. */ const constraints = r.constraints.filter((c) => saidIn(message, c)); return { ok, refused, constraints, dropped: r.constraints.filter((c) => !constraints.includes(c)) };
}
/** Words that make a message something else than an order: it thinks aloud, or it asks. */
export const HEDGE = /\b(?:maybe|perhaps|possibly|probably|i wonder|wondering|not sure|unsure|thinking (?:about|of)|what if|should i|shall i|might|would it|is it (?:ok|okay|fine|safe|wise)|could i|can i|do i|kidding|forget it|never ?mind|cancel that)\b/i;
