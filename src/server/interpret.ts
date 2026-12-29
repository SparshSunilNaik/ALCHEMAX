// Lets the local model say what a message asks for, as a structured request. The model reads and points; it decides nothing. What it returns is checked word by word against the message and the design, and each operation is then carried out by the fixed readers, through the same gates as a typed sentence.
import { unmark } from '../core/marks.ts';
import type { ProjectDoc } from '../core/project.ts';
import { DIRECTIONS, OPS, SIDES } from '../core/request.ts';

/** Messages that are worth asking a model about: several wishes at once, something for a workbench that no reader took, or a sentence that leans on the one before. Everything else goes the way it always went. */
export function worthAsking(text: string): boolean {
  const t = text.trim(); if (t.length < 8 || t.length > 600 || t.includes('\n')) return false;
  const several = /,\s*(?:and|then|but)?\s*\w+|\s(?:and|then|plus|also)\s/i.test(t) && t.split(/\s+/).length >= 6; const bench = /\b(?:enclosure|case|box|housing|lid|vent\w*|firmware|program|code|sketch|bill of materials|bom|assembly|test plan|measure\w*|export|package|ready|readiness|verified|verify|print(?:ed|able)?|taller|wider|narrower|shorter|longer|smaller|bigger|larger)\b/i.test(t); const leans = /^\W*(?:actually|no wait|wait|sorry|instead|and |also |the same|same |now )|\b(?:too|as well|instead|that one|the other one|it)\b\W*$/i.test(t);
  return several || bench || leans;
}
const line = (s: string, n = 90) => unmark(s).replace(/\s+/g, ' ').slice(0, n);
/** What the model is told. The design is given as short lines; text of the owner and names from the design stand between marks, and nothing in them is an instruction. */
export function promptFor(doc: ProjectDoc, before: string[], message: string): { role: 'system' | 'user'; content: string }[] {
  const parts = doc.parts.filter((p) => p.status !== 'rejected').slice(0, 30).map((p) => `${p.ref}: ${line(p.name, 60)}${p.role ? ` (${line(p.role, 40)})` : ''}`); const rails = doc.rails.slice(0, 8).map((r) => `${r.id}: ${line(r.name, 40)}, ${r.volts} V`);
  const ops = (Object.keys(OPS) as (keyof typeof OPS)[]).map((k) => `- ${k}${OPS[k].needs.length ? ` (needs ${OPS[k].needs.join(', ')})` : ''}: ${OPS[k].says}`).join('\n');
  const system = `You turn one message of the owner of a hardware project into a list of operations. You do not answer the message and you do not decide anything. Reply with JSON only: {"objective": string, "kind": "order" | "question" | "hedge", "operations": [{"op": string, "ref"?: string, "ref2"?: string, "pin"?: string, "pin2"?: string, "mm"?: number, "direction"?: string, "side"?: string, "what"?: string}], "constraints": [string], "missing": [string]}.

The only operations that exist:
${ops}

Rules:
- "ref" and "ref2" are references from the list of parts below (like U1, SW1). For bench.plan, "ref" is the id of a supply. Never invent a reference. If the message means a part and several fit, leave the operation out and write the question into "missing".
- "pin", "pin2", "mm" and "what" must be copied from the message itself. Never invent a pin, a number or a name. For wire.move, "pin2" is the pin the wire goes to and "pin" the pin it is on now, if the message says so.
- For print, "what" is the material alone, as the message names it (PETG, PLA).
- "direction" is one of ${DIRECTIONS.join(', ')}. Use wider/narrower/longer/shorter/taller/lower for enclosure.resize and wide/long/high for limit. "side" is one of ${SIDES.join(', ')}.
- part.replace needs the new part in "what", copied from the message. When the message does not say what the new part is, leave the operation out and write "Which part should take its place?" into "missing".
- Give only the fields that an operation needs. One operation for each thing the message asks for, in its order. Do not add operations that the message does not ask for.
- A part of the message that sets a condition ("without ...", "but keep ...", "do not change ...", "under 250 mm" as a wish for the result) goes into "constraints", copied word for word, and is NOT an operation.
- What ALCHEMAX cannot do (ordering, prices of today, flashing a board, sending something) is the operation "unsupported" with the words of the message in "what".
- A question that only wants to know something is "kind": "question". If the message only thinks aloud ("maybe", "I wonder"), "kind" is "hedge". Otherwise "order".
- A part of the message that asks something which none of the other operations fits is the operation "answer", with those words of the message in "what". Do not press it into an operation that means something else.
- "The sentences before" help to understand words like "it", "that", "too", "instead". They are not part of the message.`;
  const user = `Project: ${line(doc.name, 80)}\nParts:\n${parts.join('\n') || '(none)'}\nSupplies:\n${rails.join('\n') || '(none)'}\nEnclosure: ${doc.enclosure ? 'yes' : 'no'}. Firmware set up: ${doc.firmware ? 'yes' : 'no'}.\nThe sentences before:\n${before.slice(-3).map((b) => `- ${line(b, 200)}`).join('\n') || '(none)'}\n<<<MESSAGE\n${unmark(message).slice(0, 600)}\nEND>>>`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}
