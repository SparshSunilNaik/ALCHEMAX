// Turns one downloaded page or PDF into plain text with places. Runs without network, without writing and without child processes, because the file comes from a stranger.
// Input: one line of JSON ({"kind":"pdf"|"html"|"links"}), a newline, then the raw bytes. Output: JSON.
import { Parser } from 'htmlparser2';

export interface Block { where: string; kind: 'heading' | 'text' | 'row'; text: string; cells?: string[]; /** Where each cell begins and ends across the page, so that an empty cell does not move its neighbours. */ x?: [number, number][] }
export interface Parsed { title: string; description: string; site: string; pages: number | null; blocks: Block[]; links: { href: string; text: string }[]; data: { name?: string; brand?: string; mpn?: string; sku?: string; description?: string } | null; cut: boolean }
const MAX_BLOCKS = 45_000; const MAX_TEXT = 4_000_000; const MAX_PAGES = 1200;
const tidy = (s: string) => s.replace(/[\s\u00a0\u200b]+/g, ' ').trim();

function html(src: string): Parsed {
  const out: Parsed = { title: '', description: '', site: '', pages: null, blocks: [], links: [], data: null, cut: false }; let size = 0;
  const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'iframe', 'object', 'nav', 'footer', 'form', 'select', 'button']); const BREAK = new Set(['p', 'div', 'li', 'br', 'section', 'article', 'dd', 'dt', 'blockquote', 'pre', 'ul', 'ol', 'dl', 'table', 'main', 'header', 'aside', 'figcaption', 'summary', 'details', 'tr', 'hr']);
  let skip = 0; let text = ''; let head = ''; let level = 0; let inTitle = false; let row: string[] | null = null; let cell: string | null = null; let href = ''; let link = ''; let json: string | null = null; const path: string[] = [];
  const push = (b: Block) => { if (!b.text) return; size += b.text.length; if (out.blocks.length >= MAX_BLOCKS || size > MAX_TEXT) { out.cut = true; return; } out.blocks.push(b); };
  const place = () => path.filter(Boolean).slice(-2).join(', ').slice(0, 160); const flush = () => { const t = tidy(text); text = ''; if (t) push({ where: place(), kind: 'text', text: t.slice(0, 4000) }); };
  const p = new Parser({
    onopentag(n, a) {
      if (n === 'script' && /ld\+json/.test(a.type ?? '')) { json = ''; return; }
      if (SKIP.has(n)) { skip++; return; } if (skip) return;
      if (n === 'title') inTitle = true;
      if (n === 'meta') { const k = (a.property ?? a.name ?? '').toLowerCase(); if (k === 'og:title') out.title ||= tidy(a.content ?? '').slice(0, 300); if (k === 'description' || k === 'og:description') out.description ||= tidy(a.content ?? '').slice(0, 600); if (k === 'og:site_name') out.site = tidy(a.content ?? '').slice(0, 100); }
      if (/^h[1-6]$/.test(n)) { flush(); level = Number(n[1]); head = ''; }
      else if (n === 'tr') { flush(); row = []; } else if ((n === 'td' || n === 'th') && row) cell = '';
      else if (BREAK.has(n)) { if (cell !== null) cell += ' '; else if (!level) flush(); }
      if (n === 'a' && a.href) { href = a.href; link = ''; }
    },
    ontext(t) { if (json !== null) { if (json.length < 200_000) json += t; return; } if (skip) return; if (inTitle) { out.title ||= tidy(t).slice(0, 300); return; } if (href) link += t; if (level) head += t; else if (cell !== null) cell += t; else if (!row) text += t; },
    onclosetag(n) {
      if (n === 'script' && json !== null) { try { find(JSON.parse(json)); } catch { /* not usable */ } json = null; return; }
      if (SKIP.has(n)) { skip = Math.max(0, skip - 1); return; } if (skip) return;
      if (n === 'title') inTitle = false;
      if (n === 'a' && href) { if (out.links.length < 1500) out.links.push({ href: href.slice(0, 600), text: tidy(link).slice(0, 160) }); href = ''; }
      if (/^h[1-6]$/.test(n) && level) { const t = tidy(head).slice(0, 200); path.length = Math.max(0, level - 1); path[level - 1] = t; level = 0; push({ where: place(), kind: 'heading', text: t }); }
      else if ((n === 'td' || n === 'th') && cell !== null && row) { row.push(tidy(cell).slice(0, 1500)); cell = null; }
      else if (n === 'tr' && row) { const c = row; row = null; cell = null; if (c.some(Boolean)) push({ where: place(), kind: 'row', text: c.join(' | ').slice(0, 4000), cells: c.slice(0, 20) }); }
      else if (BREAK.has(n)) { if (cell !== null) cell += ' '; else if (!level) flush(); }
    },
  }, { decodeEntities: true, lowerCaseTags: true });
  // What a shop says about its product in machine-readable form.
  const find = (x: unknown, deep = 0): void => { if (deep > 5 || !x || typeof x !== 'object') return; if (Array.isArray(x)) return x.slice(0, 50).forEach((y) => find(y, deep + 1)); const o = x as Record<string, unknown>; const str = (v: unknown) => (typeof v === 'string' ? tidy(v).slice(0, 600) : undefined); if (!out.data && [o['@type']].flat().some((t) => t === 'Product' || t === 'ProductGroup')) { const brand = typeof o.brand === 'object' && o.brand ? str((o.brand as { name?: unknown }).name) : str(o.brand); const d = { name: str(o.name), brand, mpn: str(o.mpn), sku: str(o.sku), description: str(o.description) }; out.data = Object.fromEntries(Object.entries(d).filter(([, v]) => v)) as Parsed['data']; } if (Array.isArray(o['@graph'])) find(o['@graph'], deep + 1); };
  p.write(src); p.end(); flush(); return out;
}

/** Every link of a page, for the product lists of makers. */
function links(src: string): { href: string; text: string }[] { const out: { href: string; text: string }[] = []; let href = ''; let t = ''; const p = new Parser({ onopentag(n, a) { if (n === 'a' && a.href && out.length < 5000) { href = a.href.slice(0, 600); t = ''; } }, ontext(x) { if (href && t.length < 200) t += x; }, onclosetag(n) { if (n === 'a' && href) { out.push({ href, text: tidy(t.slice(0, 400)) }); href = ''; } } }, { decodeEntities: true }); p.write(src); p.end(); return out; }

interface Item { str: string; transform: number[]; width: number; height: number }
async function pdf(bytes: Uint8Array): Promise<Parsed> {
  const { getDocumentProxy } = await import('unpdf');
  // No scripts, no fonts from elsewhere, no forms. Only the text layer is read.
  const doc = await getDocumentProxy(bytes, { isEvalSupported: false, disableFontFace: true, useSystemFonts: false, enableXfa: false, stopAtErrors: false, verbosity: 0 } as never);
  const out: Parsed = { title: '', description: '', site: '', pages: doc.numPages, blocks: [], links: [], data: null, cut: false }; let size = 0;
  try { const m = await doc.getMetadata(); out.title = tidy(String((m.info as { Title?: unknown })?.Title ?? '')).slice(0, 300); } catch { /* no title */ }
  const last = Math.min(doc.numPages, MAX_PAGES); let full = false;
  for (let n = 1; n <= last && !full; n++) {
    const page = await doc.getPage(n); const c = await page.getTextContent(); const lines = new Map<number, Item[]>();
    for (const i of c.items as Item[]) { if (typeof i.str !== 'string' || !i.str.trim()) continue; const y = Math.round(i.transform[5]! / 3); const k = lines.has(y) ? y : lines.has(y + 1) ? y + 1 : lines.has(y - 1) ? y - 1 : y; (lines.get(k) ?? lines.set(k, []).get(k)!).push(i); }
    for (const [, items] of [...lines].sort((a, b) => b[0] - a[0])) {
      items.sort((a, b) => a.transform[4]! - b.transform[4]!); const cells: string[] = []; const spans: [number, number][] = []; let cur = ''; let end = -1; let from = 0;
      // A wide gap means a new table column.
      for (const i of items) { const x = i.transform[4]!; const h = Math.abs(i.transform[3]!) || i.height || 10; if (end >= 0 && x - end > h * 1.1) { cells.push(tidy(cur)); spans.push([Math.round(from), Math.round(end)]); cur = ''; } else if (end >= 0 && x - end > h * 0.12 && !cur.endsWith(' ')) cur += ' '; if (!cur.trim()) from = x; cur += i.str; end = x + i.width; }
      cells.push(tidy(cur)); spans.push([Math.round(from), Math.round(end)]); const got = cells.filter(Boolean); const at = spans.filter((_, k) => cells[k]); const text = got.join(got.length > 1 ? ' | ' : '').slice(0, 2000); if (!text) continue;
      size += text.length; if (out.blocks.length >= MAX_BLOCKS || size > MAX_TEXT) { full = true; break; }
      out.blocks.push({ where: `page ${n}`, kind: got.length > 1 ? 'row' : 'text', text, x: at.slice(0, 20), ...(got.length > 1 ? { cells: got.slice(0, 20) } : {}) });
    }
    page.cleanup();
  }
  out.cut = full || last < doc.numPages; return out;
}

const chunks: Buffer[] = []; for await (const c of process.stdin as AsyncIterable<Buffer>) chunks.push(c); const all = Buffer.concat(chunks); const nl = all.indexOf(10);
const write = process.stdout.write.bind(process.stdout); console.log = console.warn = console.info = console.error = () => {};
try { const { kind } = JSON.parse(all.subarray(0, nl).toString('utf8')) as { kind: 'pdf' | 'html' | 'links' }; const body = all.subarray(nl + 1); if (kind === 'links') write(JSON.stringify({ ok: true, links: links(body.toString('utf8')) })); else write(JSON.stringify({ ok: true, doc: kind === 'pdf' ? await pdf(new Uint8Array(body)) : html(body.toString('utf8')) })); }
catch (e) { write(JSON.stringify({ ok: false, error: /password/i.test(String((e as Error).message)) ? 'The document is protected with a password.' : 'The document could not be read.' })); }
