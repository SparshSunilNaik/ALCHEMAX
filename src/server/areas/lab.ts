// Routes of the bench: telemetry sessions of a project, the virtual device, and what is known about the things on the table. None of them opens a port, sends to one, resets or flashes anything.
import type { Engine } from '../engine.ts';
import { toCsv, VIRTUAL_KINDS } from '../../core/telemetry.ts';
import { kindOf, scanDevices } from '../devices.ts';
import { UserError } from '../files.ts';
import { Bench } from '../virtuallab.ts';

export interface AreaCtx { e: Engine; /** Registers a route. ":id" stands for one path part, which arrives in c.p. */ on: (method: string, path: string, h: (c: { p: string[]; body: () => Promise<unknown>; url: URL; res: import('node:http').ServerResponse }) => unknown) => void; /** Wraps slow work, so that not too much runs at once. */ job: <T>(f: () => T) => T }
export function routes(c: AreaCtx): void {
  const bench = new Bench(c.e); const base = '/api/projects/:id/lab';
  c.on('GET', base, (x) => ({ sessions: bench.list(x.p[0]!), virtual: VIRTUAL_KINDS }));
  c.on('POST', `${base}/sessions`, async (x) => { const b = await x.body(); return c.job(() => bench.make(x.p[0]!, b)); });
  c.on('GET', `${base}/sessions/:id`, (x) => bench.get(x.p[0]!, x.p[1]!));
  // The file says in every row where its numbers came from.
  c.on('GET', `${base}/sessions/:id/csv`, (x) => { const s = bench.get(x.p[0]!, x.p[1]!); const b = Buffer.from(toCsv(s)); x.res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="${s.origin}-telemetry-${s.id}.csv"`, 'content-length': b.length }); x.res.end(b); });
  c.on('POST', `${base}/sessions/:id/remove`, (x) => bench.remove(x.p[0]!, x.p[1]!));
  c.on('POST', `${base}/sessions/:id/notes`, async (x) => bench.annotate(x.p[0]!, x.p[1]!, await x.body()));
  c.on('POST', `${base}/sessions/:id/threshold`, async (x) => bench.threshold(x.p[0]!, x.p[1]!, await x.body()));
  c.on('POST', `${base}/sessions/:id/reading`, async (x) => bench.reading(x.p[0]!, x.p[1]!, await x.body()));
  // Looks at what the operating system lists. It opens nothing, and no serial number leaves this function.
  c.on('GET', '/api/lab/bench', async () => { try { const r = await c.job(() => scanDevices()); return { ports: r.ports, usb: r.usb.map((u) => ({ ...u, kind: kindOf(u) })), note: r.note, history: bench.history(), rules: ['Looking never opens a port.', 'The serial monitor only listens. ALCHEMAX cannot send, reset or flash.', 'A port is opened only when you choose it and press the button.'] }; } catch (e) { if (e instanceof UserError) throw e; throw new UserError('The devices could not be listed on this computer'); } });
}
