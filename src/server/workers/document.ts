// Turns one downloaded page or PDF into plain text with places. Runs without network, without writing and without child processes, because the file comes from a stranger.
// Input: one line of JSON ({"kind":"pdf"|"html"|"links"}), a newline, then the raw bytes. Output: JSON.
import { Parser } from 'htmlparser2';

export interface Block { where: string; kind: 'heading' | 'text' | 'row'; text: string; cells?: string[]; /** Every heading above it, the title of the page first. */ path?: string[]; /** Where each cell begins and ends across the page, so that an empty cell does not move its neighbours. */ x?: [number, number][] }
export interface Parsed { title: string; description: string; site: string; pages: number | null; blocks: Block[]; links: { href: string; text: string }[]; data: { name?: string; brand?: string; mpn?: string; sku?: string; description?: string } | null; cut: boolean }
const MAX_BLOCKS = 45_000; const MAX_TEXT = 4_000_000; const MAX_PAGES = 1200;
/** A small raised or lowered figure is no digit of the number that it stands at: 5.5 with a footnote 1 is not 5.51. Behind a number it gets a sign that no value has, and behind a word it becomes a footnote. "I2C" and "VDD" stay whole. */
const raised = (before: string, t: string, how: string): string => { const s = t.trim(); if (!s) return t; if (how === 'ins') return ` ${t}`; if (/\d\s*$/.test(before)) return ` ^${s}`; if (/^(?:\d|[(\[*†‡])/.test(s) && how === 'sup' && !/(?:^|[^A-Za-z])(?:I|[cmk]?m|[A-Z])$/.test(before)) return /^\d(?:\s*,\s*\d)*\)?$/.test(s) ? ` (${s.replace(')', '')})` : ` ${s}`; return t; };
const tidy = (s: string) => s.replace(/[\s\u00a0\u200b]+/g, ' ').trim();

function html(src: string): Parsed {
  const out: Parsed = { title: '', description: '', site: '', pages: null, blocks: [], links: [], data: null, cut: false }; let size = 0;
  const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'iframe', 'object', 'nav', 'footer', 'form', 'select']); const BREAK = new Set(['p', 'div', 'li', 'br', 'section', 'article', 'dd', 'dt', 'blockquote', 'pre', 'ul', 'ol', 'dl', 'table', 'main', 'header', 'aside', 'figcaption', 'summary', 'details', 'tr', 'hr']);
  let skip = 0; let text = ''; let head = ''; let level = 0; let inTitle = false; let row: string[] | null = null; let cell: string | null = null; let href = ''; let link = ''; let json: string | null = null; const path: string[] = []; /* The text of a button is no text of the page. Many pages open a section with one, and then it is a title. */ let button: string | null = null; let real = 0; let tabs = -1; /* A cell that reaches over several lines belongs to each of them, and one that reaches over several columns would move its neighbours. */ let held = new Map<number, { t: string; left: number }>(); let span = [1, 1]; let wide: [number, number][] = []; const number = (t: string) => /^\s*[+\-−±<>≤≥~]?\s*\d|\d\s*(?:m?V|[uµμm]?A|m?W|°\s?C)\b/.test(t); const fill = () => { while (row && row.length < 20 && (held.get(row.length)?.left ?? 0) > 0) { const h = held.get(row.length)!; h.left--; row.push(h.t); } }; const TITLE = /\b(?:max\w*|limit\w*|ratings?|recommended|characteristics|conditions|specifications?|stress)\b/i;
  const push = (b: Block) => { if (!b.text) return; const over = path.filter(Boolean).map((x) => x.slice(0, 120)).slice(-6); if (over.length && b.kind !== 'heading') b.path = over; size += b.text.length; if (out.blocks.length >= MAX_BLOCKS || size > MAX_TEXT) { out.cut = true; return; } out.blocks.push(b); };
  /* The title of a list of limits counts for everything below it, however deep. */ const place = () => { const l = path.filter(Boolean); const far = l.slice(0, -2).find((x) => /\babs\w*\W+max|maximum\W+ratings|limiting\W+values/i.test(x)); return [...(far ? [far] : []), ...l.slice(-2)].map((x) => (far ? x.slice(0, 50) : x)).join(', ').slice(0, 160); }; const flush = () => { const t = tidy(text); text = ''; if (t) push({ where: place(), kind: 'text', text: t.slice(0, 4000) }); };
  /* What is being written at the moment, and a way to add to it. */ let veil = 0; let mark = ''; const now = () => (level ? head : cell !== null ? cell : text); const put = (t: string) => { if (level) head += t; else if (cell !== null) cell += t; else if (!row) text += t; };
  const p = new Parser({
    onopentag(n, a) {
      /* What a visitor of the page does not see, or sees struck out, says nothing. */ if (veil) { veil++; return; } if (!skip && json === null && (n === 'del' || n === 's' || n === 'strike' || 'hidden' in a && !/until/i.test(a.hidden ?? '') || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(a.style ?? ''))) { veil = 1; put(' '); return; }
      if (n === 'sup' || n === 'sub' || n === 'ins') { mark = n; return; }
      if (n === 'table') held = new Map();
      if (n === 'script' && /ld\+json/.test(a.type ?? '')) { json = ''; return; }
      if (SKIP.has(n)) { skip++; return; } if (skip) return; if (n === 'button' && !level) { if (cell === null) flush(); button = ''; return; }
      if (n === 'title') inTitle = true;
      if (n === 'meta') { const k = (a.property ?? a.name ?? '').toLowerCase(); if (k === 'og:title') out.title ||= tidy(a.content ?? '').slice(0, 300); if (k === 'description' || k === 'og:description') out.description ||= tidy(a.content ?? '').slice(0, 600); if (k === 'og:site_name') out.site = tidy(a.content ?? '').slice(0, 100); }
      if (/^h[1-6]$/.test(n)) { flush(); level = Number(n[1]); head = ''; }
      else if (n === 'tr') { flush(); row = []; wide = []; fill(); } else if ((n === 'td' || n === 'th') && row) { cell = ''; const many = (x: string | undefined, most: number) => Math.min(most, Math.max(1, Math.floor(Number(x)) || 1)); span = [many(a.rowspan, 60), many(a.colspan, 12)]; }
      else if (BREAK.has(n)) { if (cell !== null) cell += ' '; else if (!level) flush(); }
      if (n === 'a' && a.href) { href = a.href; link = ''; }
    },
    ontext(t) { if (veil) return; if (mark) { t = raised(mark === 'ins' ? '' : now(), t, mark); mark = ''; }
      if (json !== null) { if (json.length < 200_000) json += t; return; } if (skip) return; if (inTitle) { out.title ||= tidy(t).slice(0, 300); return; } if (href) link += t; if (button !== null) button += t; else if (level) head += t; else if (cell !== null) cell += t; else if (!row) text += t; },
    onclosetag(n) {
      if (veil) { if (!--veil) put(' '); return; } if (n === 'sup' || n === 'sub' || n === 'ins') { mark = ''; if (/\d$/.test(now())) put(' '); return; }
      if (n === 'script' && json !== null) { try { find(JSON.parse(json)); } catch { /* not usable */ } json = null; return; }
      if (SKIP.has(n)) { skip = Math.max(0, skip - 1); return; } if (skip) return;
      if (n === 'button') { if (button === null) return; const t = tidy(button).slice(0, 200); button = null; if (!TITLE.test(t) || t.length > 100) return; if (cell !== null) { cell += ` ${t}`; return; } const was = out.blocks[tabs]; /* Several in a row are the tabs of one list, and what stands below may belong to any of them. */ if (was && tabs === out.blocks.length - 1) { path[real] = `${was.text}, ${t}`.slice(0, 200); was.text = path[real]!; was.where = place(); return; } path.length = Math.min(path.length, real); path[real] = t; push({ where: place(), kind: 'heading', text: t }); tabs = out.blocks.length - 1; return; }
      if (n === 'title') inTitle = false;
      if (n === 'a' && href) { if (out.links.length < 1500) out.links.push({ href: href.slice(0, 600), text: tidy(link).slice(0, 160) }); href = ''; }
      if (/^h[1-6]$/.test(n) && level) { const t = tidy(head).slice(0, 200); path.length = Math.max(0, level - 1); path[level - 1] = t; real = level; level = 0; push({ where: place(), kind: 'heading', text: t }); }
      else if ((n === 'td' || n === 'th') && cell !== null && row) { const t = tidy(cell).slice(0, 1500); cell = null; if (span[0]! > 1 && row.length < 20) held.set(row.length, { t, left: span[0]! - 1 }); if (span[1]! > 1 && t && !number(t)) wide.push([row.length, span[1]! - 1]); row.push(t); fill(); }
      else if (n === 'tr' && row) { const c = row; row = null; cell = null; if (c.length > 2) for (const [k, n] of wide.reverse()) if (c.length < 20) c.splice(k + 1, 0, ...Array<string>(n).fill(c[k]!)); if (c.some(Boolean)) push({ where: place(), kind: 'row', text: c.join(' | ').slice(0, 4000), cells: c.slice(0, 20) }); }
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
      items.sort((a, b) => a.transform[4]! - b.transform[4]!); const cells: string[] = []; const spans: [number, number][] = []; let cur = ''; let end = -1; let from = 0; let prev: { y: number; h: number; small: boolean } | null = null;
      // A wide gap means a new table column.
      for (const i of items) { const x = i.transform[4]!; const h = Math.abs(i.transform[3]!) || i.height || 10; if (end >= 0 && x - end > h * 1.1) { cells.push(tidy(cur)); spans.push([Math.round(from), Math.round(end)]); cur = ''; } else if (end >= 0 && x - end > h * 0.12 && !cur.endsWith(' ')) cur += ' '; if (!cur.trim()) from = x; /* Smaller and on another line than what it follows: a footnote or an index. */ const y: number = i.transform[5]!; const other: boolean = !!prev && cur.trim() !== '' && Math.abs(y - prev.y) > prev.h * 0.12 && h < prev.h * 0.92; const back = !!prev && prev.small && Math.abs(y - prev.y) > h * 0.12 && h > prev.h * 1.08; cur += other ? raised(cur, i.str, y > prev!.y ? 'sup' : 'sub') : back && /\d$/.test(cur) && /^\d/.test(i.str) ? ` ${i.str}` : i.str; prev = { y, h, small: other }; end = x + i.width; }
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
