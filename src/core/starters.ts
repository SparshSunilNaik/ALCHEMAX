// Sentences to begin with, made from the open project. Every one of them is about something that is really in it, and all of them are ordinary requests.
import type { ProjectDoc } from './project.ts';

/** Everyday words for parts. A word is used only when it means exactly one part of the design. */
const WORDS: [string, RegExp][] = [['fan', /\bfan\b|\bcooler\b/i], ['encoder', /\bencoder\b/i], ['screen', /\bdisplay\b|\boled\b|\btft\b|\bscreen\b/i], ['keyboard', /\bkeyboard\b/i], ['sensor', /\bsensor\b|\bbme\d|\bsht\d|\bds18b20/i], ['storage', /\bnvme\b|\bssd\b/i], ['motor', /\bmotor\b|\bservo\b/i], ['camera', /\bcamera\b/i], ['regulator', /\bregulator\b/i], ['ESP32', /\besp32\b/i], ['Raspberry Pi', /^raspberry pi (?:\d|zero)/i], ['Pico', /\bpico\b/i], ['Arduino', /\barduino\b/i], ['wall supply', /\bpower supply\b/i]];
const HEARTS = new Set(['ESP32', 'Raspberry Pi', 'Pico', 'Arduino']);
export interface Starter { title: string; items: string[] }
export function starters(doc: ProjectDoc, waiting: string | null): Starter[] {
  const parts = doc.parts.filter((p) => p.status !== 'rejected'); const known = WORDS.flatMap(([w, re]) => { const l = parts.filter((p) => re.test(p.name)); return l.length === 1 ? [{ w, ref: l[0]!.ref }] : []; }).filter((x, i, l) => l.findIndex((y) => y.ref === x.ref) === i);
  const heart = known.find((x) => HEARTS.has(x.w)); const extra = known.filter((x) => !HEARTS.has(x.w) && x.w !== 'wall supply'); const [a, b] = extra; const drop = extra.find((x) => ['fan', 'encoder', 'storage', 'keyboard', 'camera'].includes(x.w)) ?? a; const small = extra.find((x) => ['screen', 'keyboard', 'motor'].includes(x.w));
  if (!parts.length) return [{ title: 'Begin', items: ['I need something that shows the temperature of the room', 'What could I build that I would use every day?', 'I have an ESP32 and a small display, what now?'] }];
  return [
    ...(waiting ? [{ title: 'Waiting for you', items: ['Why did you suggest that?', 'What would that change?'] }] : []),
    { title: 'Understand it', items: [heart ? `What is the ${heart.w} doing in here?` : 'Tell me about this project', ...(doc.rails.length ? ['Is there enough power for everything?'] : []), 'Which numbers are guesses?', 'What should I do next?'] },
    { title: 'Change it', items: [...(small ? [`The ${small.w} is too big, is there something smaller?`] : []), ...(drop ? [`Could I do without the ${drop.w}?`] : []), ...(b && b !== drop && b !== small ? [`I don't like the ${b.w}, what else is there?`] : []), ...(small && drop && small !== drop ? [`Get rid of the ${drop.w} and tell me what that does to the power`] : []), 'It should be easy to repair'].slice(0, 4) },
    ...(doc.connections.length ? [{ title: 'Look into the circuit', items: ['Explain this circuit like I am a beginner', 'Which pins are still unused?', parts.some((p) => /\bresist|\bcapacit|\bled\b/i.test(p.name)) ? 'Simulate this circuit' : 'Show me the power rails'] }] : []),
    { title: 'Before you build', items: ['Is anything dangerous in here?', 'What do I still have to buy?', 'Will I have to solder anything?'] },
  ];
}
