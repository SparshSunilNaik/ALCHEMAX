// The bench of the running program: telemetry sessions kept beside a project, the virtual device, and what was heard on a port. It opens nothing and sends nothing.
import { existsSync, readdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { convert, UNITS } from '../core/measure.ts';
import { duration, ingest, mayBecomeReading, MAX_SAMPLES, Session, stats, TELEMETRY_ORIGINS, VIRTUAL_KINDS, virtualText, type VirtualKind } from '../core/telemetry.ts';
import type { Engine } from './engine.ts';
import { inside, readInside, UserError, writeInside } from './files.ts';
import { SerialMonitor, throughMonitor, type SerialLine } from './serial.ts';

const DIR = 'lab/sessions'; const MAX_SESSIONS = 200; const Sid = z.string().regex(/^tel-[0-9a-f]{12}$/, 'That session does not exist');
export const NewSession = z.discriminatedUnion('from', [
  z.object({ from: z.literal('virtual'), kind: z.enum(Object.keys(VIRTUAL_KINDS) as [VirtualKind, ...VirtualKind[]]), seed: z.number().int().min(0).max(0xffffffff).default(1), samples: z.number().int().min(2).max(2000).default(120), periodMs: z.number().int().min(10).max(60_000).default(1000), name: z.string().trim().max(200).default('') }).strict(),
  z.object({ from: z.literal('serial'), name: z.string().trim().max(200).default('') }).strict(),
  z.object({ from: z.literal('text'), text: z.string().min(1).max(2_000_000), periodMs: z.number().int().min(1).max(3_600_000).default(1000), name: z.string().trim().max(200).default('') }).strict(),
]);
export type SessionCard = Omit<Session, 'samples'> & { n: number; ms: number; label: string; says: string; stats: ReturnType<typeof stats> };
/** A fixed moment for made-up lines, so that the same seed gives the same session. It is long past on purpose. */
const VIRTUAL_START = Date.UTC(2000, 0, 1);

export class Bench {
  private e: Engine; private monitor: () => SerialMonitor | null;
  constructor(e: Engine, monitor: () => SerialMonitor | null = () => SerialMonitor.live) { this.e = e; this.monitor = monitor; }
  private dir(projectId: string) { const p = this.e.store.project(projectId); return { p, root: this.e.store.projectDir(p) }; }
  private card(s: Session): SessionCard { const { samples, ...rest } = s; return { ...rest, n: samples.length, ms: duration(s), label: TELEMETRY_ORIGINS[s.origin].label, says: TELEMETRY_ORIGINS[s.origin].says, stats: stats(s) }; }
  private ids(root: string): string[] { const d = inside(root, DIR); return existsSync(d) ? readdirSync(d).filter((f) => /^tel-[0-9a-f]{12}\.json$/.test(f)).map((f) => f.slice(0, -5)).sort() : []; }
  get(projectId: string, sid: string): Session { const { root } = this.dir(projectId); const id = Sid.safeParse(sid); if (!id.success || !this.ids(root).includes(id.data)) throw new UserError('That session does not exist', 404); const v = Session.safeParse(JSON.parse(readInside(root, `${DIR}/${id.data}.json`).toString('utf8'))); if (!v.success) throw new UserError('That session cannot be read any more'); return v.data; }
  list(projectId: string): SessionCard[] { const { root } = this.dir(projectId); return this.ids(root).flatMap((id) => { try { return [this.card(this.get(projectId, id))]; } catch { return []; } }).sort((a, b) => (a.started < b.started ? 1 : -1)); }
  private put(root: string, s: Session) { const v = Session.safeParse(s); if (!v.success) throw new UserError(v.error.issues[0]!.message); writeInside(root, `${DIR}/${s.id}.json`, JSON.stringify(v.data)); return v.data; }
  /** Makes a session from the virtual device, from what the monitor heard, or from text of the owner. Where it came from is decided here and cannot be chosen by the caller. */
  make(projectId: string, raw: unknown): SessionCard {
    const v = NewSession.safeParse(raw); if (!v.success) throw new UserError(v.error.issues[0]!.message); const b = v.data; const { p, root } = this.dir(projectId); if (this.ids(root).length >= MAX_SESSIONS) throw new UserError(`There are ${MAX_SESSIONS} sessions already. Export the ones you need and remove some.`);
    let lines: SerialLine[]; let origin: Session['origin']; let source: string; let name = b.name;
    if (b.from === 'virtual') { lines = throughMonitor(virtualText(b.kind, b.seed, b.samples), VIRTUAL_START, b.periodMs); origin = 'synthetic'; source = `Virtual device "${b.kind}", seed ${b.seed}. No hardware.`; name ||= `Synthetic: ${VIRTUAL_KINDS[b.kind]}`; }
    else if (b.from === 'serial') { const h = this.monitor()?.heard(); if (!h?.port || !h.lines.length) throw new UserError('Nothing was heard on a port yet. Open one under Serial port first.'); lines = h.lines; /* A port in a test folder is no board. */ origin = h.test ? 'synthetic' : 'recorded'; source = `${h.port} at ${h.baud} baud${h.test ? ', a virtual test port' : ''}`; name ||= `Heard on ${h.port}`; }
    else { const t = b.text.split(/\r?\n/).filter((x) => x.trim()).slice(0, MAX_SAMPLES + 1000); /* A saved log starts every line with the time it arrived. */ const stamped = t.every((x) => /^\d{4}-\d\d-\d\dT[\d:.]+Z\t/.test(x)); lines = stamped ? t.map((x, i) => ({ n: i + 1, at: x.slice(0, x.indexOf('\t')), text: x.slice(x.indexOf('\t') + 1) })) : throughMonitor(t, Date.now(), b.periodMs); origin = 'supplied'; source = stamped ? 'A saved serial log that you gave' : `Text that you gave, counted as one line every ${b.periodMs} ms`; name ||= 'Lines you supplied'; }
    const got = ingest(lines); if (!got.samples.length) throw new UserError('No line names a number. A line has to look like "temp=23.4C, hum=41%".');
    const rev = this.e.store.revisions(p.id)[0]?.number ?? null; const s = this.put(root, { id: `tel-${randomBytes(6).toString('hex')}`, name: name.slice(0, 200), origin, source, revision: rev, thresholds: [], notes: [], ...got }); this.e.store.emit('bench.work', { what: 'telemetry', synthetic: origin === 'synthetic', n: got.samples.length }, { projectId: p.id }); return this.card(s);
  }
  annotate(projectId: string, sid: string, raw: unknown): SessionCard { const b = z.object({ t: z.number().finite().min(0), text: z.string().trim().min(1).max(500) }).strict().parse(raw); const s = this.get(projectId, sid); if (s.notes.length >= 200) throw new UserError('This session has 200 notes already'); s.notes.push({ id: `n${randomBytes(4).toString('hex')}`, t: Math.min(b.t, duration(s)), text: b.text }); s.notes.sort((x, y) => x.t - y.t); return this.card(this.put(this.dir(projectId).root, s)); }
  threshold(projectId: string, sid: string, raw: unknown): SessionCard { const b = z.object({ channel: z.string().max(31), lo: z.number().finite().nullable().default(null), hi: z.number().finite().nullable().default(null) }).strict().parse(raw); const s = this.get(projectId, sid); s.thresholds = s.thresholds.filter((t) => t.channel !== b.channel); if (b.lo !== null || b.hi !== null) s.thresholds.push({ id: `t${randomBytes(4).toString('hex')}`, channel: b.channel, ...(b.lo !== null ? { lo: b.lo } : {}), ...(b.hi !== null ? { hi: b.hi } : {}) }); return this.card(this.put(this.dir(projectId).root, s)); }
  /** Notes one value of a session down as a reading that waits for the owner: it becomes evidence only when they confirm it in the notebook. A synthetic session is refused here, whoever asks, so made-up numbers never reach the notebook. */
  reading(projectId: string, sid: string, raw: unknown) {
    const b = z.object({ channel: z.string().max(31), take: z.enum(['last', 'mean', 'min', 'max']).default('last'), instrument: z.string().trim().min(1).max(200), name: z.string().trim().max(200).default('') }).strict().parse(raw); const s = this.get(projectId, sid);
    if (!mayBecomeReading(s.origin)) throw new UserError('This session is synthetic. Nothing in it was measured, so it cannot become a reading.', 409);
    const c = stats(s).find((x) => x.key === b.channel); const v = c?.[b.take]; if (!c || v == null) throw new UserError('That channel has no values'); const unit = (UNITS as readonly string[]).includes(c.unit) ? c.unit : c.unit === 'C' ? '°C' : null; if (!unit || convert(1, unit, unit) === null || unit === 'text' || unit === 'pass/fail') throw new UserError(`The notebook has no unit "${c.unit || 'none'}". Record this reading by hand and say what it is.`);
    return this.e.store.recordMeasurement(projectId, { name: b.name || `${c.key}, ${b.take} of "${s.name}"`.slice(0, 200), value: Number(v.toPrecision(9)), unit, instrument: b.instrument, conditions: `${TELEMETRY_ORIGINS[s.origin].label}: ${s.source}`.slice(0, 1000), method: `Taken from ${c.n} samples of a telemetry session`, taken: s.started }, /* The program copied this number. Only the owner's own entry counts at once, so this one waits for them. */ 'system', 'imported');
  }
  /** When ports were opened and closed, from the record of events. Nothing is asked of any device. */
  history(): { at: string; what: string }[] { const of = (type: string) => this.e.store.events({ type, limit: 20 }).map((x) => { const p = x.payload as { port?: string; baud?: number; lines?: number; reason?: string }; return { at: x.at, what: type === 'serial.opened' ? `Opened ${p.port ?? 'a port'} at ${p.baud ?? '?'} baud, to listen` : `Closed ${p.port ?? 'a port'} after ${p.lines ?? 0} lines. ${p.reason ?? ''}`.trim() }; }); return [...of('serial.opened'), ...of('serial.closed')].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 30); }
}
