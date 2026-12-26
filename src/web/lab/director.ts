// Decides what each engineer does. Input is recorded events only. This file has no drawing and no timers, so it can be tested.
import { ENGINEERS, ENGINEER_IDS, TASK_KINDS, type EngineerId, type LabEvent, type RoomId, type TaskKind } from '../../core/events.ts';
import { LAYOUT, LIFT_X } from './map.ts';

export type Mood = 'idle' | 'walk' | 'ride' | 'wait' | 'work' | 'success' | 'fail' | 'cancelled';
export type Phase = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export interface Job { taskId: string; kind: TaskKind; room: RoomId; title: string; phase: Phase; summary: string }
export interface Actor { id: EngineerId; x: number; y: number; storey: 0 | 1; mood: Mood; face: 1 | -1; job: Job | null; queue: Job[]; skipped: number; goal: { storey: 0 | 1; x: number } | null; since: number; calm: number }

export const QUEUE_LIMIT = 3;
const SPEED = 46; const LIFT_SPEED = 70; const MIN_WORK = 900; const HOLD: Record<string, number> = { success: 2200, fail: 3200, cancelled: 1500 };
const HOME_SPOT: Record<EngineerId, number> = { chip: 0, volt: 0, flux: 1, bolt: 0, scout: 0, probe: 0 };

export class Director {
  actors: Actor[]; seq: number; lift: 0 | 1 = 1; liftY = 1; reduced: boolean; now = 0; private rand: () => number;
  constructor(o: { seq?: number; reduced?: boolean; rand?: () => number } = {}) {
    this.seq = o.seq ?? 0; this.reduced = !!o.reduced; this.rand = o.rand ?? Math.random;
    this.actors = ENGINEER_IDS.map((id) => { const r = LAYOUT[ENGINEERS[id].home as RoomId]; return { id, x: r.x + r.stations[HOME_SPOT[id]]!, y: r.storey, storey: r.storey, mood: 'idle', face: 1, job: null, queue: [], skipped: 0, goal: null, since: 0, calm: 3000 + this.rand() * 9000 }; });
  }
  actor(id: EngineerId) { return this.actors.find((a) => a.id === id)!; }
  /** Work that was already open when the page loaded. */
  adopt(tasks: { id: string; kind: string; title: string; status: string; engineer: string; room: string }[]) { for (const t of tasks) if (t.status === 'queued' || t.status === 'running') this.push(t.engineer as EngineerId, { taskId: t.id, kind: t.kind as TaskKind, room: t.room as RoomId, title: t.title, phase: t.status, summary: '' }); }
  /** Feeds one event. Returns false for anything already seen, so a reconnect cannot replay an animation. */
  feed(e: LabEvent): boolean {
    if (e.seq <= this.seq) return false;
    this.seq = e.seq;
    if (!e.type.startsWith('task.')) return true;
    const p = e.payload as { taskId: string; kind: TaskKind; engineer: EngineerId; room: RoomId; title: string; summary?: string }; const phase = e.type.slice(5) as Phase;
    if (!(p.kind in TASK_KINDS)) return true;
    const a = this.actor(p.engineer); const known = a.job?.taskId === p.taskId ? a.job : a.queue.find((j) => j.taskId === p.taskId);
    if (known) { known.phase = phase; known.summary = p.summary ?? ''; } else this.push(p.engineer, { taskId: p.taskId, kind: p.kind, room: p.room, title: p.title, phase, summary: p.summary ?? '' });
    return true;
  }
  private push(id: EngineerId, j: Job) {
    const a = this.actor(id); a.queue.push(j);
    // Finished jobs that would only pile up are dropped first. Open work is never hidden.
    while (a.queue.length > QUEUE_LIMIT) { const i = a.queue.findIndex((x) => !['queued', 'running'].includes(x.phase)); a.queue.splice(i < 0 ? 0 : i, 1); a.skipped++; }
  }
  private go(a: Actor, storey: 0 | 1, x: number) { a.goal = { storey, x }; if (this.reduced) { a.storey = storey; a.y = storey; a.x = x; a.goal = null; } else a.mood = 'walk'; }
  private spot(a: Actor, room: RoomId) { const r = LAYOUT[room]; const taken = this.actors.filter((o) => o !== a).map((o) => o.goal ?? { storey: o.storey, x: o.x }); return { storey: r.storey, x: r.x + (r.stations.find((s) => !taken.some((t) => t.storey === r.storey && Math.abs(t.x - (r.x + s)) < 14)) ?? r.stations[0]!) }; }
  private set(a: Actor, m: Mood) { if (a.mood !== m) { a.mood = m; a.since = this.now; } }

  step(dt: number) {
    this.now += dt; const riding = this.actors.find((a) => a.mood === 'ride');
    for (const a of this.actors) {
      if (a.goal) { this.walk(a, dt, riding); continue; }
      if (!a.job && a.queue.length) { a.job = a.queue.shift()!; const s = this.spot(a, a.job.room); if (Math.abs(s.x - a.x) > 2 || s.storey !== a.storey) { this.go(a, s.storey, s.x); if (a.goal) continue; } a.since = this.now; }
      const j = a.job; const t = this.now - a.since;
      if (j) {
        if (j.phase === 'queued') this.set(a, 'wait');
        else if (j.phase === 'running') this.set(a, 'work');
        else if (a.mood === 'success' || a.mood === 'fail' || a.mood === 'cancelled') { if (t > HOLD[a.mood]!) { a.job = null; this.set(a, 'idle'); a.calm = 5000 + this.rand() * 5000; } }
        // Very fast jobs still get a short look at the bench. The outcome shown is always the recorded one.
        else if (a.mood !== 'work' && !this.reduced && j.phase !== 'cancelled') this.set(a, 'work');
        else if (a.mood === 'work' && t < MIN_WORK && !this.reduced) { /* keep working */ }
        else this.set(a, j.phase === 'succeeded' ? 'success' : j.phase === 'failed' ? 'fail' : 'cancelled');
        continue;
      }
      this.set(a, 'idle');
      if (this.reduced) continue;
      a.calm -= dt;
      if (a.calm <= 0) { a.calm = 6000 + this.rand() * 12000; const home = ENGINEERS[a.id].home as RoomId; const r = LAYOUT[home]; const at = a.storey === r.storey && a.x >= r.x && a.x <= r.x + 164; if (!at) { const s = this.spot(a, home); this.go(a, s.storey, s.x); } else this.go(a, r.storey, r.x + 20 + this.rand() * 124); }
    }
    if (!this.actors.some((a) => a.mood === 'ride')) this.liftY += Math.sign(this.lift - this.liftY) * Math.min(Math.abs(this.lift - this.liftY), (dt / 1000) * 0.8);
  }
  private walk(a: Actor, dt: number, riding: Actor | undefined) {
    const g = a.goal!; const target = a.storey === g.storey ? g.x : LIFT_X; const d = target - a.x; const stepPx = (SPEED * dt * (a.job ? 1.7 : 1)) / 1000;
    if (a.mood === 'ride') { const dir = Math.sign(g.storey - a.y); a.y += dir * ((LIFT_SPEED / 118) * dt) / 1000; this.liftY = a.y; if ((dir > 0 && a.y >= g.storey) || (dir < 0 && a.y <= g.storey) || dir === 0) { a.y = g.storey; a.storey = g.storey; this.lift = g.storey; this.liftY = g.storey; a.mood = 'walk'; } return; }
    if (Math.abs(d) > stepPx) { a.face = d > 0 ? 1 : -1; a.x += Math.sign(d) * stepPx; a.mood = 'walk'; return; }
    a.x = target;
    if (a.storey === g.storey) { a.goal = null; a.mood = 'idle'; a.since = this.now; a.face = 1; return; }
    // One rider at a time; the others wait at the doors.
    if (riding && riding !== a) { a.mood = 'wait'; return; }
    if (this.actors.some((o) => o !== a && o.mood === 'ride')) { a.mood = 'wait'; return; }
    if (Math.abs(this.liftY - a.storey) > 0.02) { this.lift = a.storey; a.mood = 'wait'; return; }
    a.mood = 'ride';
  }
}
