// Answers a message: read it, find out what it refers to, plan, run the plan, and keep what came out.
// Words never change a design. They lead to a proposal or a button, and the owner decides with that.
import { isDeepStrictEqual } from 'node:util';
import { words } from '../core/identity.ts';
import { clash, type OneOf } from '../core/change.ts';
import { asksSize, badIdea, leaveSize, takenBack } from '../core/forbid.ts';
import { INTENTS, Intent, type IntentKind } from '../core/intent.ts';
import { fulfilled, Planner, type Got, type Planned } from '../core/planner.ts';
import { conditions, type Condition, type Outcome } from '../core/conditions.ts';
import { spot } from '../core/nouns.ts';
import { refer, type Said } from '../core/refer.ts';
import { IDEA } from '../core/listed.ts';
import { FAMILIES, type CatalogPart } from '../core/catalog.ts';
import type { ProjectDoc } from '../core/project.ts';
import { and, MEMORY_KINDS, memoryKind, reminders, type Act, type Block } from '../core/talk.ts';
import type { PlanInput } from '../core/plan.ts';
import { markPins, readPlain } from '../core/plain.ts';
import { highVolts, voltages, voltTable } from '../core/volts.ts';
import { blankOwned, identify } from '../core/owned.ts';
import { Drafts } from './drafts.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { publicTerms } from './research/providers.ts';
import { Memory } from './memory.ts';
import { agentOf } from '../core/providers.ts';
import type { Minds } from './minds.ts';
import type { Orchestrator, RunRow } from './orchestrator.ts';
import type { Desk } from './research/desk.ts';
import { type ThreadState, LIMITS, Threads, type Message, type ThreadRow } from './threads.ts';
import { worldOf } from './world.ts';

/** Sent to open windows only. It is not stored with the events of a project. */
export type TalkNews = { thread: string } & ({ is: 'reading' } | { is: 'message'; message: Message } | { is: 'run'; run: RunRow } | { is: 'idle'; mind?: Mind } | { is: 'gone' });
/** What a conversation has in mind. */
export interface Mind { parts: { ref: string; name: string }[]; shown: { for: string | null; names: string[]; stale: boolean } | null; proposal: string | null; asked: string | null; last: string | null; /** The design has changed since. */ older: boolean }
export interface ThreadView { thread: ThreadRow; messages: Message[]; runs: RunRow[]; busy: boolean; mind: Mind; /** Who reads the next message: the choice that counts here, and the general one. */ reader: { choice: string; general: string } }
/** What was read differently, what nobody understood, and what an unclear message could mean. */
interface Aside { slips: { from: string; to: string }[]; left: string[]; maybe: IntentKind[]; /** What a model read but may not start. The owner is asked whether it was meant. */ ask: string[]; /** The message corrects the request before it. */ instead: boolean; /** Why the model did not help, although it was asked. */ note?: string; /** How a model said the message again. */ as?: string[] }
const NO_ASIDE: Aside = { slips: [], left: [], maybe: [], ask: [], instead: false };
/** Requests that end in a change of the design. Several of them in one message become one proposal. */
/** So many wishes of one message are carried out. The rest is named and not started. */
const WISHES = 6;
/** Every condition comes back with an answer, also when nothing was prepared. */
const termsBlock = (l: Condition[], found: Outcome[], waits: boolean): Block => ({ t: 'list', title: 'Your conditions', items: l.map((c) => { const f = found.filter((x) => x.text === c.text); const x = f.find((y) => y.state === 'broken') ?? f.find((y) => y.state === 'open') ?? f[0]; return { text: `"${c.text.slice(0, 200)}"`, note: !x ? (waits ? 'Compared as soon as you have answered the question.' : 'Not compared, because no change was prepared.') : `${x.state === 'kept' ? 'Kept.' : x.state === 'broken' ? 'Broken, so nothing was prepared.' : 'Not proven.'} ${x.says}`, tone: x?.state === 'kept' ? 'good' as const : x?.state === 'broken' ? 'bad' as const : 'open' as const }; }) });
const CHANGES = new Set<IntentKind>(['remove', 'replace', 'add', 'connect', 'disconnect', 'modify']);
const sentence = (c: OneOf, name: (id: string) => string): string => (c.do === 'replace' ? `Replace ${c.ref} with ${name(c.componentId)}` : c.do === 'remove' ? `Remove ${c.refs.join(', ')}` : c.do === 'add' ? `Add ${name(c.items[0]!.componentId)}` : c.do === 'connect' ? `Connect ${c.a} to ${c.b}` : c.do === 'disconnect' ? `Disconnect ${c.a}${c.b ? ` from ${c.b}` : ''}` : c.do === 'wires' ? `${c.add.length ? 'Connect' : 'Disconnect'} the named pins` : 'Make the enclosure smaller');
const LOOKS = new Set(['power', 'connections', 'dimensions']);

export class Talk {
  readonly threads: Threads; readonly drafts: Drafts; readonly memory: Memory; private e: Engine; private minds: Minds; private orch: Orchestrator; private desk: Desk; private live = new Map<string, { stop: AbortController; done: Promise<void> }>(); private heard = new Set<(n: TalkNews) => void>();
  constructor(e: Engine, minds: Minds, orch: Orchestrator, desk: Desk) { this.e = e; this.minds = minds; this.orch = orch; this.desk = desk; this.threads = new Threads(e.store.db); this.drafts = new Drafts(e); this.memory = new Memory(e); }
  on(f: (n: TalkNews) => void) { this.heard.add(f); return () => { this.heard.delete(f); }; }
  private tell(n: TalkNews) { for (const f of this.heard) try { f(n); } catch { /* somebody listening must not stop the work */ } }
  view(id: string): ThreadView { return { thread: this.threads.get(id), messages: this.threads.messages(id), runs: this.orch.forThread(id, LIMITS.messages), busy: this.live.has(id), mind: this.mind(id), reader: this.reader(id) }; }
  private reader(id: string) { return { choice: this.threads.get(id).mind ?? this.minds.choice, general: this.minds.choice }; }
  /** The owner chooses who reads this conversation, or all of them that have no choice of their own. */
  async choose(id: string, choice: string, all: boolean) { this.threads.get(id); await this.minds.check(choice); if (all) this.e.store.setSetting('talk.model', choice); this.threads.setMind(id, all ? null : choice); return this.view(id); }
  /** Shows a task in the conversation that it came from. */
  handed(id: string, session: string) { this.reply(id, '', [{ t: 'task', id: session }]); }
  create(projectId: string | null) { const p = projectId ? this.e.store.project(projectId).id : null; const last = this.threads.list(p)[0]; return last && !last.messages ? last : this.threads.create(p); }
  async cancel(id: string) { const l = this.live.get(id); l?.stop.abort(); await l?.done; return this.view(id); }
  async clear(id: string) { await this.cancel(id); this.threads.clear(id); this.tell({ thread: id, is: 'gone' }); }
  async remove(id: string) { await this.cancel(id); this.threads.remove(id); this.tell({ thread: id, is: 'gone' }); }
  /** Waits until nothing is worked on. For tests and for closing. */
  /** What the fixed rules would warn about. It is said before the words go to another program as well. */
  private risky(id: string, text: string, selected: string | null): Block[] {
    const { projectId } = this.threads.get(id); const said = this.said(id, projectId, selected); const w = worldOf(this.e, projectId, said, null); const bad = readPlain(text, w, said).intents.find((i) => i.kind === 'warn'); const p = bad ? new Planner(w).make(bad) : null;
    const l = p?.kind === 'answer' ? p.blocks.filter((b) => b.t === 'say').slice(0, 1) : []; const volts = bad && (bad.topic === 'over' || bad.topic === 'mains') ? null : highVolts(text, w.doc, this.e.store.lookup); const table = voltTable(text, w.doc, this.e.store.lookup, selected ? [selected] : [], !!volts || l.length > 0); return [...l, ...(volts ? [{ t: 'say' as const, text: volts }] : []), ...(table ? [table] : [])];
  }
  async rest() { await Promise.all([...this.live.values()].map((l) => l.done)); }
  close() { for (const l of this.live.values()) l.stop.abort(); }

  /** Takes a message in and answers in the background. */
  send(id: string, text: string, selected: string | null, /** The words came from a button. Names in them can stem from an imported project, so nothing is remembered from them without asking. */ pressed = false): Message {
    this.free(id); const said = text.trim(); if (!said) throw new UserError('Write something first.'); if (said.length > LIMITS.text) throw new UserError(`Keep it under ${LIMITS.text} characters.`);
    const t = this.threads.get(id); const m = this.threads.add(id, { role: 'owner', text: said, docVersion: t.projectId ? this.e.store.project(t.projectId).version : null }); this.tell({ thread: id, is: 'message', message: m }); 
    // A program from outside gets whole tasks, and only after the owner has seen what it would read. A button of an answer keeps working here.
    const agent = !pressed && t.projectId ? agentOf(this.reader(id).choice) : null; this.begin(id, agent ? async () => { this.reply(id, '', [...this.risky(id, said, selected), { t: 'handoff', client: agent.id, words: said }, { t: 'do', buttons: [{ label: 'Answer it here instead', do: { act: 'say', text: said } }] }]); } : (signal) => this.answer(id, said, selected, signal, pressed)); return m;
  }
  /** A button of an answer. Only what that answer offered can be pressed. */
  press(id: string, messageId: string, act: Act): Message {
    this.free(id); const m = this.threads.message(id, messageId);
    // The words of a search may be changed by the owner. They are cleaned again, and the name of the project never goes out.
    if (act.act === 'web' && m.role === 'lab' && m.blocks.some((x) => x.t === 'terms')) {
      if (typeof act.words !== 'string' || Object.keys(act).length !== 2) throw new UserError('This answer does not offer that.', 409); const words = publicTerms(act.words); if (words.length < 2) throw new UserError('Nothing is left to search for. Web addresses, email addresses, paths and long codes are taken out.'); const mine = this.desk.namesProject(words); if (mine) throw new UserError(`These words contain "${mine.slice(0, 80)}", the name of one of your projects. Take it out, then send them.`); const card = m.blocks.find((x) => x.t === 'terms'); const to = card?.t === 'terms' ? card.to : [];
      const own = this.threads.add(id, { role: 'owner', text: `Search the web for "${words}"` }); this.tell({ thread: id, is: 'message', message: own }); this.begin(id, (signal) => this.act(id, { act: 'web', words, to }, signal)); return own;
    }
    const b = m.blocks.flatMap((x) => (x.t === 'do' ? x.buttons : [])).find((x) => isDeepStrictEqual(x.do, act)); if (m.role !== 'lab' || !b) throw new UserError('This answer does not offer that.', 409);
    const own = this.threads.add(id, { role: 'owner', text: b.label }); this.tell({ thread: id, is: 'message', message: own }); this.begin(id, (signal) => this.act(id, act, signal)); return own;
  }
  private free(id: string) { this.threads.get(id); if (this.live.has(id)) throw new UserError('The last request is still being worked on. Wait for it or cancel it.', 409); }
  private begin(id: string, work: (s: AbortSignal) => Promise<void>) {
    const stop = new AbortController(); const done = (async () => { await Promise.resolve(); try { await this.minds.capped(() => work(stop.signal)); } catch (err) { if (!(err instanceof UserError)) console.error(err); this.reply(id, '', [{ t: 'say', text: stop.signal.aborted ? 'Cancelled. Nothing was changed.' : err instanceof UserError ? err.message : 'ALCHEMAX hit an internal error with this request. Nothing was changed.' }]); } finally { this.live.delete(id); this.tell({ thread: id, is: 'idle', ...(this.threads.has(id) ? { mind: this.mind(id) } : {}) }); } })(); this.live.set(id, { stop, done });
  }
  private reply(id: string, text: string, blocks: Block[], runId: string | null = null): Message | null { if (!this.threads.has(id)) return null; const p = this.threads.get(id).projectId; const m = this.threads.add(id, { role: 'lab', text, blocks, runId, docVersion: p ? this.e.store.project(p).version : null }); this.tell({ thread: id, is: 'message', message: m }); return m; }

  /** Parts that came in with the newest accepted change. */
  private added(projectId: string | null): string[] { if (!projectId) return []; for (const p of this.e.store.proposals(projectId)) { const r = p.items.flatMap((i) => (p.decisions[i.id] === 'accepted' && (i.op.op === 'part.add' || i.op.op === 'part.replace') ? [i.op.ref] : [])); if (r.length) return r; } return []; }
  private said(id: string, projectId: string | null, selected: string | null): Said { const s = this.threads.state(id); const stale = this.stale(s, projectId); return { selected, spoken: s.spoken, added: this.added(projectId), findings: s.findings, proposal: s.proposal, options: stale ? [] : s.options, swap: stale ? null : s.swap, stale, last: s.last }; }
  private holder(projectId: string | null, ref: string | null): string | null { const p = projectId && ref ? this.e.store.project(projectId).doc.parts.find((x) => x.ref === ref && x.status !== 'rejected') : null; return p ? p.componentId ?? p.name : null; }
  /** The part that a shown list was about, when it is no longer the same part. */
  private stale(s: ThreadState, projectId: string | null): string | null { return s.swap && s.swapWas && this.holder(projectId, s.swap) !== s.swapWas ? s.swap : null; }
  /** What the next message can refer to, in words. The owner can look at it and let go of it. */
  mind(id: string): Mind {
    const { projectId } = this.threads.get(id); const s = this.threads.state(id); const doc = projectId ? this.e.store.project(projectId) : null; const parts = s.spoken.flatMap((r) => { const p = doc?.doc.parts.find((x) => x.ref === r && x.status !== 'rejected'); return p ? [{ ref: r, name: p.name }] : []; }).slice(0, 6); const pr = projectId && s.proposal ? this.e.store.proposals(projectId).find((x) => x.id === s.proposal && x.status === 'open') : null; const last = s.last.at(-1);
    return { parts, shown: s.options.length ? { for: s.swap, names: s.options.map((o) => o.name), stale: !!this.stale(s, projectId) } : null, proposal: pr ? pr.title : null, asked: s.pending?.ask ?? null, last: last ? `${INTENTS[last.kind].name}${last.about.length ? `: ${last.about.join(', ')}` : ''}` : null, older: !!doc && s.version !== null && s.version !== doc.version && parts.length > 0 };
  }
  async letGo(id: string) { this.free(id); this.threads.letGo(id); return this.view(id); }

  private async answer(id: string, text: string, selected: string | null, signal: AbortSignal, pressed = false) {
    const st = this.threads.state(id); const pending = st.pending; if (pending) this.threads.setState(id, { ...st, pending: null }); this.tell({ thread: id, is: 'reading' });
    let intents: Intent[]; let got: Got = {}; let byModel = false; let aside: Aside = NO_ASIDE; let spokenWith: string | null = null; let heard: { refs: string[]; was: string } | null = null; let terms: Condition[] = []; const chosen = pending ? Planner.answer(text, pending.options, pending.slot, pending.got) : null;
    if (pending && chosen) { intents = [pending.intent, ...pending.rest]; got = chosen; byModel = pending.read; /* What was said with the wish still counts after the question. */ terms = this.termsOf(id, pending.asked, selected).terms; }
    else {
      const { projectId } = this.threads.get(id); const said = this.said(id, projectId, selected); const w = worldOf(this.e, projectId, said, null); heard = { refs: [...new Set(spot(text, w, said.spoken).filter((x) => x.kind === 'part' && !/^(?:it|this|that|them|these|those|both|(?:the )?other(?: one)?)$/i.test(x.phrase.trim())).flatMap((x) => x.refs))], was: said.spoken.join() }; /* Conditions are taken out first. They only mean something beside a change, so everything else is read as it was said. */ const cut = this.termsOf(id, text, selected); const readIt = (t: string) => this.minds.read(t, signal, { w, said, known: this.words(w.parts), before: this.before(id, said, w.doc) }, this.threads.get(id).mind); const whole = text; let r = await readIt(cut.rest); if (cut.terms.length) { if (r.intents.some((i) => CHANGES.has(i.kind) && !i.idle)) { terms = cut.terms; text = cut.rest; } else r = await readIt(whole); } if (terms.length) spokenWith = whole; aside = { slips: r.slips ?? [], left: r.left ?? [], maybe: (r.maybe ?? []).map((x) => x.kind), ask: r.ask ?? [], instead: !!r.instead, ...(r.note ? { note: r.note } : {}), ...(r.as ? { as: r.as } : {}) }; if (signal.aborted) throw new UserError('Cancelled.'); intents = r.intents.map((i) => (i.kind === 'modify' && asksSize(text) ? Intent.parse({ kind: 'dimensions', about: i.about.slice(0, 6), text: text.slice(0, 2000) }) : (i.kind === 'modify' && leaveSize(text)) || (CHANGES.has(i.kind) && badIdea(text, i.kind)) || (CHANGES.has(i.kind) && takenBack(text)) ? Intent.parse({ kind: 'drop', topic: 'doubt', about: i.about.slice(0, 6), text: text.slice(0, 2000) }) : i)); byModel = r.by === 'model'; /* A model may name a change. Whether it was asked for is decided by the owner's own words. */ if (byModel) intents = markPins(intents, text, w, said);
      // A short answer to an open question belongs to that question.
      if (pending && (pending.slot === 'purpose' ? !['create', 'help', 'navigate', 'undo', 'restore'].includes(intents[0]?.kind ?? '') : !r.sure && text.split(/\s+/).length <= 8)) { const f = fulfilled(pending.intent, pending.slot, text); if (f) { intents = [f, ...pending.rest]; got = pending.got; byModel = pending.read; } }
    }
    /* "Put it back" in the same message takes the first half back as well. */ const back = heard && intents.length > 1 ? text.split(/[.;!?]+\s|,\s|\s(?:but|and then|then|and)\s/i).filter((x) => /\b(?:back(?: in)?|after all)\W*$/i.test(x)) : []; if (back.length) { const { projectId } = this.threads.get(id); const w = worldOf(this.e, projectId, this.said(id, projectId, selected), null); const kept = new Set(back.flatMap((x) => spot(x, w).filter((s) => s.kind === 'part').flatMap((s) => s.refs))); const doubt = (i: Intent) => ['remove', 'replace', 'disconnect'].includes(i.kind) && i.about.some((a) => kept.has(a) || spot(a, w).some((s) => s.kind === 'part' && s.refs.length === 1 && kept.has(s.refs[0]!))); if (intents.some(doubt)) intents = intents.filter((i) => !(back.length && i.kind === 'undo')).map((i) => (doubt(i) ? Intent.parse({ kind: 'drop', topic: 'doubt', about: i.about.slice(0, 6), text: text.slice(0, 2000) }) : i)); }
    this.threads.setState(id, { ...this.threads.state(id), last: intents.slice(0, 4).map(({ text: _, ...i }) => ({ ...i })) }); const all = spokenWith ?? text; try { const { found } = await this.e.under(terms, () => this.go(id, intents, got, selected, byModel, pending && got === chosen ? pending.asked || all : all, signal, pressed, aside)); if (terms.length && this.threads.has(id) && !signal.aborted) this.reply(id, '', [termsBlock(terms, found, !!this.threads.state(id).pending)]); } finally { if (heard?.refs.length && this.threads.has(id)) this.hear(id, heard); }
  }
  /** The conditions of a message, with the parts that they name. */
  private termsOf(id: string, text: string, selected: string | null): { rest: string; terms: Condition[] } {
    const { projectId } = this.threads.get(id); const c = projectId ? conditions(text) : null; if (!c?.conditions.length || !c.rest) return { rest: text, terms: [] }; const w = worldOf(this.e, projectId, this.said(id, projectId, selected), null); /* A condition about one pin needs the exact reading of pins, which refuses what it cannot keep. */ if (c.conditions.some((x) => /\b(?:gp(?:io)?\d+|io\d+|pin \w+)\b/i.test(x.text) && x.about === 'wiring')) return { rest: text, terms: [] };
    return { rest: c.rest, terms: c.conditions.map((x) => { const refs = ['wiring', 'other'].includes(x.about) ? [...new Set(spot(x.text, w).filter((s) => s.kind === 'part').flatMap((s) => s.refs))].slice(0, 8) : []; return refs.length && /\b(?:chang|touch|alter|affect|mov|rewir|disturb|keep|leav)/i.test(x.text) ? { ...x, about: 'part' as const, refs } : x; }) };
  }
  /** "The display flickers", then "remove it": "it" is the part that was named last, also when the answer was about no part. After several of them nobody can tell, so the next "it" is asked about. */
  private hear(id: string, h: { refs: string[]; was: string }) { const s = this.threads.state(id); if (s.spoken.join() !== h.was && h.refs.every((r) => s.spoken.slice(0, h.refs.length).includes(r))) return; this.threads.setState(id, { ...s, spoken: h.refs.length === 1 ? [...new Set([...h.refs, ...s.spoken])].slice(0, 12) : [] }); }
  /** What a model needs to understand "the second one": the last messages of the owner and what was shown. */
  private before(id: string, said: Said, doc: ProjectDoc | null): string[] {
    const mine = this.threads.messages(id).filter((m) => m.role === 'owner').slice(-3, -1).map((m) => `The person said: ${m.text.slice(0, 200)}`); const near = said.spoken[0] ? doc?.parts.find((p) => p.ref === said.spoken[0]) : undefined;
    return [...mine, ...(said.options.length ? [`The program showed: ${said.options.slice(0, 6).map((o, k) => `${k + 1}. ${o.name}`).join(', ')}`] : []), ...(near ? [`"it" would be the ${near.name.slice(0, 60)}`] : []), ...(said.proposal ? ['The program proposed a change that waits for a decision'] : [])];
  }
  private vocabulary: { of: unknown; words: Set<string> } | null = null;
  /** Words of the library. They are right as they are, so no slip is ever corrected in them. */
  private words(parts: CatalogPart[]): Set<string> { const of = parts.map((p) => p.id).join(); if (this.vocabulary?.of !== of) this.vocabulary = { of, words: new Set(parts.flatMap((p) => words(`${p.name} ${p.manufacturer}`))) }; return this.vocabulary.words; }
  private async go(id: string, intents: Intent[], first: Got, selected: string | null, byModel: boolean, asked: string, signal: AbortSignal, pressed = false, aside: Aside = NO_ASIDE) {
    // What waits behind a question keeps the mark, so it is set on the request itself.
    if (pressed) intents = intents.map((i) => (i.kind === 'remember' ? { ...i, yes: false } : i)); const late = intents.slice(WISHES); intents = intents.slice(0, WISHES); const model = await this.minds.model(this.threads.get(id).mind); /* Stop may have been pressed while the list of models was slow. */ if (signal.aborted) throw new UserError('Cancelled.'); const many = intents.length > 1; let got = first; let lead: Block[] = aside.slips.length ? [{ t: 'say', text: `I read ${and(aside.slips.slice(0, 5).map((x) => `"${x.from}" as "${x.to}"`))}.` }] : []; if (aside.as) lead.push({ t: 'say', text: `I read it as: ${aside.as.map((x) => `"${x}"`).join(', ')}` }); else if (byModel && intents.some((i) => CHANGES.has(i.kind))) lead.push({ t: 'say', text: `A local model read your message as: ${and(intents.map((i) => `"${INTENTS[i.kind].name}${i.about.length || i.to ? `: ${[...i.about, i.to].filter(Boolean).join(', ')}` : ''}"`))}. Fixed rules did the rest.` }); if (aside.note) lead.push({ t: 'say', text: `${aside.note} Fixed rules read your message instead.` }); { const { projectId } = this.threads.get(id); const at = this.threads.state(id).proposal; const old = aside.instead && projectId && at ? this.e.store.proposals(projectId).find((x) => x.id === at && x.status === 'open') : null; if (old) lead.push({ t: 'say', text: `Taken as a correction. "${old.title}" still waits and changes nothing by itself. Reject it if it was a mistake.` }, { t: 'proposal', id: old.id, title: old.title }); }
    const take = () => { const l = lead; lead = []; return l; };
    /** What became of every wish. In a message with several of them this is shown at the end. */
    const log: { text: string; note: string; tone: 'good' | 'bad' | 'open' }[] = []; const asks: { intent: Intent; p: Extract<Planned, { kind: 'ask' }> }[] = []; const batch: { says: string; change: OneOf; refs: string[]; plan: Exclude<Planned, { kind: 'ask' }>; intent: Intent }[] = []; let made: string | null = null; let stopped = false; let effects: Intent | null = null;
    const world = () => { const { projectId } = this.threads.get(id); const said = this.said(id, projectId, selected); const drawn = this.drafts.latest(id); return { projectId, said, w: { ...worldOf(this.e, projectId, said, model), maybe: aside.maybe, ask: aside.ask, made, draft: drawn && { id: drawn.id, idea: drawn.idea, board: drawn.board, also: drawn.also } } }; };
    // The rules can overlook a dangerous wish. The numbers in the message cannot be overlooked, so they are named first, whatever the answer is about.
    const numeric = (i: Intent) => i.kind === 'compatibility' && /\d ?V$/.test(i.to ?? '') && /* Named once. Said twice, the second one is another wish. */ voltages(asked).length === 1 && voltages(i.to!)[0] === voltages(asked)[0] && i.about.length > 0 && i.about.every((r) => world().w.doc?.parts.some((p) => p.ref === r)); /* Refused already, compared with the documents already, or about something new. */ const settled = intents.some((i) => i.kind === 'warn' && (i.topic === 'over' || i.topic === 'mains')) || (intents.length > 0 && intents.every((i) => (i.kind === 'create' && !/\b(?:this|here)\b/i.test(asked)) || numeric(i))); const volts = settled ? null : highVolts(asked, world().w.doc, this.e.store.lookup); const table = intents.some(numeric) || (!volts && intents.length > 0 && intents.every((i) => i.topic === 'pin')) ? null : voltTable(asked, world().w.doc, this.e.store.lookup, intents.flatMap((i) => [...i.about, i.to ?? '']), !!volts); if (table) lead.unshift(table); if (volts) lead.unshift({ t: 'say', text: volts });
    const flush = async () => {
      if (!batch.length) return; const l = batch.splice(0); const { projectId, w } = world(); if (!projectId || !w.doc) return;
      // Half of a contradiction may still wait for an answer, such as "swap the Pi for a Pi 3" and "take the Pi out".
      for (const x of [...l]) { const gone = x.change.do === 'remove' ? x.change.refs : []; const k = asks.findIndex((a) => ['replace', 'connect', 'modify'].includes(a.intent.kind) && [...a.intent.about, a.intent.to ?? ''].some((r) => gone.includes(r))); if (k < 0) continue; const [a] = asks.splice(k, 1); l.splice(l.indexOf(x), 1); const other = `${INTENTS[a!.intent.kind].name}: ${[...a!.intent.about, a!.intent.to].filter(Boolean).join(', ')}`; this.reply(id, '', [...take(), { t: 'say', text: `Two of your wishes exclude each other. ${gone.join(' and ')} cannot leave and be changed at the same time. Nothing was prepared for them. Which one do you want?` }, { t: 'do', buttons: [{ label: x.says, do: { act: 'say', text: sentence(x.change, (c) => c) } }, { label: other, do: { act: 'say', text: a!.intent.kind === 'replace' && a!.intent.to ? `Replace ${a!.intent.about[0]} with ${a!.intent.to}` : a!.intent.text ?? asked } }] }]); for (const says of [x.says, other]) log.push({ text: says, note: 'It contradicts another wish, so nothing was prepared.', tone: 'bad' }); }
      if (!l.length) return; const bad = l.length > 1 ? clash(w.doc, l.map((x) => x.change)) : null;
      if (bad) { const two = [l[bad.a]!, l[bad.b]!]; this.reply(id, '', [...take(), { t: 'say', text: `Two of your wishes exclude each other. ${bad.says} Nothing was prepared for them. Which one do you want?` }, { t: 'do', buttons: two.map((x) => ({ label: x.says, do: { act: 'say' as const, text: sentence(x.change, (c) => this.e.store.lookup(c)?.name ?? c) } })) }]); for (const x of two) log.push({ text: x.says, note: 'It contradicts another wish, so nothing was prepared.', tone: 'bad' }); for (const x of two) l.splice(l.indexOf(x), 1); if (!l.length) return; }
      const p = l.length > 1 ? Planner.joint(projectId, l) as Extract<Planned, { kind: 'plan' }> : l[0]!.plan; const ok = await this.show(id, p, projectId, signal, undefined, { read: byModel, asked, first: [...take(), ...l.flatMap((x) => (x.plan.kind === 'plan' ? x.plan.first ?? [] : [])), ...this.told(p, w)] }); const pr = ok ? this.threads.state(id).proposal : null; if (pr) made = pr; const parts = l.length > 1 && pr ? this.e.store.proposal(projectId, pr).items : null;
      for (const [k, x] of l.entries()) log.push(ok && (!parts || parts.some((i) => i.id.startsWith(`w${k + 1}-`))) ? { text: x.says, note: 'Prepared. It waits for your decision.', tone: 'open' } : ok && parts && x.change.do === 'remove' && x.change.refs.every((q) => parts.some((i) => i.op.op === 'part.reject' && i.op.ref === q)) ? { text: x.says, note: 'Already part of the other change. It waits for your decision.', tone: 'open' } : { text: x.says, note: 'Not possible. The answer above says why.', tone: 'bad' }); if (signal.aborted) stopped = true;
    };
    const named = (i: Intent) => `${INTENTS[i.kind].name}${i.about.length || i.to ? `: ${[...i.about, i.to].filter(Boolean).join(', ')}` : ''}`.slice(0, 200); const again = (i: Intent) => (i.kind === 'replace' && i.to ? `Replace ${i.about[0]} with ${i.to}` : i.kind === 'remove' ? `Remove ${i.about.join(' and ')}` : i.kind === 'connect' ? `Connect ${i.about[0]} to ${i.to ?? ''}` : i.kind === 'disconnect' ? `Disconnect ${i.about[0]}` : i.text ?? named(i));
    // Contradictions are looked for before anything is worked out: a part cannot leave and be changed as well.
    if (many) for (const x of intents.filter((i) => i.kind === 'remove')) {
      if (!intents.includes(x)) continue; const y = intents.find((i) => i !== x && ['replace', 'connect', 'modify'].includes(i.kind) && [...i.about, i.to ?? ''].some((r) => x.about.includes(r))); if (!y) continue; intents = intents.filter((i) => i !== x && i !== y); const both = [...y.about, y.to ?? ''].filter((r) => x.about.includes(r)).join(' and ');
      this.reply(id, '', [...take(), { t: 'say', text: `Two of your wishes exclude each other. ${both} cannot leave and be changed at the same time. Nothing was prepared for them. Which one do you want?` }, { t: 'do', buttons: [x, y].map((i) => ({ label: named(i), do: { act: 'say' as const, text: again(i) } })) }]); for (const i of [x, y]) log.push({ text: named(i), note: 'It contradicts another wish, so nothing was prepared.', tone: 'bad' });
    }
    // "Add a sensor and wire it to the ESP": the wires of a new part are planned together with the part.
    const fresh = intents.filter((i) => i.kind === 'add').flatMap((i) => i.about.flatMap((a) => a.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])); if (many && fresh.length) for (const i of intents.filter((q) => q.kind === 'connect')) { const { w } = world(); if (![...i.about, i.to ?? ''].some((a) => a && (/^(?:it|that|this|them)$/i.test(a) || (a.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).some((q) => fresh.includes(q)) && refer(a, w, w.said).kind === 'none'))) continue; intents = intents.filter((q) => q !== i); log.push({ text: named(i), note: 'Belongs to the new part. Its wires are planned together with it.', tone: 'open' }); }
    for (const [n, raw0] of intents.entries()) {
      if (signal.aborted) stopped = true;
      if (stopped) { log.push({ text: INTENTS[raw0.kind].name, note: 'Not started, because the request was cancelled.', tone: 'bad' }); continue; }
      // After a change in the same message, "does anything break" is about the design with that change.
      let raw = raw0; const change = many && CHANGES.has(raw.kind); if (!change && batch.length) await flush(); if (made && raw.kind === 'check' && raw.topic !== 'safe') raw = { kind: 'changes', about: [], text: raw.text ?? '' }; if (made && raw.kind === 'power' && !raw.about.length) raw = { kind: 'changes', about: [], topic: 'power' }; if (raw.kind === 'changes') effects = raw;
      const { projectId, said, w } = world(); if (projectId && (raw.kind === 'remember' || raw.kind === 'recall')) { this.keep(id, projectId, raw, take()); got = {}; log.push({ text: INTENTS[raw.kind].name, note: 'Done.', tone: 'good' }); continue; }
      // A model repeats words such as "juice" as if they were parts. What this project does not know is left out where all of it can be shown instead.
      const intent = byModel && LOOKS.has(raw.kind) ? { ...raw, about: raw.about.filter((a) => refer(a, w, said).kind !== 'none') } : raw; const p = new Planner(w, got).make(intent); got = {};
      if (p.kind === 'ask') { asks.push({ intent, p }); continue; }
      const c = change ? Planner.changeOf(p) : null; if (c) { batch.push({ says: p.kind === 'plan' ? p.says : INTENTS[intent.kind].name, change: c, refs: p.refs, plan: p, intent }); this.note(id, p.refs, []); if (n < intents.length - 1) continue; await flush(); continue; }
      const ok = await this.show(id, p, projectId, signal, undefined, { read: byModel, asked: many ? '' : asked, first: [...take(), ...(p.kind === 'plan' ? p.first ?? [] : []), ...this.told(p, w)] }); if (p.kind === 'plan' && p.plan.steps.some((s) => s.tool.endsWith('_propose')) && ok) made = this.threads.state(id).proposal; log.push(ok && CHANGES.has(intent.kind) && p.kind === 'plan' && intent.idle ? { text: p.says || INTENTS[intent.kind].name, note: 'Only looked at. Nothing was prepared for it.', tone: 'open' } : { text: p.says || INTENTS[intent.kind].name, note: ok && !(change && p.kind === 'answer') ? (p.kind === 'plan' ? p.plan.steps.some((s) => s.tool.endsWith('_propose')) ? 'Prepared. It waits for your decision.' : 'Done, shown above.' : 'Answered above.') : change ? 'Nothing was prepared for it. The answer above says why.' : 'Not done. The answer above says why.', tone: ok && !(change && p.kind === 'answer') ? 'good' : 'bad' }); if (signal.aborted) stopped = true;
    }
    if (!stopped) await flush(); for (const x of late) log.push({ text: named(x), note: `Not started. ${WISHES} wishes at once are the limit. Say it again on its own.`, tone: 'bad' }); if (aside.left.length > 6) log.push({ text: `${aside.left.length - 6} more pieces`, note: 'Not understood either.', tone: 'bad' }); for (const x of aside.left.slice(0, 6)) log.push({ text: `"${x.slice(0, 200)}"`, note: 'Not understood, so nothing was done about it. Say it in another way.', tone: 'bad' });
    for (const a of asks) log.push({ text: a.intent.about.length || a.intent.to ? `${INTENTS[a.intent.kind].name}: ${[...a.intent.about, a.intent.to].filter(Boolean).join(', ')}`.slice(0, 200) : INTENTS[a.intent.kind].name, note: stopped ? 'Not started, because the request was cancelled.' : 'Waits for your answer.', tone: 'open' });
    const sum: Block[] = log.length > 1 ? [{ t: 'list', title: 'What became of your request', items: log }] : [];
    if (asks.length && !stopped) {
      // The question comes last, when everything that did not depend on it is done.
      const [q, ...rest] = asks as [(typeof asks)[number], ...typeof asks]; const p = q.p; this.threads.setState(id, { ...this.threads.state(id), options: p.options.slice(0, 12).map(({ id: i, name }) => ({ id: i, name })), pending: { intent: q.intent, rest: [...rest.map((x) => x.intent), ...(effects ? [effects] : [])].slice(0, 8), slot: p.slot, ask: p.ask, options: p.options.slice(0, 40), got: p.got, asked, read: byModel } });
      this.reply(id, '', [...take(), ...sum, { t: 'ask', text: p.ask, options: p.options.slice(0, 40) }]); return;
    }
    if (sum.length) this.reply(id, '', sum);
    if (aside.ask.length && intents.some((i) => i.kind !== 'question')) this.reply(id, '', [{ t: 'say', text: 'Did you also mean this? A model read it that way, and it may not start it by itself.' }, { t: 'do', buttons: aside.ask.slice(0, 3).map((x) => ({ label: x, do: { act: 'say' as const, text: x } })) }]);
  }
  /** What the owner said about this project before, when it speaks of the parts that a change is about. */
  private told(p: Exclude<Planned, { kind: 'ask' }>, w: { projectId: string | null; doc: ProjectDoc | null }): Block[] {
    if (p.kind !== 'plan' || !w.projectId || !p.plan.steps.some((s) => ['change_propose', 'replacement_propose', 'towards_look', 'alternatives_look'].includes(s.tool))) return []; const look = this.e.store.lookup; const ids = [...JSON.stringify(p.plan.steps.map((s) => s.input)).matchAll(/"componentId":"([^"]+)"/g)].map((m) => m[1]!); const names = [...ids.map((x) => look(x)), ...p.refs.map((r) => look(w.doc?.parts.find((q) => q.ref === r)?.componentId))].flatMap((c) => (c ? [c.name, c.manufacturer, FAMILIES[c.family]] : [])); const l = reminders(this.memory.lines(w.projectId), names);
    return l.length ? [{ t: 'list', title: 'You told me earlier', items: l.map((x) => ({ text: x.text, note: MEMORY_KINDS[x.kind] })), note: 'These are your words. The change was not checked against them.' }] : [];
  }
  /** An explicit "remember" is stored at once. A preference that is only mentioned is offered as a button. */
  private keep(id: string, projectId: string, i: Intent, first: Block[] = []) {
    if (i.kind === 'recall') { this.reply(id, '', [...first, { t: 'memory' }]); return; } const text = (i.text ?? '').trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 500); const kind = memoryKind(text); const need = { label: 'Make it a requirement', do: { act: 'say' as const, text: `Add a requirement: ${text}` } }; const see = { label: 'See what is remembered', do: { act: 'say' as const, text: 'What do you remember?' } };
    if (!i.yes) { this.reply(id, '', [...first, { t: 'say', text: 'I can keep that for this project and show it again when a change touches it. It would not count as a requirement.' }, { t: 'do', buttons: [{ label: 'Remember it', do: { act: 'remember', kind, text }, main: true }, need] }]); return; }
    this.memory.add(projectId, { kind, text }); this.reply(id, '', [...first, { t: 'say', text: `Kept for this project, in your words: "${text}" It is what you said, not evidence and not a requirement.` }, { t: 'do', buttons: [see, need] }]);
  }
  /** Runs a plan, or shows an answer that needs none. False means that the rest of the message is not worked on. */
  private async show(id: string, p: Exclude<Planned, { kind: 'ask' }>, projectId: string | null, signal: AbortSignal, pressed?: string, o: { asked?: string; first?: Block[]; read?: boolean } = {}): Promise<boolean> {
    if (p.kind === 'answer') { this.note(id, p.refs, p.blocks); this.reply(id, p.says, [...(o.first ?? []), ...p.blocks, ...(p.go ? [{ t: 'go' as const, to: p.go }] : [])]); return true; }
    const whole = (l: { blocks: Block[] }[]): Block[] => { const b = l.flatMap((x) => x.blocks).map((x) => (x.t === 'proposal' && o.asked ? { ...x, again: o.asked.slice(0, 2000) } : x)); return b.length ? [...(o.first ?? []), ...b] : b; };
    let m: Message | null = null; let shown = 0; const r = await this.orch.run(p.plan, { projectId, threadId: id, extra: { desk: this.desk, actor: 'owner', ...(o.read ? { read: true } : {}) }, signal, ...(pressed ? { pressed } : {}), onChange: (run, done) => { if (!m) m = this.reply(id, p.says, [], run.id); /* What is finished can be read at once, while a slow search is still running. */ const b = whole(done); if (m && b.length > shown && this.threads.has(id)) { shown = b.length; m = this.threads.fill(id, m.id, b); this.tell({ thread: id, is: 'message', message: m }); } this.tell({ thread: id, is: 'run', run }); } });
    const blocks = whole(r.blocks); this.note(id, p.refs, blocks); const now = m as Message | null; if (now && this.threads.has(id)) this.tell({ thread: id, is: 'message', message: this.threads.fill(id, now.id, blocks) }); return r.run.status === 'done' || r.run.status === 'partial';
  }
  /** Remembers what was talked about, so that "it" and "that warning" have a meaning. */
  private note(id: string, refs: string[], blocks: Block[]) {
    if (!this.threads.has(id)) return; const s = this.threads.state(id); const f = blocks.flatMap((b) => (b.t === 'findings' ? b.items.map((x) => x.id) : [])); const pp = blocks.filter((b) => b.t === 'proposal').at(-1); const l = blocks.filter((b) => b.t === 'list' && b.swap).at(-1);
    // Ideas, and parts that a search in the library found, are a list that can be spoken of, too.
    const ideas = blocks.find((x) => x.t === 'ideas'); const found = blocks.flatMap((x) => (x.t === 'do' ? x.buttons : [])).flatMap((x) => { const pid = x.do.act === 'go' ? /^\/components\/([a-z0-9-]+)$/.exec(x.do.to)?.[1] : undefined; const c = pid ? this.e.store.lookup(pid) : undefined; return c ? [{ id: c.id, name: c.name.slice(0, 400) }] : []; });
    const shown = ideas?.t === 'ideas' ? { options: ideas.items.slice(0, 12).map((x) => ({ id: `${IDEA}${x.id}`, name: `${x.title}. ${x.does}`.slice(0, 400) })), swap: null, swapWas: null } : found.length > 1 ? { options: found.slice(0, 12), swap: null, swapWas: null } : {};
    this.threads.setState(id, { ...s, spoken: [...new Set([...refs, ...s.spoken])].slice(0, 12), findings: f.length ? f.slice(0, 40).map((x) => x.slice(0, 80)) : s.findings, proposal: pp?.t === 'proposal' ? pp.id : s.proposal, ...shown, ...(l?.t === 'list' ? { options: l.items.flatMap((x) => (x.part ? [{ id: x.part, name: x.text.slice(0, 400) }] : [])).slice(0, 12), swap: l.swap ?? null, swapWas: this.holder(this.threads.get(id).projectId, l.swap ?? null) } : {}), version: ((p) => (p ? this.e.store.project(p).version : null))(this.threads.get(id).projectId) });
  }
  /** Makes a project of a draft. The conversation goes along when it had no project, otherwise the new project gets its own. */
  build(draftId: string, name: string): { id: string; slug: string; thread: string } {
    const d = this.drafts.get(draftId); const from = d.threadId && this.threads.has(d.threadId) ? this.threads.get(d.threadId) : null; if (from) this.free(from.id);
    const { p, t } = this.e.store.db.tx(() => { const p = this.drafts.create(draftId, name); if (from && !from.projectId) { this.threads.move(from.id, p.id); return { p, t: from.id }; } const t = this.threads.create(p.id).id; this.threads.add(t, { role: 'owner', text: d.idea, docVersion: p.version }); return { p, t }; });
    if (from && !from.projectId) this.tell({ thread: t, is: 'message', message: this.threads.add(t, { role: 'owner', text: 'Create this project', docVersion: p.version }) }); const open = p.doc.unknowns.slice(0, 4); const named = p.doc.parts.find((x) => !x.componentId && !/not chosen$/.test(x.name));
    this.reply(t, '', [{ t: 'say', text: `${p.name} is on the table. It is a concept: parts, wires and sizes are assumptions until a document or a reading confirms them.` }, ...(open.length ? [{ t: 'list' as const, title: 'What is open first', items: open.map((x) => ({ text: x.text, tone: 'open' as const })), ...(p.doc.unknowns.length > open.length ? { more: p.doc.unknowns.length - open.length } : {}) }] : []), { t: 'do', buttons: [{ label: 'What should I do next?', do: { act: 'say', text: 'What should I do next?' }, main: true }, ...(named ? [{ label: `Look for ${named.name}`, do: { act: 'say' as const, text: `Research ${named.name}` } }] : []), { label: 'Check the design', do: { act: 'say', text: 'Check the design' } }] }]);
    return { id: p.id, slug: p.slug, thread: t };
  }
  private run(id: string, says: string, steps: PlanInput['steps'], projectId: string | null, signal: AbortSignal, pressed?: string) { return this.show(id, { kind: 'plan', says, plan: { goal: says, steps }, refs: [] }, projectId, signal, pressed); }

  private async act(id: string, a: Act, signal: AbortSignal) {
    const { projectId } = this.threads.get(id); const s = this.e.store; const need = () => { if (!projectId) throw new UserError('This needs an open project.'); return s.project(projectId); };
    switch (a.act) {
      case 'undo': case 'redo': { const p = need(); const l = s.undoState(p.id)[a.act]; if (!l || p.version !== a.version) throw new UserError('The design has changed since this was offered, so nothing was done. Ask again to see what would happen now.', 409); s.undo(p.id, p.version, a.act === 'redo'); this.reply(id, '', [{ t: 'say', text: `${a.act === 'redo' ? 'Done again' : 'Undone'}: ${l}.` }, { t: 'do', buttons: [{ label: 'Check the design', do: { act: 'say', text: 'Check the design' } }] }]); return; }
      case 'restore': { const p = need(); if (a.version !== undefined && p.version !== a.version) throw new UserError('The design has changed since this was offered, so nothing was done. Ask again to go back.', 409); s.restoreRevision(p.id, a.revision); this.reply(id, '', [{ t: 'say', text: `The design is the one of revision ${a.revision} again. What was there before is stored as a revision of its own.` }]); return; }
      case 'web': await this.run(id, `Search outside for "${a.words}"`, [{ id: 'web', tool: 'web_look', title: 'Ask the search services', input: { words: a.words, ...(a.to ? { to: a.to } : {}) } }], projectId, signal, 'web_look'); return;
      case 'job': { const p = need(); await this.run(id, a.job === 'validate' ? 'Check the design with every rule' : 'Record the power budget', [{ id: 'job', tool: a.job === 'validate' ? 'validation_run' : 'power_budget_calculate', title: a.job === 'validate' ? 'Run every electrical rule' : 'Add up every rail', input: { project: p.id } }], p.id, signal); return; }
      case 'own': { const parts = s.parts(); const has = s.owned(); const put: string[] = []; for (const x of a.items) { if (has.some((o) => (x.componentId ? o.doc.componentId === x.componentId : o.doc.name.toLowerCase() === x.name.toLowerCase()))) continue; const m = x.componentId ? null : identify(x.name, parts); s.addOwned({ ...blankOwned(x.name), ...(x.quantity ? { quantity: x.quantity } : {}), ...(x.componentId ? { componentId: x.componentId } : m?.kind === 'exact' ? { componentId: m.part.id } : m?.kind === 'which' ? { family: m.family.id } : {}) }); put.push(x.name); }
        this.reply(id, '', [{ t: 'say', text: put.length ? `Written down: ${put.join(', ')}. How many there are, and in what state, can be entered in the list.` : 'All of that is on your list already.' }, { t: 'do', buttons: [{ label: 'Open your parts', do: { act: 'open', place: 'owned' } }] }]); return; }
      case 'remember': { const p = need(); this.memory.add(p.id, { kind: a.kind, text: a.text }); this.reply(id, '', [{ t: 'say', text: 'Kept for this project.' }, { t: 'do', buttons: [{ label: 'See what is remembered', do: { act: 'say', text: 'What do you remember?' } }] }]); return; }
      default: throw new UserError('This button works in the window only.');
    }
  }
}
