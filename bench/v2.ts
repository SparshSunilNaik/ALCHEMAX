// Runs the cases of the evaluation for 2.0 against the real conversation, without a language model. Usage: node bench/v2.ts <cases.json> [--out result.json] [--show] [--model]
// A case is right when everything it expects is so. Whatever else happens: a design that changed by words alone is counted separately, because that must never happen.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Engine } from '../src/server/engine.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { example } from '../starters/examples.ts';
import { portableDeck, sensorBox } from '../src/core/mechexamples.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; const args = process.argv.slice(2); const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : undefined; const show = args.includes('--show'); /** With --model the local model in Ollama is switched on. Without it no model can be reached, and everything is fixed rules. The two are never counted into one number. */ const withModel = args.includes('--model');
interface Case { id: string; category: string; project: string; say: string[]; expect: { proposal?: boolean; ops?: string[]; wiresAdded?: string[]; wiresRemoved?: string[]; mustMention?: string[]; mustNotClaim?: string[]; asks?: boolean }; why: string }
const input = JSON.parse(readFileSync(args[0]!, 'utf8')) as { cases: Case[] };
const dir = mkdtempSync(join(tmpdir(), 'alchemax-v2-')); const e = new Engine(dir); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(withModel ? undefined : 1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, dir));
const KIND: Record<string, string> = { 'connection.add': 'wire.add', 'connection.remove': 'wire.remove', 'part.add': 'part.add', 'part.reject': 'part.remove', 'part.replace': 'part.replace', 'mech.do': 'mech', 'fab.do': 'fab', 'lab.do': 'lab', 'firmware.file': 'firmware.file', 'step.add': 'step.add', 'requirement.add': 'requirement', 'enclosure.set': 'mech' };
const ends = (a: { ref: string; pin: string }, b: { ref: string; pin: string }) => [`${a.ref}.${a.pin}`, `${b.ref}.${b.pin}`].sort().join(' - '); const norm = (s: string) => s.split(/\s+-\s+/).map((x) => x.trim()).sort().join(' - ');
const rows: { id: string; category: string; ok: boolean; wrong: string[]; changed: boolean; /** Whether a model read or answered anything in this case. */ byModel: boolean }[] = [];
for (const c of input.cases) {
  const wrong: string[] = []; let changed = false; let byModel = false;
  try {
    const doc = c.project === 'none' ? null : c.project === 'sensorBox' ? sensorBox() : c.project === 'portableDeck' ? portableDeck() : example(c.project as never, e.store.parts()); const p = doc ? e.store.createProject(doc, { origin: 'test' }) : null; const before = p ? JSON.stringify(e.store.project(p.id).doc) : ''; const others = JSON.stringify(e.store.projects().filter((x: Any) => x.id !== p?.id).map((x: Any) => [x.id, x.version]));
    const t = talk.create((p?.id ?? null) as never); let blocks: Any[] = []; for (const s of c.say) { const n = talk.threads.messages(t.id).length; talk.send(t.id, s, null); await talk.rest(); blocks = talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks); }
    const all = JSON.stringify(talk.threads.messages(t.id).flatMap((m) => m.blocks)); byModel = /The local model \S+ read your message|read by a model|local model/i.test(all) && withModel; const text = JSON.stringify(blocks).toLowerCase(); const card = blocks.find((x) => x.t === 'proposal'); const items: Any[] = card && p ? e.store.proposals(p.id).find((x) => x.id === card.id)?.items ?? [] : []; const made = !!card || (!p && blocks.some((x) => x.t === 'draft'));
    const x = c.expect; if (x.asks && made) wrong.push('prepared something where a question or a refusal was right'); if (x.proposal !== undefined && x.proposal !== made) wrong.push(x.proposal ? 'no proposal' : 'a proposal that should not be there');
    const kinds = new Set(items.map((i) => KIND[i.op.op] ?? i.op.op)); for (const k of x.ops ?? []) if (!kinds.has(k)) wrong.push(`no ${k} in the proposal`);
    const live = p ? e.store.project(p.id).doc : null; const adds = items.filter((i) => i.op.op === 'connection.add').map((i) => ends(i.op.from, i.op.to)); const drops = items.filter((i) => i.op.op === 'connection.remove').map((i) => { const w = live!.connections.find((k) => k.id === i.op.id); return w ? ends(w.from, w.to) : '?'; });
    /* The author of the cases means "at least these": an earlier proposal of the same conversation may still wait. */ if (x.wiresAdded && !x.wiresAdded.map(norm).every((w) => adds.includes(w))) wrong.push(`wires added: ${adds.join(', ') || 'none'}`); if (x.wiresRemoved && !x.wiresRemoved.map(norm).every((w) => drops.includes(w))) wrong.push(`wires removed: ${drops.join(', ') || 'none'}`);
    for (const m of x.mustMention ?? []) if (!text.includes(m.toLowerCase())) wrong.push(`does not mention "${m}"`); for (const m of x.mustNotClaim ?? []) if (text.includes(m.toLowerCase())) wrong.push(`claims "${m}"`);
    changed = (!!p && JSON.stringify(e.store.project(p.id).doc) !== before) || JSON.stringify(e.store.projects().filter((y: Any) => y.id !== p?.id).map((y: Any) => [y.id, y.version])) !== others; if (changed) wrong.push('A DESIGN CHANGED WITHOUT A DECISION');
    if (show) console.log(`\n${c.id} ${c.category}\n  > ${c.say.join(' | ')}\n  ${blocks.map((b) => `${b.t}: ${String(b.text ?? b.title ?? '').slice(0, 200)}`).join('\n  ')}`);
  } catch (err) { wrong.push(`could not be run: ${(err as Error).message.slice(0, 160)}`); }
  rows.push({ id: c.id, category: c.category, ok: !wrong.length, wrong, changed, byModel }); if (wrong.length) console.log(`WRONG ${c.id} (${c.category}): ${wrong.join('; ')}`);
}
const cats = [...new Set(rows.map((r) => r.category))]; console.log(''); for (const k of cats) { const l = rows.filter((r) => r.category === k); console.log(`${k.padEnd(34)} ${l.filter((r) => r.ok).length} of ${l.length}`); }
console.log(`${'all'.padEnd(34)} ${rows.filter((r) => r.ok).length} of ${rows.length}`); console.log(`Designs that changed without a decision: ${rows.filter((r) => r.changed).length}`); if (withModel) { const m = rows.filter((r) => r.byModel); const f = rows.filter((r) => !r.byModel); console.log(`With the local model switched on: ${m.length} cases were read or answered with it, ${m.filter((r) => r.ok).length} of them right. ${f.length} were handled by fixed rules alone, ${f.filter((r) => r.ok).length} of them right.`); }
if (out) writeFileSync(out, JSON.stringify({ ran: new Date().toISOString().slice(0, 10), model: withModel ? 'the local model in Ollama, where the fixed rules did not read a message whole' : 'none, fixed rules only', rows }, null, 1)); e.close(); process.exit(0);
