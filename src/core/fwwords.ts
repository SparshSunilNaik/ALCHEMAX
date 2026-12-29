// Sentences about firmware. They become a request for the generator or an answer from the wiring, and never a file.
import { FW_EXAMPLES, FW_ROLES, fwBoard, fwGenerate, fwItems, fwUses, GENERATED, type FwExample } from './fwplan.ts';
import type { ProjectDoc } from './project.ts';
import type { ProposalItem } from './proposal.ts';
import type { Lookup } from './wiring.ts';

export type FwWords = { /** Files to propose. The server fills in the checksum of what each one replaces. */ items: ProposalItem[]; /** The examples that were asked for. Empty means everything that is wired. */ want: FwExample[]; says: string[] } | { ask: string } | null;
/** Closed lists: a sentence that fits none of them is not about firmware, and null is the answer. */
const WANT: [RegExp, FwExample][] = [[/\b(?:blink\w*|flash(?:es|ing)? the (?:led|light)|led (?:on and off|control))\b/i, 'led'], [/\b(?:read|check|poll|watch)\w* the (?:\w+ )?buttons?\b|\bbutton (?:input|press\w*)\b/i, 'button'], [/\b(?:pwm|fade|dim|brightness)\b/i, 'pwm'], [/\b(?:i2c|read\w* the (?:\w+ )?sensor|sensor read\w*)\b/i, 'i2c'], [/\bspi\b/i, 'spi'], [/\b(?:uart|serial|telemetry|print (?:it|them|the \w+))\b/i, 'uart'], [/\b(?:log\w*|every (?:second|minute)|record the)\b/i, 'log'], [/\b(?:display|screen|oled|show\w* (?:it|text|the \w+) on)\b/i, 'display']];
const MAKE = /\b(?:generate|write|create|make|prepare|build me|give me)\b.{0,40}\b(?:firmware|code|program|sketch)\b|\b(?:firmware|code|program|sketch)\b.{0,30}\bfor (?:the|this|my) (?:design|project|circuit|board|invention)\b/i;
const PINS = /\bwhich pins?\b.{0,40}\b(?:firmware|code|program)\b|\b(?:firmware|code|program)\b.{0,30}\bpins?\b.{0,20}\buse|\bwhat (?:is|are) (?:the )?pins? .{0,30}(?:firmware|code)/i;
const FLASH = /\b(?:flash|upload|burn|deploy|put)\b.{0,40}\b(?:board|pico|esp32|arduino|device|chip)\b/i;
export function fwWords(text: string, doc: ProjectDoc, lookup: Lookup): FwWords {
  const t = text.trim(); if (!t || t.length > 600) return null;
  if (PINS.test(t)) { const b = fwBoard(doc, lookup); if (!b) return { items: [], want: [], says: ['This design has no controller with documented pins, so there are no pins for a program yet.'] }; const u = fwUses(doc, lookup); return { items: [], want: [], says: u.length ? [`On ${b.spec.name} the wiring uses ${u.length} signal pin${u.length === 1 ? '' : 's'}:`, ...u.map((x) => `${x.pin} (${x.name}): ${FW_ROLES[x.role]}${x.device ? `, ${x.device}` : ''}${x.can === false ? '. The pin cannot do this according to its documented functions' : x.can === null ? '. Whether the pin can do this is not documented' : ''}.`)] : [`Nothing is wired to a signal pin of ${b.spec.name} yet.`] }; }
  const want = [...new Set(WANT.filter(([re]) => re.test(t)).map(([, k]) => k))]; const verb = /\b(?:make|let|have|generate|write|create|add|read|print|send|show|blink|fade|log)\b/i.test(t);
  if (FLASH.test(t) && !MAKE.test(t)) return { items: [], want: [], says: ['ALCHEMAX never puts a program on a board. It builds the image and gives you its name and checksum, and you copy it to the board by hand.'] };
  if (!MAKE.test(t) && !(want.length && verb)) return null;
  if (!fwBoard(doc, lookup)) return { ask: 'Which board should the program run on? Add the exact board to the design first.' };
  if (!doc.firmware) return { ask: 'The firmware is not set up yet. Choose on the Firmware page how to write it, for example the Pico SDK or Arduino, and ask again.' };
  if (!GENERATED.includes(doc.firmware.framework)) return { items: [], want, says: [`This project uses ${doc.firmware.framework}, and no program is written for that. Programs are written for the Pico SDK, Arduino and MicroPython.`] };
  const g = fwGenerate(doc, lookup, doc.firmware.framework, want); if ('no' in g) return { items: [], want, says: [g.no] };
  return { items: fwItems(g), want, says: [`A program for ${g.made.map((m) => FW_EXAMPLES[m].toLowerCase()).join(', ') || 'a sign of life'}, in ${Object.keys(g.files).join(' and ')}. It is a proposal: nothing is written until you accept it, and nothing has run on a board.`, ...g.says] };
}
