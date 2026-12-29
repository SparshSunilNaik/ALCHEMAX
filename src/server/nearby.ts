// "Did you mean …?" for a sentence that no reader understood. A small embedding model on this computer finds which of the known sentences is nearest. It only offers them as buttons: nothing is read into the message, nothing is prepared, and a pressed button is read like any typed sentence.
import { z } from 'zod';
import { EXAMPLES } from '../core/planner.ts';
import type { Ollama } from './ollama.ts';

/** The sentences that can be offered. A closed list: what is not on it is never suggested. */
export const KNOWN: string[] = [...new Set([
  ...EXAMPLES.flatMap((x) => x.items),
  'What should I do next?', 'What is still unknown?', 'Check the design', 'Explain the power budget', 'Show the wiring', 'Which pins are still unused?',
  'Move the button from IO19 to IO18', 'Disconnect the display but keep the power connection', 'Connect GP4 of U1 to SDA of S1',
  'Create an enclosure with a removable lid', 'Make the enclosure 10 mm wider', 'Make the lid removable', 'Keep the enclosure below 250 millimetres wide', 'Create ventilation openings on both sides',
  'Generate firmware for the design', 'Which pins does the firmware use?',
  'Prepare a bill of materials and assembly guide', 'What do I still need to buy?', 'Print the enclosure in PETG',
  'Plan a test of the 3.3 V rail', 'What should I measure first?',
  'Tell me which parts of this invention are not yet verified', 'How ready is this invention?', 'Export the complete invention', 'Complete the plan',
])];
const MODEL = 'nomic-embed-text'; const Vec = z.array(z.number().finite()).min(8).max(4096); const Answer = z.object({ embeddings: z.array(Vec).max(200) });
const cos = (a: number[], b: number[]) => { let s = 0; let x = 0; let y = 0; for (let i = 0; i < a.length && i < b.length; i++) { s += a[i]! * b[i]!; x += a[i]! * a[i]!; y += b[i]! * b[i]!; } return x && y ? s / Math.sqrt(x * y) : 0; };
export class Nearby {
  private o: Ollama; private known: number[][] | null = null; private off = 0; /** The exact name that Ollama listed, and when. Only that one is asked. */ private model: { name: string; at: number } | null = null;
  constructor(o: Ollama) { this.o = o; }
  private async embed(texts: string[]): Promise<number[][]> { const r = Answer.parse(await this.o.embed(this.model!.name, texts)); if (r.embeddings.length !== texts.length) throw new Error('count'); return r.embeddings; }
  /** At most three known sentences that are near to this one, best first. Empty when the model is not there, slow or answers nonsense: then nothing is suggested, and that is all. */
  async suggest(text: string, most = 3): Promise<string[]> {
    const t = text.trim().slice(0, 400); if (t.length < 4 || Date.now() < this.off) return [];
    try { /* Only a model that runs on this computer is asked. */ if (!this.model || Date.now() - this.model.at > 300_000) { const l = (await this.o.models()).models.filter((x) => (x.name === MODEL || x.name.startsWith(`${MODEL}:`)) && !x.remote); const m = l.find((x) => x.name === `${MODEL}:latest`) ?? l[0]; if (!m) { this.model = null; this.off = Date.now() + 60_000; return []; } if (m.name !== this.model?.name) this.known = null; this.model = { name: m.name, at: Date.now() }; } this.known ??= await this.embed(KNOWN.map((x) => `search_document: ${x}`)); const [q] = await this.embed([`search_query: ${t}`]); return KNOWN.map((s, i) => ({ s, v: cos(q!, this.known![i]!) })).filter((x) => x.v >= 0.62 && x.s.toLowerCase() !== t.toLowerCase()).sort((a, b) => b.v - a.v).slice(0, most).map((x) => x.s); }
    catch { /* Not asked again for a while, so that a missing model does not slow every answer. */ this.off = Date.now() + 60_000; return []; }
  }
}
