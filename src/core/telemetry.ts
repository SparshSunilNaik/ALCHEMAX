// Telemetry: numbers that arrive as lines of text over time. Every session says where its lines came from, and a made-up session can never pass for a recorded one.
import { z } from 'zod';

/** Where the lines of a session came from. Only "recorded" came through a port that the owner opened. */
export const TELEMETRY_ORIGINS = {
  synthetic: { label: 'Synthetic demonstration', says: 'Made up by ALCHEMAX from a seed. No device was involved, and nothing here was measured.' },
  recorded: { label: 'Recorded', says: 'Lines that arrived on a serial port that you opened. ALCHEMAX only listened.' },
  supplied: { label: 'Supplied by you', says: 'Lines from text that you gave. ALCHEMAX cannot tell where they came from.' },
} as const;
export type TelemetryOrigin = keyof typeof TELEMETRY_ORIGINS;
/** Whether a value read from such a session may be noted down as a reading for the owner to confirm. A synthetic one never may. */
export const mayBecomeReading = (o: TelemetryOrigin): boolean => o === 'recorded' || o === 'supplied';

const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/); const Key = z.string().regex(/^[A-Za-z_][\w.-]{0,30}$/); const N = z.number().finite();
export const MAX_SAMPLES = 20_000; export const MAX_CHANNELS = 16;
export const Session = z.object({
  id: Id, name: z.string().min(1).max(200), origin: z.enum(['synthetic', 'recorded', 'supplied']), /** In words: which port, which seed, or that the text was pasted. */ source: z.string().max(300),
  started: z.string().max(40), /** The revision of the design at that moment, when there was one. */ revision: z.number().int().nullable().default(null),
  channels: z.array(z.object({ key: Key, unit: z.string().max(8) }).strict()).max(MAX_CHANNELS),
  /** Milliseconds since the first line, and the value of every channel that the line named. */ samples: z.array(z.object({ t: N.min(0), v: z.record(Key, N) }).strict()).max(MAX_SAMPLES),
  thresholds: z.array(z.object({ id: Id, channel: Key, lo: N.optional(), hi: N.optional() }).strict().refine((t) => t.lo !== undefined || t.hi !== undefined, 'A threshold needs a lower or an upper limit').refine((t) => t.lo === undefined || t.hi === undefined || t.lo <= t.hi, 'The lower limit is above the upper one')).max(32).default([]),
  notes: z.array(z.object({ id: Id, t: N.min(0), text: z.string().min(1).max(500) }).strict()).max(200).default([]),
  /** Lines that named no number, and lines beyond the limit. They are counted and not kept. */ skipped: z.number().int().min(0).default(0),
}).strict().superRefine((s, c) => { const keys = new Set(s.channels.map((x) => x.key)); if (keys.size !== s.channels.length) c.addIssue({ code: 'custom', message: 'A channel is named twice' }); for (const t of s.thresholds) if (!keys.has(t.channel)) c.addIssue({ code: 'custom', message: `There is no channel "${t.channel}"` }); });
export type Session = z.infer<typeof Session>;

/** Reads the numbers that one line names: "temp=23.4C, hum=41 %", "v: 3.29 V" or a flat JSON object. A line without a named number gives null, and nothing is guessed from a bare number. */
export function parseLine(text: string): Record<string, { v: number; unit: string }> | null {
  const line = text.trim(); if (!line || line.startsWith('#')) return null; const out: Record<string, { v: number; unit: string }> = {};
  if (line.startsWith('{')) { try { const o = JSON.parse(line) as unknown; if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && Number.isFinite(v) && Key.safeParse(k).success && /* A name that every object has would read what it inherits. */ !(k in {})) out[k] = { v, unit: '' }; } catch { return null; } return Object.keys(out).length ? out : null; }
  for (const tok of line.split(/[,;\t]+|\s+(?=[A-Za-z_][\w.-]*\s*[=:])/)) { const m = /^\s*([A-Za-z_][\w.-]{0,30})\s*[=:]\s*(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*([A-Za-zµ°%Ω]{0,6})\s*$/.exec(tok); if (m && Number.isFinite(Number(m[2])) && !(m[1]! in {})) out[m[1]!] = { v: Number(m[2]), unit: m[3] ?? '' }; }
  return Object.keys(out).length ? out : null;
}
/** Turns received lines into samples. The time of a sample is when its line arrived, counted from the first line. */
export function ingest(lines: { at: string; text: string }[]): Pick<Session, 'channels' | 'samples' | 'skipped' | 'started'> {
  const channels: Session['channels'] = []; const samples: Session['samples'] = []; let skipped = 0; let t0: number | null = null;
  for (const l of lines) {
    const p = parseLine(l.text); const at = Date.parse(l.at); if (!p || !Number.isFinite(at) || samples.length >= MAX_SAMPLES) { skipped++; continue; } t0 ??= at; const v: Record<string, number> = {};
    for (const [k, x] of Object.entries(p)) { let c = channels.find((y) => y.key === k); if (!c && channels.length < MAX_CHANNELS) channels.push(c = { key: k, unit: x.unit }); if (c) v[k] = x.v; }
    if (Object.keys(v).length) samples.push({ t: Math.max(0, at - t0), v }); else skipped++;
  }
  return { channels, samples, skipped, started: lines.length && t0 !== null ? new Date(t0).toISOString() : new Date(0).toISOString() };
}

export interface ChannelStats { key: string; unit: string; n: number; min: number | null; max: number | null; mean: number | null; last: number | null; /** How the last value stands against the thresholds of this channel. */ state: 'ok' | 'below' | 'above' | 'none'; /** How many samples were outside. */ outside: number }
/** What a channel did over a session, or over its beginning when `until` is given: that is what a replay shows. */
export function stats(s: Session, until = Infinity): ChannelStats[] {
  return s.channels.map((c) => {
    const vs = s.samples.filter((x) => x.t <= until && x.v[c.key] !== undefined).map((x) => x.v[c.key]!); const th = s.thresholds.filter((t) => t.channel === c.key); const where = (v: number) => (th.some((t) => t.lo !== undefined && v < t.lo) ? 'below' : th.some((t) => t.hi !== undefined && v > t.hi) ? 'above' : 'ok');
    const last = vs.at(-1) ?? null; return { key: c.key, unit: c.unit, n: vs.length, min: vs.length ? Math.min(...vs) : null, max: vs.length ? Math.max(...vs) : null, mean: vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null, last, state: !th.length || last === null ? 'none' : where(last), outside: th.length ? vs.filter((v) => where(v) !== 'ok').length : 0 };
  });
}
/** The part of a session that had happened by a moment. A replay moves this moment forward. */
export const upTo = (s: Session, t: number): Session => ({ ...s, samples: s.samples.filter((x) => x.t <= t), notes: s.notes.filter((n) => n.t <= t) });
export const duration = (s: Pick<Session, 'samples'>): number => s.samples.at(-1)?.t ?? 0;
const cell = (x: string) => (/[",\n\r]/.test(x) || /^[=+\-@]/.test(x) ? `"${x.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : x);
/** A table for a spreadsheet. Every row says where the numbers came from, so that a made-up row stays marked after it is copied elsewhere. */
export function toCsv(s: Session): string {
  const head = ['t_ms', ...s.channels.map((c) => (c.unit ? `${c.key} (${c.unit})` : c.key)), 'origin', 'note'].map(cell).join(',');
  /* A number is written as a number: "-3.5" is a value and no formula. Only text can be one. */ const rows = s.samples.map((x) => [String(x.t), ...s.channels.map((c) => (x.v[c.key] === undefined ? '' : String(x.v[c.key]))), cell(TELEMETRY_ORIGINS[s.origin].label), cell(s.notes.filter((n) => n.t === x.t).map((n) => n.text).join(' | '))].join(','));
  return `${[head, ...rows].join('\n')}\n`;
}

/** A small generator with a seed, so that the same seed gives the same lines on every computer. */
const rng = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const VIRTUAL_KINDS = { climate: 'A room sensor: temperature and humidity', supply: 'A supply rail: voltage and current, with one dip', counter: 'A button counter that counts up' } as const;
export type VirtualKind = keyof typeof VIRTUAL_KINDS;
export const VIRTUAL_BANNER = '# ALCHEMAX virtual device. Synthetic data, nothing was measured.';
/** What the virtual device prints: the text of a made-up board, line by line. It starts with a line that says what it is. */
export function virtualText(kind: VirtualKind, seed: number, n: number): string[] {
  const r = rng(seed); const f = (x: number, d = 2) => x.toFixed(d); const out = [`${VIRTUAL_BANNER} kind=${kind} seed=${seed}`]; let count = 0; const dip = Math.floor(n * (0.4 + r() * 0.3));
  for (let i = 0; i < n; i++) {
    if (kind === 'climate') out.push(`temp=${f(22 + 2 * Math.sin(i / 15) + (r() - 0.5) * 0.3)}C, hum=${f(45 + 5 * Math.cos(i / 22) + (r() - 0.5), 1)}%`);
    else if (kind === 'supply') { const low = i >= dip && i < dip + 3; out.push(`v=${f((low ? 3.05 : 3.3) + (r() - 0.5) * 0.02, 3)}V, i=${f((low ? 180 : 42) + (r() - 0.5) * 4, 1)}mA`); }
    else { if (r() < 0.3) count++; out.push(`count=${count}`); }
  }
  return out;
}
