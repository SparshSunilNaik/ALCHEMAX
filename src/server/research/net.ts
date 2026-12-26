// The only place in ALCHEMAX that talks to the outside world. Everything it is given, addresses included, may come from a stranger's page.
import { lookup as dnsLookup } from 'node:dns/promises';
import { request, type RequestOptions } from 'node:https';
import { BlockList, isIP } from 'node:net';
import type { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { UserError } from '../files.ts';

/** Generic on purpose: no version, no project and no person can be told from it. */
export const AGENT = 'component-research/1.1';
export class NetError extends UserError { code: NetCode; constructor(code: NetCode, message: string, status = 422) { super(message, status); this.code = code; } }
export type NetCode = 'off' | 'address' | 'private' | 'dns' | 'robots' | 'redirects' | 'timeout' | 'size' | 'type' | 'status' | 'busy' | 'network' | 'cancelled';

const closed = new BlockList();
for (const [n, ...a] of [[8, 0, 0, 0, 0], [8, 10, 0, 0, 0], [10, 100, 64, 0, 0], [8, 127, 0, 0, 0], [16, 169, 254, 0, 0], [12, 172, 16, 0, 0], [24, 192, 0, 0, 0], [24, 192, 0, 2, 0], [24, 192, 88, 99, 0], [16, 192, 168, 0, 0], [15, 198, 18, 0, 0], [24, 198, 51, 100, 0], [24, 203, 0, 113, 0], [4, 224, 0, 0, 0], [4, 240, 0, 0, 0]] as [number, ...number[]][]) closed.addSubnet(a.join('.'), n, 'ipv4');
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) closed.addSubnet(a, n, 'ipv6');
const global6 = new BlockList(); global6.addSubnet('2000::', 3, 'ipv6');
/** True only for addresses on the public internet. This computer, the local network and cloud metadata services are not. */
export function isPublicAddress(ip: string): boolean { const v = isIP(ip); return v === 4 ? !closed.check(ip, 'ipv4') : v === 6 ? global6.check(ip, 'ipv6') && !closed.check(ip, 'ipv6') : false; }

/** Checks an address before anything is sent. Names are checked again after they are resolved. */
export function cleanUrl(raw: string): URL {
  let u: URL; const text = raw.trim();
  if (text.length > 600) throw new NetError('address', 'That address is too long.');
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`); } catch { throw new NetError('address', 'That is not a web address.'); }
  if (u.protocol === 'http:') u.protocol = 'https:'; // never in the clear
  if (u.protocol !== 'https:') throw new NetError('address', 'Only web addresses that start with https can be opened.');
  if (u.username || u.password) throw new NetError('address', 'Addresses with a name or a password in them are not opened.');
  if (u.port && u.port !== '443') throw new NetError('address', 'Only the normal web port can be used.');
  const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (isIP(host) ? !isPublicAddress(host) : !host.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/.test(host)) throw new NetError('private', 'This address is on this computer or on a private network. ALCHEMAX only reads public web pages.');
  u.hash = ''; return u;
}

export interface Raw { status: number; headers: Record<string, string | undefined>; body: Readable; close: () => void }
export type Resolve = (host: string) => Promise<{ address: string; family: number }[]>;
export type Transport = (url: URL, at: { address: string; family: number }, o: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Raw>;
const realResolve: Resolve = (host) => dnsLookup(host, { all: true, verbatim: true });
/** Connects to the address that was checked, whatever the name resolves to by then. The certificate is still checked against the name. */
const realTransport: Transport = (url, at, o) => new Promise((ok, no) => {
  const opt: RequestOptions = { host: url.hostname.replace(/^\[|\]$/g, ''), port: 443, path: `${url.pathname}${url.search}`, method: 'GET', headers: { ...o.headers, host: url.host }, signal: o.signal, agent: false, ...(isIP(url.hostname) ? {} : { servername: url.hostname }), lookup: (_h, q, cb) => { if ((q as { all?: boolean }).all) (cb as (e: null, a: { address: string; family: number }[]) => void)(null, [at]); else (cb as (e: null, a: string, f: number) => void)(null, at.address, at.family); } };
  const req = request(opt, (res) => ok({ status: res.statusCode ?? 0, headers: res.headers as Record<string, string | undefined>, body: res, close: () => res.destroy() })); req.once('error', no); req.end();
});

export interface Fetched { url: string; status: number; type: string; body: Buffer; etag: string | null; modified: string | null }
export interface NetLine { at: string; host: string; path: string; purpose: string; status: number | null; bytes: number; problem: string | null }
export interface FetchOptions { purpose: string; signal?: AbortSignal | undefined; maxBytes?: number; timeoutMs?: number; accept?: string; types?: RegExp; headers?: Record<string, string>; /** "open": a person asked for this one page. "index": a program works through a list. */ mode?: 'open' | 'index' | 'api'; /** Answers that are not 200 but are still wanted. */ okStatus?: number[]; /** Where a redirect may lead, if not anywhere public. */ follow?: (to: URL) => boolean }
const HOPS = 5;
/** Waits for something that cannot be cancelled, but no longer than the signal allows. A failure that comes later is heard and dropped: unheard, it would end the whole program. */
const until = <T>(p: Promise<T>, signal: AbortSignal) => new Promise<T>((ok, no) => { p.catch(() => {}); const stop = () => no(signal.reason as Error); if (signal.aborted) return stop(); signal.addEventListener('abort', stop, { once: true }); p.then(ok, no).finally(() => signal.removeEventListener('abort', stop)); });

export class Net {
  private resolve: Resolve; private transport: Transport; private log: (l: NetLine) => void; private enabled: () => boolean; private gap: number;
  private last = new Map<string, number>(); private rules = new Map<string, { at: number; rules: Robots | 'unreachable' }>(); private recent: number[] = []; private active = 0;
  constructor(o: { enabled: () => boolean; log: (l: NetLine) => void; resolve?: Resolve; transport?: Transport; gapMs?: number }) { this.enabled = o.enabled; this.log = o.log; this.resolve = o.resolve ?? realResolve; this.transport = o.transport ?? realTransport; this.gap = o.gapMs ?? 1000; }

  /** One polite, bounded request. Follows redirects itself, because each new address has to pass the same checks. */
  async get(raw: string, o: FetchOptions): Promise<Fetched> {
    if (!this.enabled()) throw new NetError('off', 'Outside sources are switched off. You can change that under Components, Sources.', 403);
    if (this.active >= 6) throw new NetError('busy', 'Too many pages are being read at once. Wait a moment.', 429);
    const t = Date.now(); this.recent = this.recent.filter((x) => t - x < 60_000); if (this.recent.length >= 90) throw new NetError('busy', 'That was a lot of requests within a minute. Wait a moment.', 429);
    const timeout = AbortSignal.timeout(o.timeoutMs ?? 25_000); const signal = o.signal ? AbortSignal.any([o.signal, timeout]) : timeout;
    this.active++;
    try {
      let url = cleanUrl(raw);
      for (let hop = 0; ; hop++) {
        if (hop > HOPS) throw new NetError('redirects', 'This address sends the reader in circles.');
        if (o.mode !== 'api' && !(await this.allowed(url, o.mode ?? 'open', signal, o.follow))) throw new NetError('robots', `${url.hostname} asks programs not to read this page. Open it in your browser, save the document and add the file here.`, 403);
        const r = await this.once(url, o, signal);
        if ('to' in r) { url = cleanUrl(new URL(r.to, url).href); if (o.follow && !o.follow(url)) throw new NetError('redirects', `This address leads on to ${url.hostname}, which an AI client may not open. Open it yourself if you trust it.`, 403); continue; }
        return r;
      }
    } catch (e) {
      if (e instanceof NetError) throw e;
      if (o.signal?.aborted) throw new NetError('cancelled', 'Cancelled.');
      if (timeout.aborted) throw new NetError('timeout', 'The site took too long to answer.');
      const code = (e as NodeJS.ErrnoException).code ?? ''; throw new NetError(/CERT|SSL|TLS|ALTNAME/i.test(code) ? 'address' : 'network', /CERT|SSL|TLS|ALTNAME/i.test(code) ? 'The certificate of this site is not valid, so nothing was read.' : 'The site could not be reached. Check the connection, or try again later.');
    } finally { this.active--; }
  }
  private async address(url: URL, signal: AbortSignal): Promise<{ address: string; family: number }> {
    const host = url.hostname.replace(/^\[|\]$/g, ''); if (isIP(host)) return { address: host, family: isIP(host) };
    let all: { address: string; family: number }[]; try { all = await until(this.resolve(host), signal); } catch (e) { if (signal.aborted) throw e; throw new NetError('dns', `${host} was not found. Check the address and the connection.`); }
    // One private address among several is enough to refuse: which one gets used must not be left to chance.
    if (!all.length || all.some((a) => !isPublicAddress(a.address))) throw new NetError('private', `${host} leads to a private network, so it is not opened.`);
    return all.find((a) => a.family === 4) ?? all[0]!;
  }
  private async once(url: URL, o: FetchOptions, signal: AbortSignal): Promise<Fetched | { to: string }> {
    const line: NetLine = { at: new Date().toISOString(), host: url.hostname, path: o.mode === 'api' ? '' : url.pathname.slice(0, 200), purpose: o.purpose, status: null, bytes: 0, problem: null }; const max = o.maxBytes ?? 8_000_000;
    try {
      const at = await this.address(url, signal); if (url.pathname !== '/robots.txt') await this.wait(url.hostname, signal); this.recent.push(Date.now());
      const res = await this.transport(url, at, { signal, headers: { 'user-agent': AGENT, accept: o.accept ?? '*/*', 'accept-encoding': 'gzip, br, deflate', 'accept-language': 'en', ...o.headers } });
      line.status = res.status;
      if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) { res.close(); if (o.headers || o.mode === 'api') throw new NetError('redirects', 'The service moved. Nothing was sent to the new address.'); return { to: res.headers.location }; }
      if (res.status !== 200 && !o.okStatus?.includes(res.status)) { res.close(); throw new NetError('status', res.status === 404 || res.status === 410 ? 'This page does not exist any more.' : res.status === 403 || res.status === 401 ? 'The site refused to show this page to a program. Open it in your browser, save the document and add the file here.' : res.status === 429 ? 'The site is busy and asks to come back later.' : `The site answered with error ${res.status}.`); }
      const type = (res.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase(); if (o.types && !o.types.test(type)) { res.close(); throw new NetError('type', `This is not a page or a PDF document (${type || 'no type given'}).`); }
      if (Number(res.headers['content-length']) > max) { res.close(); throw new NetError('size', `This document is larger than ${Math.round(max / 1e6)} MB.`); }
      const body = await this.read(res, max, signal); line.bytes = body.length;
      return { url: url.href, status: res.status, type, body, etag: res.headers.etag ?? null, modified: res.headers['last-modified'] ?? null };
    } catch (e) { line.problem = e instanceof NetError ? e.code : signal.aborted ? 'timeout' : 'network'; throw e; } finally { this.log(line); }
  }
  /** Counts bytes after unpacking, so a small file cannot grow into a huge one. */
  private async read(res: Raw, max: number, signal: AbortSignal): Promise<Buffer> {
    const enc = (res.headers['content-encoding'] ?? '').toLowerCase(); let s: Readable = res.body; let failed: Error | null = null;
    if (enc && enc !== 'identity') { const z = enc === 'gzip' || enc === 'x-gzip' ? createGunzip() : enc === 'br' ? createBrotliDecompress() : enc === 'deflate' ? createInflate() : null; if (!z) { res.close(); throw new NetError('type', 'The site used an unknown way of packing the page.'); } res.body.on('error', (e: Error) => { failed = e; z.destroy(e); }); s = res.body.pipe(z); }
    const parts: Buffer[] = []; let n = 0; const stop = () => { s.destroy(); res.close(); }; signal.addEventListener('abort', stop, { once: true });
    try { for await (const c of s as AsyncIterable<Buffer>) { n += c.length; if (n > max) throw new NetError('size', `This document is larger than ${Math.round(max / 1e6)} MB.`); parts.push(c); } if (failed) throw failed; if (signal.aborted) throw signal.reason; return Buffer.concat(parts); } finally { signal.removeEventListener('abort', stop); stop(); }
  }
  private async wait(host: string, signal: AbortSignal) {
    const next = Math.max(Date.now(), (this.last.get(host) ?? 0) + this.gap); this.last.set(host, next); const ms = next - Date.now();
    if (ms > 0) await new Promise<void>((ok, no) => { const t = setTimeout(() => { signal.removeEventListener('abort', a); ok(); }, ms); const a = () => { clearTimeout(t); no(signal.reason as Error); }; signal.addEventListener('abort', a, { once: true }); });
  }
  private async allowed(url: URL, mode: 'open' | 'index', signal: AbortSignal, follow?: (to: URL) => boolean): Promise<boolean> {
    if (url.pathname === '/robots.txt') return true;
    let r = this.rules.get(url.host);
    if (!r || Date.now() - r.at > 3_600_000) {
      let rules: Robots | 'unreachable' = [];
      try {
        let at = new URL('/robots.txt', url); for (let hop = 0; hop <= HOPS; hop++) { const f = await this.once(at, { purpose: 'site rules', maxBytes: 600_000, okStatus: [400, 401, 403, 404, 405, 410, 451] }, AbortSignal.any([signal, AbortSignal.timeout(5000)])); if ('to' in f) { at = cleanUrl(new URL(f.to, at).href); if (follow && !follow(at)) throw new NetError('redirects', 'The rules of this site lie at an address that an AI client may not open.', 403); continue; } rules = f.status === 200 ? parseRobots(f.body.toString('utf8')) : []; break; }
      } catch (e) { if (signal.aborted) throw e; if (e instanceof NetError && (e.code === 'private' || e.code === 'dns' || e.code === 'redirects' && follow)) throw e; rules = 'unreachable'; }
      r = { at: Date.now(), rules }; if (this.rules.size > 200) this.rules.clear(); this.rules.set(url.host, r);
    }
    // Without rules a single page that a person asked for may be read. Working through a list may not start.
    return r.rules === 'unreachable' ? mode === 'open' : robotsAllow(r.rules, `${url.pathname}${url.search}`);
  }
}

export type Robots = { allow: boolean; path: string }[];
/** The rules for our own name if the site has some, otherwise the ones for everybody (RFC 9309). */
export function parseRobots(text: string): Robots {
  const groups: { agents: string[]; rules: Robots }[] = []; let cur: { agents: string[]; rules: Robots } | null = null; let open = false;
  for (const raw of text.slice(0, 500_000).split(/\r\n|\r|\n/, 20_000)) {
    const m = /^\s*([a-z-]{1,20})\s*:\s*(.*)$/i.exec(raw.replace(/#.*$/, '').slice(0, 1000)); if (!m) continue; const k = m[1]!.toLowerCase(); const v = m[2]!.trim();
    if (k === 'user-agent') { if (!cur || !open) { cur = { agents: [], rules: [] }; groups.push(cur); open = true; } cur.agents.push(v.toLowerCase()); }
    else if (k === 'allow' || k === 'disallow') { open = false; if (cur && v) cur.rules.push({ allow: k === 'allow', path: v }); }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && a.length > 2 && AGENT.startsWith(a))); return (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules).slice(0, 2000);
}
/** Star and end-of-address marks are matched by hand, so a hostile rule cannot become a slow pattern. */
function covers(rule: string, path: string): boolean {
  const end = rule.endsWith('$'); const bits = (end ? rule.slice(0, -1) : rule).split('*'); let at = 0;
  for (let i = 0; i < bits.length; i++) { const b = bits[i]!; if (i === 0) { if (!path.startsWith(b)) return false; at = b.length; } else if (end && i === bits.length - 1) return path.length - b.length >= at && path.endsWith(b); else { const j = path.indexOf(b, at); if (j < 0) return false; at = j + b.length; } }
  return !end || at === path.length;
}
export function robotsAllow(rules: Robots, path: string): boolean { let best: Robots[number] | null = null; for (const r of rules) if (covers(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r; return best?.allow ?? true; }
