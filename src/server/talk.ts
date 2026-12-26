// Answers a message: read it, find out what it refers to, plan, run the plan, and keep what came out.
// Words never change a design. They lead to a proposal or a button, and the owner decides with that.
import { isDeepStrictEqual } from 'node:util';
import type { Intent } from '../core/intent.ts';
import { fulfilled, Planner, type Got, type Planned } from '../core/planner.ts';
import { refer, type Said } from '../core/refer.ts';
import { FAMILIES } from '../core/catalog.ts';
import type { ProjectDoc } from '../core/project.ts';
import { MEMORY_KINDS, memoryKind, reminders, type Act, type Block } from '../core/talk.ts';
import type { PlanInput } from '../core/plan.ts';
import { blankOwned, identify } from '../core/owned.ts';
import { Drafts } from './drafts.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { Memory } from './memory.ts';
import type { Minds } from './minds.ts';
import type { Orchestrator, RunRow } from './orchestrator.ts';
import type { Desk } from './research/desk.ts';
import { LIMITS, Threads, type Message, type ThreadRow } from './threads.ts';
import { worldOf } from './world.ts';

/** Sent to open windows only. It is not stored with the events of a project. */
export type TalkNews = { thread: string } & ({ is: 'reading' } | { is: 'message'; message: Message } | { is: 'run'; run: RunRow } | { is: 'idle' } | { is: 'gone' });
export interface ThreadView { thread: ThreadRow; messages: Message[]; runs: RunRow[]; busy: boolean }
const LOOKS = new Set(['power', 'connections', 'dimensions']);

export class Talk {
  readonly threads: Threads; readonly drafts: Drafts; readonly memory: Memory; private e: Engine; private minds: Minds; private orch: Orchestrator; private desk: Desk; private live = new Map<string, { stop: AbortController; done: Promise<void> }>(); private heard = new Set<(n: TalkNews) => void>();
  constructor(e: Engine, minds: Minds, orch: Orchestrator, desk: Desk) { this.e = e; this.minds = minds; this.orch = orch; this.desk = desk; this.threads = new Threads(e.store.db); this.drafts = new Drafts(e); this.memory = new Memory(e); }
  on(f: (n: TalkNews) => void) { this.heard.add(f); return () => { this.heard.delete(f); }; }
  private tell(n: TalkNews) { for (const f of this.heard) try { f(n); } catch { /* somebody listening must not stop the work */ } }
  view(id: string): ThreadView { return { thread: this.threads.get(id), messages: this.threads.messages(id), runs: this.orch.forThread(id, LIMITS.messages), busy: this.live.has(id) }; }
  create(projectId: string | null) { const p = projectId ? this.e.store.project(projectId).id : null; const last = this.threads.list(p)[0]; return last && !last.messages ? last : this.threads.create(p); }
  async cancel(id: string) { const l = this.live.get(id); l?.stop.abort(); await l?.done; return this.view(id); }
  async clear(id: string) { await this.cancel(id); this.threads.clear(id); this.tell({ thread: id, is: 'gone' }); }
  async remove(id: string) { await this.cancel(id); this.threads.remove(id); this.tell({ thread: id, is: 'gone' }); }
  /** Waits until nothing is worked on. For tests and for closing. */
  async rest() { await Promise.all([...this.live.values()].map((l) => l.done)); }
  close() { for (const l of this.live.values()) l.stop.abort(); }

  /** Takes a message in and answers in the background. */
  send(id: string, text: string, selected: string | null, /** The words came from a button. Names in them can stem from an imported project, so nothing is remembered from them without asking. */ pressed = false): Message {
    this.free(id); const said = text.trim(); if (!said) throw new UserError('Write something first.'); if (said.length > LIMITS.text) throw new UserError(`Keep it under ${LIMITS.text} characters.`);
    const t = this.threads.get(id); const m = this.threads.add(id, { role: 'owner', text: said, docVersion: t.projectId ? this.e.store.project(t.projectId).version : null }); this.tell({ thread: id, is: 'message', message: m }); this.begin(id, (signal) => this.answer(id, said, selected, signal, pressed)); return m;
  }
  /** A button of an answer. Only what that answer offered can be pressed. */
  press(id: string, messageId: string, act: Act): Message {
    this.free(id); const m = this.threads.message(id, messageId); const b = m.blocks.flatMap((x) => (x.t === 'do' ? x.buttons : [])).find((x) => isDeepStrictEqual(x.do, act)); if (m.role !== 'lab' || !b) throw new UserError('This answer does not offer that.', 409);
    const own = this.threads.add(id, { role: 'owner', text: b.label }); this.tell({ thread: id, is: 'message', message: own }); this.begin(id, (signal) => this.act(id, act, signal)); return own;
  }
  private free(id: string) { this.threads.get(id); if (this.live.has(id)) throw new UserError('The last request is still being worked on. Wait for it or cancel it.', 409); }
  private begin(id: string, work: (s: AbortSignal) => Promise<void>) {
    const stop = new AbortController(); const done = (async () => { await Promise.resolve(); try { await work(stop.signal); } catch (err) { if (!(err instanceof UserError)) console.error(err); this.reply(id, '', [{ t: 'say', text: stop.signal.aborted ? 'Cancelled. Nothing was changed.' : err instanceof UserError ? err.message : 'ALCHEMAX hit an internal error with this request. Nothing was changed.' }]); } finally { this.live.delete(id); this.tell({ thread: id, is: 'idle' }); } })(); this.live.set(id, { stop, done });
  }
  private reply(id: string, text: string, blocks: Block[], runId: string | null = null): Message | null { if (!this.threads.has(id)) return null; const p = this.threads.get(id).projectId; const m = this.threads.add(id, { role: 'lab', text, blocks, runId, docVersion: p ? this.e.store.project(p).version : null }); this.tell({ thread: id, is: 'message', message: m }); return m; }

  /** Parts that came in with the newest accepted change. */
  private added(projectId: string | null): string[] { if (!projectId) return []; for (const p of this.e.store.proposals(projectId)) { const r = p.items.flatMap((i) => (p.decisions[i.id] === 'accepted' && (i.op.op === 'part.add' || i.op.op === 'part.replace') ? [i.op.ref] : [])); if (r.length) return r; } return []; }
  private said(id: string, projectId: string | null, selected: string | null): Said { const s = this.threads.state(id); return { selected, spoken: s.spoken, added: this.added(projectId), findings: s.findings, proposal: s.proposal, options: s.options, swap: s.swap }; }

  private async answer(id: string, text: string, selected: string | null, signal: AbortSignal, pressed = false) {
    const st = this.threads.state(id); const pending = st.pending; if (pending) this.threads.setState(id, { ...st, pending: null }); this.tell({ thread: id, is: 'reading' });
    let intents: Intent[]; let got: Got = {}; let byModel = false; const chosen = pending ? Planner.answer(text, pending.options, pending.slot, pending.got) : null;
    if (pending && chosen) { intents = [pending.intent, ...pending.rest]; got = chosen; }
    else {
      const r = await this.minds.read(text, signal); if (signal.aborted) throw new UserError('Cancelled.'); intents = r.intents; byModel = r.by === 'model';
      // A short answer to an open question belongs to that question.
      if (pending && (pending.slot === 'purpose' ? !['create', 'help', 'navigate', 'undo', 'restore'].includes(intents[0]?.kind ?? '') : !r.sure && text.split(/\s+/).length <= 8)) { const f = fulfilled(pending.intent, pending.slot, text); if (f) { intents = [f, ...pending.rest]; got = pending.got; byModel = false; } }
    }
    await this.go(id, intents.slice(0, 5), got, selected, byModel, pending && got === chosen ? pending.asked || text : text, signal, pressed);
  }
  private async go(id: string, intents: Intent[], first: Got, selected: string | null, byModel: boolean, asked: string, signal: AbortSignal, pressed = false) {
    // What waits behind a question keeps the mark, so it is set on the request itself.
    if (pressed) intents = intents.map((i) => (i.kind === 'remember' ? { ...i, yes: false } : i)); let got = first; const model = await this.minds.model();
    for (const [n, raw] of intents.entries()) {
      const { projectId } = this.threads.get(id); const said = this.said(id, projectId, selected); const drawn = this.drafts.latest(id); const w = { ...worldOf(this.e, projectId, said, model), draft: drawn && { id: drawn.id, idea: drawn.idea, board: drawn.board, also: drawn.also } };
      // A model repeats words such as "juice" as if they were parts. What this project does not know is left out where all of it can be shown instead.
      if (projectId && (raw.kind === 'remember' || raw.kind === 'recall')) { this.keep(id, projectId, raw); got = {}; continue; }
      const intent = byModel && LOOKS.has(raw.kind) ? { ...raw, about: raw.about.filter((a) => refer(a, w, said).kind !== 'none') } : raw; const p = new Planner(w, got).make(intent); got = {};
      if (p.kind === 'ask') { this.threads.setState(id, { ...this.threads.state(id), options: p.options.slice(0, 12).map(({ id: i, name }) => ({ id: i, name })), pending: { intent, rest: intents.slice(n + 1, n + 5), slot: p.slot, ask: p.ask, options: p.options.slice(0, 40), got: p.got, asked } }); this.reply(id, '', [{ t: 'ask', text: p.ask, options: p.options.slice(0, 40) }]); return; }
      const ok = await this.show(id, p, projectId, signal, undefined, { asked: intents.length === 1 ? asked : '', first: this.told(p, w) }); if (!ok) return;
    }
  }
  /** What the owner said about this project before, when it speaks of the parts that a change is about. */
  private told(p: Exclude<Planned, { kind: 'ask' }>, w: { projectId: string | null; doc: ProjectDoc | null }): Block[] {
    if (p.kind !== 'plan' || !w.projectId || !p.plan.steps.some((s) => ['change_propose', 'replacement_propose', 'towards_look', 'alternatives_look'].includes(s.tool))) return []; const look = this.e.store.lookup; const ids = [...JSON.stringify(p.plan.steps.map((s) => s.input)).matchAll(/"componentId":"([^"]+)"/g)].map((m) => m[1]!); const names = [...ids.map((x) => look(x)), ...p.refs.map((r) => look(w.doc?.parts.find((q) => q.ref === r)?.componentId))].flatMap((c) => (c ? [c.name, c.manufacturer, FAMILIES[c.family]] : [])); const l = reminders(this.memory.lines(w.projectId), names);
    return l.length ? [{ t: 'list', title: 'You told me earlier', items: l.map((x) => ({ text: x.text, note: MEMORY_KINDS[x.kind] })), note: 'These are your words. The change was not checked against them.' }] : [];
  }
  /** An explicit "remember" is stored at once. A preference that is only mentioned is offered as a button. */
  private keep(id: string, projectId: string, i: Intent) {
    if (i.kind === 'recall') { this.reply(id, '', [{ t: 'memory' }]); return; } const text = (i.text ?? '').trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 500); const kind = memoryKind(text); const need = { label: 'Make it a requirement', do: { act: 'say' as const, text: `Add a requirement: ${text}` } }; const see = { label: 'See what is remembered', do: { act: 'say' as const, text: 'What do you remember?' } };
    if (!i.yes) { this.reply(id, '', [{ t: 'say', text: 'I can keep that for this project and show it again when a change touches it. It would not count as a requirement.' }, { t: 'do', buttons: [{ label: 'Remember it', do: { act: 'remember', kind, text }, main: true }, need] }]); return; }
    this.memory.add(projectId, { kind, text }); this.reply(id, '', [{ t: 'say', text: `Kept for this project, in your words: "${text}" It is what you said, not evidence and not a requirement.` }, { t: 'do', buttons: [see, need] }]);
  }
  /** Runs a plan, or shows an answer that needs none. False means that the rest of the message is not worked on. */
  private async show(id: string, p: Exclude<Planned, { kind: 'ask' }>, projectId: string | null, signal: AbortSignal, pressed?: string, o: { asked?: string; first?: Block[] } = {}): Promise<boolean> {
    if (p.kind === 'answer') { this.note(id, p.refs, p.blocks); this.reply(id, p.says, p.go ? [...p.blocks, { t: 'go', to: p.go }] : p.blocks); return true; }
    const whole = (l: { blocks: Block[] }[]): Block[] => { const b = l.flatMap((x) => x.blocks).map((x) => (x.t === 'proposal' && o.asked ? { ...x, again: o.asked.slice(0, 2000) } : x)); return b.length ? [...(o.first ?? []), ...b] : b; };
    let m: Message | null = null; let shown = 0; const r = await this.orch.run(p.plan, { projectId, threadId: id, extra: { desk: this.desk, actor: 'owner' }, signal, ...(pressed ? { pressed } : {}), onChange: (run, done) => { if (!m) m = this.reply(id, p.says, [], run.id); /* What is finished can be read at once, while a slow search is still running. */ const b = whole(done); if (m && b.length > shown && this.threads.has(id)) { shown = b.length; m = this.threads.fill(id, m.id, b); this.tell({ thread: id, is: 'message', message: m }); } this.tell({ thread: id, is: 'run', run }); } });
    const blocks = whole(r.blocks); this.note(id, p.refs, blocks); const now = m as Message | null; if (now && this.threads.has(id)) this.tell({ thread: id, is: 'message', message: this.threads.fill(id, now.id, blocks) }); return r.run.status === 'done' || r.run.status === 'partial';
  }
  /** Remembers what was talked about, so that "it" and "that warning" have a meaning. */
  private note(id: string, refs: string[], blocks: Block[]) {
    if (!this.threads.has(id)) return; const s = this.threads.state(id); const f = blocks.flatMap((b) => (b.t === 'findings' ? b.items.map((x) => x.id) : [])); const pp = blocks.filter((b) => b.t === 'proposal').at(-1); const l = blocks.filter((b) => b.t === 'list' && b.swap).at(-1);
    this.threads.setState(id, { ...s, spoken: [...new Set([...refs, ...s.spoken])].slice(0, 12), findings: f.length ? f.slice(0, 40).map((x) => x.slice(0, 80)) : s.findings, proposal: pp?.t === 'proposal' ? pp.id : s.proposal, ...(l?.t === 'list' ? { options: l.items.flatMap((x) => (x.part ? [{ id: x.part, name: x.text.slice(0, 400) }] : [])).slice(0, 12), swap: l.swap ?? null } : {}) });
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
      case 'restore': { const p = need(); s.restoreRevision(p.id, a.revision); this.reply(id, '', [{ t: 'say', text: `The design is the one of revision ${a.revision} again. What was there before is stored as a revision of its own.` }]); return; }
      case 'web': await this.run(id, `Search outside for "${a.words}"`, [{ id: 'web', tool: 'web_look', title: 'Ask the search services', input: { words: a.words } }], projectId, signal, 'web_look'); return;
      case 'job': { const p = need(); await this.run(id, a.job === 'validate' ? 'Check the design with every rule' : 'Record the power budget', [{ id: 'job', tool: a.job === 'validate' ? 'validation_run' : 'power_budget_calculate', title: a.job === 'validate' ? 'Run every electrical rule' : 'Add up every rail', input: { project: p.id } }], p.id, signal); return; }
      case 'own': { const parts = s.parts(); const has = s.owned(); const put: string[] = []; for (const x of a.items) { if (has.some((o) => (x.componentId ? o.doc.componentId === x.componentId : o.doc.name.toLowerCase() === x.name.toLowerCase()))) continue; const m = x.componentId ? null : identify(x.name, parts); s.addOwned({ ...blankOwned(x.name), ...(x.componentId ? { componentId: x.componentId } : m?.kind === 'exact' ? { componentId: m.part.id } : m?.kind === 'which' ? { family: m.family.id } : {}) }); put.push(x.name); }
        this.reply(id, '', [{ t: 'say', text: put.length ? `Written down: ${put.join(', ')}. How many there are, and in what state, can be entered in the list.` : 'All of that is on your list already.' }, { t: 'do', buttons: [{ label: 'Open your parts', do: { act: 'open', place: 'owned' } }] }]); return; }
      case 'remember': { const p = need(); this.memory.add(p.id, { kind: a.kind, text: a.text }); this.reply(id, '', [{ t: 'say', text: 'Kept for this project.' }, { t: 'do', buttons: [{ label: 'See what is remembered', do: { act: 'say', text: 'What do you remember?' } }] }]); return; }
      default: throw new UserError('This button works in the window only.');
    }
  }
}
