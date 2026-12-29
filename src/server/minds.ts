// Who can understand and answer: fixed rules, models on this computer, and AI clients that use ALCHEMAX from outside.
// Those are three different things. Only the first two can be called from here, and nothing here ever calls a paid service.
import { Request } from '../core/request.ts';
import { Nearby } from './nearby.ts';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { MODEL_CALLS } from '../core/plan.ts';
import { z } from 'zod';
import { INTENTS, readRules, type IntentKind, type Reading } from '../core/intent.ts';
import { form, fromSorted, prompt, wrap } from '../core/sort.ts';
import { doubtful, readPlain, type PlainReading } from '../core/plain.ts';
import type { ProjectDoc } from '../core/project.ts';
import { nothingSaid, type Said } from '../core/refer.ts';
import type { World } from '../core/wish.ts';
import { ROOT, type Engine } from './engine.ts';
import { UserError } from './files.ts';
import { opened } from './sound.ts';
import { Gateway } from './gateway.ts';
import { fromPlain, plainForm, rewrite } from '../core/rewrite.ts';
import { ANSWER_RULES, Answer, projectBrief, type Ollama } from './ollama.ts';
import { AGENT, agentOf, LOCAL_ID } from '../core/providers.ts';

export type MindState = 'ready' | 'untested' | 'failed' | 'configured' | 'seen' | 'absent' | 'off';
export interface MindInfo { id: string; name: string; /** "built-in" and "callable" work for ALCHEMAX. A "client" works with it. */ kind: 'built-in' | 'callable' | 'client'; state: MindState; says: string; can: string[]; cannot: string[]; tested?: Tested }
export interface Tested { model: string; at: string; right: number; of: number; ms: number; problem?: string }
/** Sentences with a known meaning. A model has to sort most of them before it is called ready. */
const PROBES: [string, string][] = [['Would all of that sit on my kitchen scales, or is it wider than that?', 'dimensions'], ['A long weekend and nothing on the bench, any thoughts?', 'ideas'], ['Is there enough juice for all of it?', 'power'], ['I am at the shop right now, what do I still have to bring home?', 'missing']];
const Test = z.record(z.string(), z.object({ model: z.string(), at: z.string(), right: z.number(), of: z.number(), ms: z.number(), problem: z.string().optional() }));
const CLIENTS = [{ id: 'claude-code', name: 'Claude Code', match: /claude/i, file: '.mcp.json' }, { id: 'codex', name: 'Codex', match: /codex/i, file: '.codex/config.toml' }, { id: 'opencode', name: 'OpenCode', match: /opencode/i, file: 'opencode.json' }];

export class Minds {
  private e: Engine; private o: Ollama; readonly gateway: Gateway; private seen: { at: number; names: string[]; running: boolean } | null = null;
  constructor(e: Engine, o: Ollama | Gateway) { this.e = e; this.gateway = o instanceof Gateway ? o : new Gateway(e, o); this.o = this.gateway.ollama; }
  /** What the owner chose: "auto", "off" or the name of a model. */
  get choice() { return this.e.store.setting('talk.model', 'auto'); }
  /** What reads a message here, for a choice of the owner. A program from outside is never asked from here, so the next setting counts, and "auto" at the end. */
  local(own: string | null = null): string { return [own, this.choice].find((c) => c && !c.startsWith(AGENT)) ?? 'auto'; }
  /** Refuses a choice that means nothing, before it is stored. */
  async check(choice: string) { if (choice === 'auto' || choice === 'off' || agentOf(choice)) return; if (choice.startsWith(AGENT)) throw new UserError('No program with that name can take over a task.'); if (!(await this.o.models()).models.some((x) => x.name === choice && x.chat && !x.remote)) throw new UserError('That model is not on this computer, or it cannot answer in text.'); }
  /** The model that would be used now, or null. Asked at most every fifteen seconds. */
  private nearby: Nearby | null = null;
  /** Known sentences near to one that nobody understood. Nothing is asked when the owner has switched local models off. */
  async near(text: string, own: string | null = null): Promise<string[]> { if (this.local(own) === 'off') return []; this.nearby ??= new Nearby(this.o); return this.nearby.suggest(text); }
  /** Lets the local model fill in a structured request. Null when no model is there, when it is slow, or when what it says does not fit the form: then nothing of it is used. */
  async request(messages: { role: 'system' | 'user'; content: string }[], signal: AbortSignal, own: string | null = null): Promise<{ request: Request; model: string } | null> { const model = await this.model(own); if (!model) return null; /* One attempt only. A model that answers beside the form here is asked again by the older readers anyway, and a message must not cost more calls than it did. */ /* Twenty-five seconds at most. After that the message is answered as if there were no model. */ try { const v = await this.gateway.direct.chat(model, messages, Request, AbortSignal.any([signal, AbortSignal.timeout(25_000)]), { purpose: 'sort', temperature: 0, room: 600, ms: 25_000 }); return { request: v.value, model }; } catch { return null; } }
  async model(own: string | null = null): Promise<string | null> {
    const want = this.local(own); if (want === 'off') return null; if (!this.seen || Date.now() - this.seen.at > 15_000) { const m = await this.o.models(); this.seen = { at: Date.now(), running: m.running, names: m.models.filter((x) => x.chat).map((x) => x.name) }; }
    /* A model that was tried and got it wrong is not chosen by itself. The owner can still name it. */ const t = this.tests(); return want === 'auto' ? this.seen.names.find((n) => !t[n] || t[n].right * 2 > t[n].of) ?? null : this.seen.names.includes(want) ? want : null;
  }
  tests(): Record<string, Tested> { try { return Test.parse(JSON.parse(this.e.store.setting('talk.tested', '{}'))) as Record<string, Tested>; } catch { return {}; } }

  /** Rules first. A model is asked only when the rules are not sure, and it can only sort the sentence. */
  async read(text: string, signal: AbortSignal, at?: { w: World; said: Said; known: Set<string>; /** What was said and shown just before, in words. */ before?: string[] }, /** What the owner chose for this conversation. */ own: string | null = null): Promise<Reading & Partial<PlainReading> & { note?: string; ask?: string[]; /** How a model said it again. */ as?: string[] }> {
    const r = at ? readPlain(text, at.w, at.said, at.known) : readRules(text); if (r.sure && !(at && doubtful(r as PlainReading, at.w, at.said))) return r; const model = await this.model(own); /* A model that was chosen by name is not replaced in silence. */ if (!model) { const want = this.local(own); return want === 'auto' || want === 'off' ? r : { ...r, note: `${want} is not there right now.` }; }
    let again: ReturnType<typeof fromPlain> = null; let got: Reading & { maybe?: string[] } | null = null; const t = await this.e.task('model.propose', { title: `Let ${model} sort a request`, actor: 'model' }, async (ctx) => { const stop = AbortSignal.any([ctx.signal, signal]); got = await this.sort(model, text, stop, at); /* Sorting is better at clear wishes. Where it finds no wish, saying it again in plain words finds more. Measured on the development sets, see LANGUAGE_BENCHMARK.md. */ if (at && (!got || got.intents.some((i) => i.kind === 'question') && !got.maybe?.length)) { again = await this.again(model, text, stop, at); if (again) return { ok: true, summary: 'Said again in plain words. Rules read those.' }; } return { ok: !!got, summary: got ? 'Sorted. The rest is worked out by rules.' : 'The answer of the model did not fit the request, so it was not used.' }; });
    const plain = again as ReturnType<typeof fromPlain>; if (plain) return { ...plain, slips: (r as PlainReading).slips };
    // Between an open question and something the rules did find, the rules are kept.
    const g = got as (Reading & { maybe?: string[] }) | null; if (g && !(r.sure && g.intents.every((i) => i.kind === 'question'))) return { intents: g.intents, by: g.by, sure: g.sure, ask: g.maybe ?? [], ...(at ? { slips: (r as PlainReading).slips } : {}) }; if (r.sure) return r; return { ...r, note: `The local model was asked and did not help. ${t.status === 'cancelled' ? 'Cancelled.' : t.summary ?? ''}` };
  }
  /** One message may ask the model only so many times, whatever happens on the way. */
  capped<T>(work: () => Promise<T>): Promise<T> { return this.gateway.capped(MODEL_CALLS, work); }
  /** Lets the model say a message again in plain sentences, which rules then read. Null when rules cannot use it. */
  private async again(model: string, text: string, signal: AbortSignal, at: { w: World; said: Said; known: Set<string>; before?: string[] }) {
    const before = at.before ?? []; const v = await this.gateway.ask(LOCAL_ID, model, { purpose: 'rewrite', messages: rewrite(at.w, before, text), schema: plainForm, temperature: 0 }, signal); return fromPlain(v.value.sentences, text, before, at.w, at.said, at.known);
  }
  private async sort(model: string, text: string, signal: AbortSignal, at?: { w: World; said: Said }): Promise<Reading & { maybe?: string[] } | null> {
    const w = at?.w ?? { doc: null, parts: [] }; const said = at?.said ?? nothingSaid(); const refs = (w.doc?.parts ?? []).filter((p) => p.status !== 'rejected').map((p) => p.ref); const last = said.last?.at(-1); const near = said.spoken.filter((r) => refs.includes(r)).slice(0, 3);
    const before = [last ? `${INTENTS[last.kind as IntentKind].name}${last.about.length ? ` (${last.about.join(', ')})` : ''}` : '', near.length ? `"it" would be ${near[0]}` : '', said.options.length ? `shown to choose from: ${said.options.slice(0, 5).map((o, k) => `${k + 1}. ${o.name}`).join(', ')}` : ''].filter(Boolean).join('. ');
    const v = await this.gateway.ask(LOCAL_ID, model, { purpose: 'sort', messages: [{ role: 'system', content: prompt(w, { before, waiting: said.proposal }) }, { role: 'user', content: wrap(text) }], schema: form(refs), temperature: 0 }, signal); return fromSorted(v.value, text, w, said);
  }

  /** An open question. The answer is a suggestion and is always shown as one. */
  async answer(doc: ProjectDoc | null, projectId: string | null, question: string, model: string) {
    // The words stay in the conversation. The record of the task outlives it, so it only says that there was an answer.
    type Said = z.infer<typeof Answer> & { model: string }; const box: { said: Said | null } = { said: null }; const t = await this.e.task('model.propose', { projectId, title: `Ask ${model} an open question`, actor: 'model' }, async (ctx) => {
      const r = await this.gateway.ask(LOCAL_ID, model, { purpose: 'answer', messages: [{ role: 'system', content: `${ANSWER_RULES} Answer in plain language in under 140 words. In "verify", list what the person should check in a datasheet or measure to confirm your answer.` }, { role: 'user', content: `${question.slice(0, 1500)}${doc ? `\n\n<<<PROJECT DATA\n${projectBrief(doc)}\nEND>>>` : ''}` }], schema: Answer }, ctx.signal); box.said = { ...r.value, model };
      return { ok: true, summary: 'Answered. This is a suggestion and has not been checked.', result: { model } };
    }); return { ...t, result: box.said };
  }
  /** Runs a model on sentences whose meaning is known and keeps the result. This is a real call. */
  test(model: string) {
    return this.e.task('model.propose', { title: `Try ${model} on ${PROBES.length} requests`, actor: 'model' }, async (ctx) => {
      const m = await this.o.models(); if (!m.models.some((x) => x.name === model && x.chat)) throw new UserError('Ollama does not have that model, or it cannot answer in text.'); const t0 = performance.now(); let right = 0; let problem: string | undefined;
      for (const [text, want] of PROBES) { if (ctx.signal.aborted) return { ok: false, summary: 'Cancelled' }; try { if ((await this.sort(model, text, ctx.signal))?.intents[0]?.kind === want) right++; } catch (e) { problem = e instanceof UserError ? e.message : 'It did not answer.'; } }
      const r: Tested = { model, at: new Date().toISOString(), right, of: PROBES.length, ms: Math.round((performance.now() - t0) / PROBES.length), ...(problem ? { problem } : {}) }; this.e.store.setSetting('talk.tested', JSON.stringify({ ...this.tests(), [model]: r }), true); this.seen = null;
      return { ok: right * 2 > PROBES.length, summary: `${right} of ${PROBES.length} requests were sorted correctly, in ${(r.ms / 1000).toFixed(1)} seconds each.${problem ? ` ${problem}` : ''}`, result: r };
    });
  }
  async status(): Promise<{ choice: string; using: string | null; running: boolean; minds: MindInfo[] }> {
    const m = await this.o.models(); const tests = this.tests(); this.seen = { at: Date.now(), running: m.running, names: m.models.filter((x) => x.chat).map((x) => x.name) }; const using = await this.model();
    const local = m.models.map((x): MindInfo => { const t = tests[x.name]; const ok = !!t && t.right * 2 > t.of; return { id: `ollama:${x.name}`, name: x.name, kind: 'callable', state: !x.chat ? 'absent' : this.choice === 'off' ? 'off' : t ? (ok ? 'ready' : 'failed') : 'untested', says: !x.chat ? 'It cannot answer in text, so it is not used here.' : t ? `Tried for real: ${t.right} of ${t.of} requests sorted correctly, ${(t.ms / 1000).toFixed(1)} seconds each.${t.problem ? ` ${t.problem}` : ''}` : 'Installed, but not tried yet.', can: x.chat ? ['Sort unclear requests', 'Answer open questions, unchecked', 'Suggest what is missing', 'Find statements in documents'] : [], cannot: x.chat ? ['Choose or run tools', 'Change a project', ...(x.tools ? [] : ['Call tools at all. It fills in a form instead'])] : [], ...(t ? { tested: t } : {}) }; });
    const calls = this.e.store.db.all<{ payload: string; at: string }>("SELECT payload, at FROM events WHERE type='mcp.call' ORDER BY seq DESC LIMIT 2000").map((r) => ({ at: r.at, ...(opened(r.payload) as { ok: boolean; client: string; provider?: string }) })).filter((x) => x.provider !== LOCAL_ID);
    const clients = CLIENTS.map((c): MindInfo => { const mine = calls.filter((x) => c.match.test(x.client)); const ok = mine.find((x) => x.ok); const set = existsSync(join(ROOT, c.file)); return { id: c.id, name: c.name, kind: 'client', state: ok ? 'seen' : set ? 'configured' : 'absent', says: ok ? `It has used ALCHEMAX, most recently on ${ok.at.slice(0, 10)}.` : set ? 'The connection is prepared, but it has not used ALCHEMAX here yet.' : 'No connection is prepared.', can: ['Read projects and parts', 'Propose changes', 'Look things up'], cannot: ['Be started or asked from here. You start it, and it calls ALCHEMAX'] }; });
    return { choice: this.choice, using, running: m.running, minds: [{ id: 'rules', name: 'Fixed rules', kind: 'built-in', state: 'ready', says: 'Always there. The same words and the same project give the same answer.', can: ['Sort requests', 'Calculate, check and compare', 'Prepare changes', 'Draft an invention'], cannot: ['Answer questions about anything that is not on record'] }, ...local, ...clients] };
  }
}
