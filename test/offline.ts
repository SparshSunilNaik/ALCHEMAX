// No unit test may leave this computer. A name lookup or a connection to anywhere else is refused at once, and the test that tried it fails.
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import { networkInterfaces } from 'node:os';
import { afterEach, expect } from 'vitest';

const own = new Set(Object.values(networkInterfaces()).flatMap((l) => l?.map((a) => a.address) ?? []));
const here = (h: unknown) => own.has(String(h)) || h === undefined || h === null || /^(localhost|127\.\d+\.\d+\.\d+|::1|0\.0\.0\.0|::)$/.test(String(h)); const tried: string[] = [];
const no = (h: unknown) => { tried.push(String(h)); return Object.assign(new Error(`A test tried to reach ${String(h)}`), { code: 'ENOTFOUND' }); };
const connect = net.Socket.prototype.connect; net.Socket.prototype.connect = function (this: net.Socket, ...a: unknown[]) {
  const first = (Array.isArray(a[0]) ? a[0][0] : a[0]) as { host?: string; path?: string } | number | string; const host = typeof first === 'object' && first ? (first.path ? null : first.host) : typeof first === 'number' && typeof a[1] === 'string' ? a[1] : null;
  if (!here(host)) { const e = no(host); process.nextTick(() => this.destroy(e)); return this; } return (connect as (...x: unknown[]) => net.Socket).apply(this, a);
} as typeof connect;
const lookup = dns.promises.lookup; dns.promises.lookup = (async (h: string, ...o: unknown[]) => { if (!here(h)) throw no(h); return (lookup as (...x: unknown[]) => unknown)(h, ...o); }) as typeof lookup;
syncBuiltinESMExports();
afterEach(() => { const t = [...new Set(tried.splice(0))]; expect(t, 'a unit test must not use the internet').toEqual([]); });
