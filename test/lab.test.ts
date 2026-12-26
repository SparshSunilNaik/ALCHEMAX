import { describe, expect, it } from 'vitest';
import { ENGINEER_IDS, ENGINEERS, EVENT_PAYLOADS, ROOM_IDS, TASK_KINDS, type LabEvent, type TaskKind } from '../src/core/events.ts';
import { Director, QUEUE_LIMIT } from '../src/web/lab/director.ts';
import { LAYOUT, W } from '../src/web/lab/map.ts';

let seq = 0;
const ev = (taskId: string, kind: TaskKind, phase: string, summary?: string) => ({ seq: ++seq, at: '', projectId: null, actor: 'owner', type: `task.${phase}`, payload: { taskId, kind, ...TASK_KINDS[kind], title: kind, ...(summary ? { summary } : {}) } }) as unknown as LabEvent;
const run = (d: Director, ms: number, seen?: (d: Director) => void) => { for (let t = 0; t < ms; t += 50) { d.step(50); seen?.(d); } };
const lab = (o: object = {}) => new Director({ seq, rand: () => 0.5, ...o });

describe('the pixel laboratory', () => {
  it('has six engineers and eight rooms, and every job belongs to one of each', () => { expect(ENGINEER_IDS).toHaveLength(6); expect(ROOM_IDS).toHaveLength(8); for (const t of Object.values(TASK_KINDS)) { expect(t.engineer in ENGINEERS).toBe(true); expect(t.room in LAYOUT).toBe(true); } for (const r of Object.values(LAYOUT)) expect(r.x).toBeLessThan(W); });
  it('stays calm without events', () => { const d = lab(); const moods = new Set<string>(); run(d, 60_000, () => d.actors.forEach((a) => moods.add(a.mood))); for (const m of ['work', 'success', 'fail']) expect(moods.has(m)).toBe(false); });
  it('walks to the bench, works, and celebrates only after the recorded success', () => {
    const d = lab(); const a = d.actor('volt'); d.feed(ev('t', 'validation.run', 'queued')); d.feed(ev('t', 'validation.run', 'running')); const moods: string[] = []; run(d, 30_000, () => { if (moods.at(-1) !== a.mood) moods.push(a.mood); });
    expect(a.mood).toBe('work'); expect(moods).not.toContain('success');
    d.feed(ev('t', 'validation.run', 'succeeded', 'ok')); run(d, 200); expect(a.mood).toBe('success'); run(d, 4000); expect(a.job).toBeNull(); expect(a.mood).toBe('idle');
  });
  it('shows a failure as a failure and a cancelled job as cancelled', () => { const d = lab({ reduced: true }); d.feed(ev('f', 'firmware.build', 'running')); d.feed(ev('f', 'firmware.build', 'failed', 'x')); d.step(50); expect(d.actor('chip').mood).toBe('fail'); d.feed(ev('c', 'validation.run', 'queued')); d.feed(ev('c', 'validation.run', 'cancelled')); d.step(50); expect(d.actor('volt').mood).toBe('cancelled'); });
  it('waits while the job is only queued', () => { const d = lab({ reduced: true }); d.feed(ev('q', 'validation.run', 'queued')); run(d, 5000); expect(d.actor('volt').mood).toBe('wait'); });
  it('ignores repeated and older events, as after a reconnect', () => { const d = lab(); const e = ev('t', 'validation.run', 'succeeded'); expect(d.feed(e)).toBe(true); expect(d.feed(e)).toBe(false); expect(d.feed({ ...e, seq: e.seq - 1 })).toBe(false); expect(d.actor('volt').queue).toHaveLength(1); });
  it('shows a very fast job briefly, with its true outcome', () => { const d = lab(); for (const p of ['queued', 'running', 'failed']) d.feed(ev('t', 'validation.run', p)); const moods: string[] = []; run(d, 40_000, () => { const m = d.actor('volt').mood; if (moods.at(-1) !== m) moods.push(m); }); expect(moods).toContain('fail'); expect(moods).not.toContain('success'); expect(moods.indexOf('work')).toBeLessThan(moods.indexOf('fail')); });
  it('limits the queue without hiding open work', () => { const d = lab(); for (let i = 0; i < 40; i++) { d.feed(ev(`t${i}`, 'validation.run', 'queued')); d.feed(ev(`t${i}`, 'validation.run', 'succeeded')); } const a = d.actor('volt'); expect(a.queue.length).toBeLessThanOrEqual(QUEUE_LIMIT); expect(a.skipped).toBeGreaterThan(0); d.feed(ev('open', 'validation.run', 'running')); expect(a.queue.some((j) => j.taskId === 'open')).toBe(true); });
  it('lets one engineer at a time into the lift and strands nobody', () => { const d = lab(); const kinds = Object.keys(TASK_KINDS) as TaskKind[]; for (const k of kinds) { d.feed(ev(`k-${k}`, k, 'queued')); d.feed(ev(`k-${k}`, k, 'succeeded')); } let most = 0; run(d, 240_000, () => { most = Math.max(most, d.actors.filter((a) => a.mood === 'ride').length); for (const a of d.actors) { expect(a.x).toBeGreaterThanOrEqual(0); expect(a.x).toBeLessThanOrEqual(W); } }); expect(most).toBeLessThanOrEqual(1); expect(d.actors.every((a) => a.queue.length === 0 && !a.job)).toBe(true); });
  it('does not walk when motion is reduced', () => { const d = lab({ reduced: true }); d.feed(ev('t', 'validation.run', 'running')); const moods = new Set<string>(); run(d, 10_000, () => moods.add(d.actor('volt').mood)); expect(moods.has('walk') || moods.has('ride')).toBe(false); expect(d.actor('volt').mood).toBe('work'); });
  it('picks up work that was open when the page loaded', () => { const d = lab({ reduced: true }); d.adopt([{ id: 'x', kind: 'firmware.build', title: 'b', status: 'running', engineer: 'chip', room: 'embedded' }, { id: 'y', kind: 'firmware.build', title: 'b', status: 'succeeded', engineer: 'chip', room: 'embedded' }]); d.step(50); expect(d.actor('chip').mood).toBe('work'); expect(d.actor('chip').queue).toHaveLength(0); });
  it('has a strict shape for every event', () => { for (const s of Object.values(EVENT_PAYLOADS)) expect(s.safeParse({ nonsense: 1 }).success).toBe(false); });
});
