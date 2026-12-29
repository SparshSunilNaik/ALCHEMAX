// Decides what each engineer does. Work comes only from recorded events. Everything else is marked as pastime.
// This file draws nothing, starts no timers and knows no screen positions, so it can be tested on its own.
import { newsOf, whoAsked } from '../../core/crew.ts';
import { ENGINEER_IDS, TASK_KINDS, type EngineerId, type LabEvent, type TaskKind } from '../../core/events.ts';

export type Mood = 'idle' | 'walk' | 'wait' | 'work' | 'success' | 'fail' | 'cancelled';
/** What an engineer does for fun. None of these may look like engineering work. */
export type Act = 'none' | 'sit' | 'wave' | 'stretch' | 'look';
export type Phase = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export interface Job { taskId: string; kind: TaskKind; project: string | null; title: string; phase: Phase; summary: string; /** The provider that asked for it. */ by?: string | null }
/** A place to stand, for example "part:U1", "tool:power" or "edge:3". */
export type Spot = string;
export interface Point { x: number; y: number }
/** The view tells the director which places exist right now. */
export interface Stage { at: (s: Spot) => Point | null; home: (id: EngineerId) => Spot[]; work: (id: EngineerId, j: Job) => Spot[]; seat: (s: Spot) => boolean }
export interface Actor { id: EngineerId; spot: Spot; x: number; y: number; from: Point | null; k: number; ms: number; mood: Mood; act: Act; actLeft: number; face: 1 | -1; job: Job | null; /** A recorded event the engineer reacts to for a moment. Never made up here. */ news: string; newsLeft: number; queue: Job[]; skipped: number; since: number; calm: number }

/** Recorded events that are not jobs, and who takes note of them. Anything not listed here is ignored. */
type News = [EngineerId, string, /** The part to walk to, when the event names one. */ string?];
const some = (n: unknown, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const NEWS: Partial<Record<LabEvent['type'], (p: Record<string, unknown>) => News[]>> = {
  'measurement.recorded': () => [['probe', 'a reading was written down']], 'proposal.created': (p) => { const k = Array.isArray(p.kinds) ? p.kinds.map(String) : []; const has = (x: string) => k.includes(x); /* Who takes note comes from what the items are, and never from the title. */ return [['scout', 'a proposal is waiting for you'], ...(has('mech.do') ? [['bolt', 'a mechanical change is waiting for you'] as News] : has('fab.do') || has('step.add') ? [['bolt', 'a plan for the build is waiting for you'] as News] : []), ...(has('lab.do') ? [['probe', 'a test plan is waiting for you'] as News] : []), ...(has('firmware.file') || has('firmware.setup') ? [['chip', has('firmware.file') ? 'a program is waiting for you' : 'a setup for the firmware is waiting for you'] as News] : []), ...(has('connection.add') && has('connection.remove') ? [['flux', 'a moved wire is waiting for you'] as News] : has('connection.add') || has('connection.remove') ? [['flux', 'a change of the wiring is waiting for you'] as News] : [])]; },
  'bench.work': (p) => (p.what === 'solid' ? [['bolt', 'a solid was computed']] : p.what === 'bom' ? [['bolt', 'the bill of materials was written out']] : p.what === 'program' ? [['chip', `a program of ${some(p.n ?? 0, 'file')} was written for review`]] : p.what === 'telemetry' ? [['probe', p.synthetic ? 'a session of made-up data was recorded' : 'a telemetry session was recorded']] : []), 'proposal.decided': () => [['flux', 'your decision is recorded']], 'serial.opened': () => [['chip', 'a port is being read']], 'project.verified': (p) => [['probe', p.damaged ? 'a stored file has changed' : 'all files are intact']],
  'assembly.step': (p) => (p.action === 'done' ? [['bolt', 'you finished a step']] : p.action === 'failed' ? [['bolt', 'a step went wrong']] : []),
  'mcp.call': (p) => newsOf(String(p.tool), p.ok === true, p.provider),
  'session.state': (p) => { const w = whoAsked(p.provider); const t = p.left ? `${w} has left before the end` : ({ active: `${w} works on a task`, asking: `${w} has a question for you`, done: `${w} handed in a result`, failed: `${w} could not do its task` } as Record<string, string>)[String(p.state)]; return t ? [['scout', t]] : []; },
  'finding.state': (p) => [['scout', p.state === 'waiting' ? 'a quote to check' : p.state === 'found' ? 'the words are in the source' : p.state === 'missing' ? 'the words are not in the source' : 'the source did not open']],
  'research.document': (p) => [['scout', !p.facts ? 'no specification in this document' : p.missing ? `${some(p.facts, 'statement')} to check, ${p.missing} still missing` : `${some(p.facts, 'statement')} to check`]],
  'part.saved': (p) => [['scout', p.missing ? `saved, ${some(p.missing, 'value')} still unknown` : 'saved in your library']], 'owned.changed': (p) => (p.action === 'added' || p.action === 'imported' ? [['scout', 'your list of parts has grown']] : []),
  // Volt and Probe are not listed here: after a replacement they run real jobs, and those are shown as jobs.
  'part.replaced': (p) => { const at = String(p.ref); const f = Array.isArray(p.touches) ? p.touches : []; const lost = Number(p.wires) - Number(p.kept); return [['bolt', f.includes('size') ? 'the size is different now' : 'a new part is in place', at], ...(p.wires ? [['flux', lost ? `${some(lost, 'wire')} to plan again` : 'every wire found its pin', at] as News] : []), ...(f.includes('firmware') ? [['chip', 'the firmware was made for the old part'] as News] : [])]; },
  'wiring.changed': (p) => [['flux', `${some(Number(p.added) + Number(p.removed), 'connection')} changed`]], 'component.added': (p) => [['bolt', 'a new part is in the design', String(p.ref)]], 'firmware.files.changed': () => [['chip', 'a firmware file was changed']], 'validation.warning': (p) => [['probe', p.errors ? `${some(p.errors, 'error')} on record` : `no error, ${p.unknowns} unknown`]],
};
export const QUEUE_LIMIT = 3;
const STROLL = 62; const HURRY = 210; const MIN_WORK = 900; const HOLD: Record<string, number> = { success: 2400, fail: 3400, cancelled: 1500 };
export const EMPTY: Stage = { at: () => ({ x: 0, y: 0 }), home: () => ['none'], work: () => ['none'], seat: () => false };

export class Director {
  actors: Actor[]; seq: number; now = 0; reduced: boolean; quiet: boolean; stage: Stage = EMPTY; private rand: () => number; private placed = false;
  constructor(o: { seq?: number; reduced?: boolean; quiet?: boolean; rand?: () => number } = {}) {
    this.seq = o.seq ?? 0; this.reduced = !!o.reduced; this.quiet = !!o.quiet; this.rand = o.rand ?? Math.random;
    this.actors = ENGINEER_IDS.map((id) => ({ id, spot: 'none', x: 0, y: 0, from: null, k: 0, ms: 0, mood: 'idle', act: 'none', actLeft: 0, face: 1, job: null, news: '', newsLeft: 0, queue: [], skipped: 0, since: 0, calm: this.pause() }));
  }
  private pause() { return 3500 + this.rand() * 9000; }
  actor(id: EngineerId) { return this.actors.find((a) => a.id === id)!; }

  /** Another project, perspective or window size. Everyone whose place is gone walks to a new one. */
  setStage(s: Stage) {
    this.stage = s; const first = !this.placed; this.placed = true;
    for (const a of this.actors) {
      const fits = (a.job && !first ? s.work(a.id, a.job) : s.home(a.id)).includes(a.spot) && s.at(a.spot);
      if (!fits || first) { const to = this.free(a, a.job ? s.work(a.id, a.job) : s.home(a.id)); if (first) { a.spot = to; a.from = null; a.act = s.seat(to) ? 'sit' : 'none'; } else this.send(a, to); }
      this.settle(a);
    }
  }
  /** Work that was already open when the page loaded. */
  adopt(tasks: { id: string; kind: string; title: string; status: string; engineer: string; projectId?: string | null; provider?: string | null }[]) { for (const t of tasks) if ((t.status === 'queued' || t.status === 'running') && t.kind in TASK_KINDS) this.push(t.engineer as EngineerId, { taskId: t.id, kind: t.kind as TaskKind, project: t.projectId ?? null, title: t.title, phase: t.status, summary: '', by: t.provider ?? null }); }
  /** Feeds one event. Returns false for anything already seen, so a reconnect cannot replay an animation. */
  feed(e: LabEvent): boolean {
    if (e.seq <= this.seq) return false;
    this.seq = e.seq;
    if (!e.type.startsWith('task.')) { for (const [id, says, part] of NEWS[e.type]?.(e.payload as Record<string, unknown>) ?? []) { const a = this.actor(id); if (a.job || a.queue.length) continue; a.news = says; a.newsLeft = part ? 4200 : 3200; if (part && !this.reduced && !this.quiet) { const to = this.free(a, [`part:${part}`, `part:${part}:2`]); if (this.stage.at(to)) { this.send(a, to); a.calm = 9000; } } } return true; }
    const p = e.payload as { taskId: string; kind: TaskKind; engineer: EngineerId; title: string; summary?: string; by?: string }; const phase = e.type.slice(5) as Phase;
    if (!(p.kind in TASK_KINDS)) return true;
    const a = this.actor(p.engineer); const known = a.job?.taskId === p.taskId ? a.job : a.queue.find((j) => j.taskId === p.taskId);
    if (known) { known.phase = phase; known.summary = p.summary ?? ''; } else this.push(p.engineer, { taskId: p.taskId, kind: p.kind, project: e.projectId, title: p.title, phase, summary: p.summary ?? '', by: p.by ?? null });
    return true;
  }
  /** The owner picked a part. Somebody who knows such parts comes over to look. This is a pastime and is marked as one. */
  visit(who: EngineerId[], part: string) { if (this.reduced || this.quiet) return; const spots = [`part:${part}`, `part:${part}:2`]; if (this.actors.some((a) => spots.includes(a.spot))) return; const a = who.map((id) => this.actor(id)).find((x) => !x.job && !x.from && !x.queue.length); const to = a && this.free(a, spots); if (!a || !to || !this.stage.at(to)) return; this.send(a, to); a.calm = 9000; }
  private push(id: EngineerId, j: Job) {
    const a = this.actor(id); a.queue.push(j);
    // Finished jobs that would only pile up are dropped first. Open work is never hidden.
    while (a.queue.length > QUEUE_LIMIT) { const i = a.queue.findIndex((x) => !['queued', 'running'].includes(x.phase)); a.queue.splice(i < 0 ? 0 : i, 1); a.skipped++; }
  }
  private free(a: Actor, list: Spot[]): Spot { const open = list.filter((s) => this.stage.at(s)); const taken = new Set(this.actors.filter((o) => o !== a).map((o) => o.spot)); return open.find((s) => !taken.has(s)) ?? open[0] ?? 'none'; }
  private send(a: Actor, to: Spot) {
    const t = this.stage.at(to); a.act = 'none'; if (to === a.spot && !a.from) return;
    a.spot = to; if (this.reduced || !t) { a.from = null; return; }
    a.from = { x: a.x, y: a.y }; a.k = 0; a.ms = Math.min(2600, Math.max(260, (Math.hypot(t.x - a.x, t.y - a.y) / (a.job ? HURRY : STROLL)) * 1000)); if (Math.abs(t.x - a.x) > 2) a.face = t.x > a.x ? 1 : -1; a.mood = 'walk';
  }
  /** Works out where the engineer is on the screen right now. */
  private settle(a: Actor) { const t = this.stage.at(a.spot); if (!t) return; if (a.from) { a.x = a.from.x + (t.x - a.from.x) * a.k; a.y = a.from.y + (t.y - a.from.y) * a.k; } else { a.x = t.x; a.y = t.y; } }
  private set(a: Actor, m: Mood) { if (a.mood !== m) { a.mood = m; a.since = this.now; } }

  step(dt: number) {
    this.now += dt;
    for (const a of this.actors) { this.think(a, dt); this.settle(a); }
  }
  private think(a: Actor, dt: number) {
    if (a.from) { a.k = Math.min(1, a.k + dt / a.ms); if (a.k < 1) return; a.from = null; a.mood = 'idle'; a.since = this.now; if (!a.job && this.stage.seat(a.spot)) a.act = 'sit'; }
    // The place is gone, for example because the table was turned: walk to another one.
    if (!a.from && !this.stage.at(a.spot)) { const to = this.free(a, a.job ? this.stage.work(a.id, a.job) : this.stage.home(a.id)); if (to !== a.spot && this.stage.at(to)) { this.send(a, to); if (a.from) return; } }
    if (!a.job && a.queue.length) { a.job = a.queue.shift()!; a.act = 'none'; a.since = this.now; this.send(a, this.free(a, this.stage.work(a.id, a.job))); if (a.from) return; }
    if (a.newsLeft > 0) { a.newsLeft -= dt; if (a.newsLeft <= 0 || a.job) { a.news = ''; a.newsLeft = 0; } }
    const j = a.job; const t = this.now - a.since;
    if (j) {
      if (j.phase === 'queued') this.set(a, 'wait');
      else if (j.phase === 'running') this.set(a, 'work');
      else if (a.mood === 'success' || a.mood === 'fail' || a.mood === 'cancelled') { if (t > HOLD[a.mood]!) { a.job = null; this.set(a, 'idle'); a.calm = 1200; } }
      // Very fast jobs still get a short look at the bench. The outcome shown is always the recorded one.
      else if (a.mood !== 'work' && !this.reduced && j.phase !== 'cancelled') this.set(a, 'work');
      else if (a.mood === 'work' && t < MIN_WORK && !this.reduced) { /* keep working */ }
      else this.set(a, j.phase === 'succeeded' ? 'success' : j.phase === 'failed' ? 'fail' : 'cancelled');
      return;
    }
    this.set(a, 'idle');
    const homes = this.stage.home(a.id);
    if (this.reduced || this.quiet) { a.act = this.stage.seat(a.spot) ? 'sit' : 'none'; if (!homes.includes(a.spot)) this.send(a, this.free(a, homes)); return; }
    if (a.act !== 'none' && a.act !== 'sit') { a.actLeft -= dt; if (a.actLeft <= 0) a.act = this.stage.seat(a.spot) ? 'sit' : 'none'; }
    a.calm -= dt; if (a.calm > 0) return; a.calm = this.pause();
    if (!homes.includes(a.spot)) { this.send(a, this.free(a, homes)); return; }
    const r = this.rand(); const taken = new Set(this.actors.filter((o) => o !== a).map((o) => o.spot)); const other = homes.filter((s) => s !== a.spot && !taken.has(s) && this.stage.at(s));
    if (r < 0.5 && other.length) { this.send(a, other[Math.floor(this.rand() * other.length) % other.length]!); return; }
    const friend = this.actors.find((o) => o !== a && !o.job && !o.from && Math.hypot(o.x - a.x, o.y - a.y) < 190); 
    if (friend && r < 0.78) { a.face = friend.x > a.x ? 1 : -1; a.act = 'wave'; a.actLeft = 1500; if (friend.act === 'none' || friend.act === 'sit') { friend.face = a.x > friend.x ? 1 : -1; friend.act = 'wave'; friend.actLeft = 2100; } } else { a.act = r > 0.9 ? 'stretch' : 'look'; a.actLeft = 1800; }
  }
  /** True while something on the screen moves. When false, no frames are needed until `rest` has passed. */
  get moving() { return this.actors.some((a) => a.from || a.queue.length || a.job || a.news || (a.act !== 'none' && a.act !== 'sit')); }
  get rest() { return this.reduced || this.quiet ? Infinity : Math.max(60, Math.min(...this.actors.map((a) => a.calm))); }
}
