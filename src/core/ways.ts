// Different ways to build one idea. Every way is a complete draft made by the same rules, and the comparison only repeats what is in those drafts.
// No way is called the best one, because prices, sizes and currents are often not on record.
import { peakText, railBudgets, typText } from './budget.ts';
import { isController, ratingText, type Basis, type CatalogPart } from './catalog.ts';
import { runChecks } from './checks.ts';
import { alive, brief } from './explain.ts';
import { draftIdea, setUp } from './idea.ts';
import { wantsComputer } from './invention.ts';
import type { OwnedRow } from './owned.ts';
import type { ProjectDoc } from './project.ts';
import { and, count, type Block, type Cell } from './talk.ts';

export interface Way { id: string; title: string; why: string; board: string | null; also: string[]; doc: ProjectDoc; now: boolean; /** Parts the owner named or has. */ had: number; /** What was asked for and cannot be done this way, by its documents. */ gone: string[] }
type Lookup = (id: string | undefined) => CatalogPart | undefined;
const linux = (p: CatalogPart) => p.family === 'raspberry-pi' || p.family === 'computer';
const free = (p: CatalogPart, doc: ProjectDoc) => { const used = new Set(doc.connections.flatMap((c) => [c.from, c.to]).filter((e) => e.ref === 'U1').map((e) => e.pin)); return p.pins.filter((x) => x.role === 'signal' && !x.reserved && x.fns.includes('gpio') && !used.has(x.name)).length; };

/** At most four ways that really differ: one small board, a small computer, a strong one, and a computer with a helper. */
export function waysOf(text: string, parts: CatalogPart[], owned: OwnedRow[], now: { board?: string; also?: string[] } = {}): Way[] {
  const s = setUp(text, parts, owned, now); const base = draftIdea(text, parts, owned, now); const mine = new Set(owned.map((o) => o.doc.componentId)); const boards = parts.filter((p) => isController(p) && p.pins.length > 0); const radio = base.doc.requirements.some((r) => /Wi-Fi|Bluetooth/.test(r.text)) && !s.guide.offline;
  const had = new Set(s.have.map((h) => h.componentId)); const rank = (p: CatalogPart) => (had.has(p.id) ? 8 : 0) + (mine.has(p.id) ? 4 : 0) + (radio && p.interfaces.includes('wifi') ? 2 : 0) + (/devkitc v4|pico(?! 2)/i.test(p.name) ? 1 : 0); const best = (f: (p: CatalogPart) => boolean) => boards.filter(f).sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name))[0];
  const big = wantsComputer(s.idea.wish); const look = (id: string | undefined) => parts.find((p) => p.id === id); const words = s.have.filter((h) => !h.componentId).map((h) => h.name.toLowerCase()); const count1 = (d: ProjectDoc) => alive(d).filter((p) => (p.componentId ? had.has(p.componentId) || mine.has(p.componentId) : p.basis === 'user') || words.some((w) => ` ${p.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${w.replace(/[^a-z0-9]+/g, ' ')} `))).length;
  const SAYS = { small: 'One small board that starts at once and does one job.', little: 'A small computer. It runs Linux and stays compact.', strong: 'A full computer. It runs Linux with room for more programs.', split: 'A computer for the programs, and a small board for knobs, keys and lights.' };
  const make = (id: string, why: string, board: string | null, also: string[], doc: ProjectDoc, now: boolean): Way => { const lead = doc.parts.find((p) => p.role === 'Main controller'); const more = doc.parts.filter((p) => p.role === 'Controls and small displays' || p.role === 'Second board'); return { id, title: lead?.componentId || lead?.basis === 'user' ? [lead, ...more].map((p) => brief(p.name)).join(' and ') : 'No board chosen', why, board, also, doc, now, had: count1(doc), gone: missing(doc, big, look) }; };
  const lead = base.doc.parts.find((p) => p.role === 'Main controller'); const first = make('now', !lead?.componentId ? 'The board you named. Its documents have not been read yet.' : s.guide.also?.length ? SAYS.split : !linux(look(lead.componentId)!) ? SAYS.small : /zero/i.test(lead.name) ? SAYS.little : SAYS.strong, lead?.componentId ?? now.board ?? null, s.guide.also ?? [], base.doc, true);
  const small = best((p) => !linux(p) && (!radio || p.interfaces.includes('wifi'))); const little = best((p) => linux(p) && /zero/i.test(p.name)); const strong = best((p) => linux(p) && !/zero/i.test(p.name));
  const plan: [string, string, CatalogPart | undefined, string[]][] = [['small', SAYS.small, small, []], ['little', SAYS.little, little, []], ['strong', SAYS.strong, strong, []], ['split', SAYS.split, big ? strong : little, small ? [small.id] : []]];
  const out = [first]; const key = (b: string | null, a: string[]) => [b ?? '', ...a].join('+'); const seen = new Set([key(first.board, first.also)]);
  for (const [id, why, p, also] of plan) { if (!p || (id === 'split' && !also.length)) continue; const k = key(p.id, also); if (seen.has(k)) continue; seen.add(k); const d = draftIdea(text, parts, owned, { board: p.id, also }); out.push(make(id, why, p.id, also, d.doc, false)); }
  // An idea without a word about a computer does not need the strongest one beside the small one.
  return out.filter((w) => big || w.id !== 'strong' || out.length < 4).slice(0, 4);
}
const missing = (d: ProjectDoc, big: boolean, l: Lookup) => { const m = l(d.parts.find((p) => p.role === 'Main controller')?.componentId); const net = d.requirements.some((r) => /over Wi-Fi/.test(r.text)); return [...(m && big && !linux(m) ? ['Runs no desktop, browser or large screen'] : []), ...(m && net && !m.interfaces.includes('wifi') ? ['Has no Wi-Fi of its own'] : [])]; };
export function waysBlocks(ways: Way[], lookup: Lookup): Block[] {
  const main = (w: Way) => lookup(w.doc.parts.find((p) => p.role === 'Main controller')?.componentId); const chk = ways.map((w) => runChecks(w.doc, lookup).counts); const c = (v: string, basis?: Basis, src?: string): Cell => ({ v, ...(basis ? { basis } : {}), ...(src ? { src } : {}) }); const open = ways.map((w) => alive(w.doc).filter((p) => !p.componentId).length);
  const row = (name: string, f: (w: Way, i: number) => Cell) => ({ name, cells: ways.map(f) });
  const rows = [
    row('What it is', (w) => c(w.why)), row('What it cannot do', (w) => (w.gone.length ? c(w.gone.join('. '), 'calculated') : c('Nothing you asked for is ruled out by its documents'))),
    row('Parts you named or have', (w) => c(`${w.had} of ${alive(w.doc).length}`)), row('Parts still to choose', (_w, i) => c(open[i] ? String(open[i]) : 'None')),
    row('Current on the 5 V input', (w) => { const b = railBudgets(w.doc, lookup).find((x) => x.rail.id === 'v5'); const out = alive(w.doc).filter((p) => !p.railId && isController(lookup(p.componentId))).map((p) => brief(p.name)); return b ? c(`Typical ${typText(b)}, peak ${peakText(b)}${out.length ? `. ${and(out)} comes on top, because its supply is not settled` : ''}`, 'calculated') : c('unknown', 'unknown'); }),
    row('Supply the maker recommends', (w) => { const r = main(w)?.ratings.recommendedSupplyMa; return r ? c(ratingText('recommendedSupplyMa', r), r.basis, r.src) : c('unknown', 'unknown'); }),
    row('Size of the main board', (w) => { const d = main(w)?.dims; return d && d.basis !== 'unknown' ? c(`${d.l} × ${d.w} mm`, d.basis, d.src) : c('unknown', 'unknown'); }),
    row('Wires planned', (w) => c(String(w.doc.connections.length), 'calculated')), row('Free signal pins', (w) => { const p = main(w); return p?.pins.length ? c(String(free(p, w.doc)), 'calculated') : c('unknown', 'unknown'); }),
    row('Software', (w) => { const p = main(w); return c(p ? (linux(p) ? `Linux with your own programs. It has to be shut down properly${w.also.length ? ', and the small board needs firmware as well' : ''}` : 'One firmware for the small board') : 'Depends on the board', 'assumption'); }),
    row('Price', () => c('unknown', 'unknown')), row('Rules', (_w, i) => c(`${count(chk[i]!.error, 'error')}, ${chk[i]!.unknown} undecided`, 'calculated')), row('Open questions', (w) => c(String(w.doc.unknowns.length))), row('First risk', (w) => { const r = [...w.doc.risks].sort((a, b) => b.likelihood * b.impact - a.likelihood * a.impact)[0]; return c(r?.title ?? 'None noted', 'assumption'); }),
  ];
  // Rows that say the same everywhere help nobody to choose. They move below the table.
  const same = rows.filter((r) => ways.length > 1 && r.cells.every((x) => x.v === r.cells[0]!.v)); const differ = rows.filter((r) => !same.includes(r));
  // A way that cannot do the job is not praised for being small.
  const least = (all: (number | null)[]): string | null => { const v = all.map((x, i) => (ways[i]!.gone.length ? null : x)); const n = v.filter((x): x is number => x !== null); if (n.length < 2) return null; const m = Math.min(...n); const i = v.indexOf(m); return v.filter((x) => x === m).length === 1 ? ways[i]!.title : null; };
  const says = [['Fewest open parts', least(open)], ['Smallest main board', least(ways.map((w) => { const d = main(w)?.dims; return d && d.basis !== 'unknown' ? d.l * d.w : null; }))], ['Fewest wires', least(ways.map((w) => (w.doc.connections.length ? w.doc.connections.length : null)))], ['Most of it named or owned already', least(ways.map((w) => alive(w.doc).length - w.had))]].filter((x): x is [string, string] => !!x[1]);
  const lost = ways.filter((w) => w.gone.length).map((w) => w.title);
  return [{ t: 'say', text: `${count(ways.length, 'way')} to build it. ${says.map(([a, b]) => `${a}: ${b}.`).join(' ')} ${lost.length ? `${and(lost)} cannot do all you asked for. ` : ''}No price is on record, and not every current is known, so I do not call one of them the best.`.replace(/\s+/g, ' ') }, { t: 'table', title: 'The ways side by side', cols: ways.map((w) => `${w.title}${w.now ? ', the draft' : ''}`), rows: differ, note: `Each column was drafted in full by the same rules. All of them are concepts.${same.length ? ` The same in every way: ${same.map((r) => `${r.name.toLowerCase()}, ${r.cells[0]!.v.charAt(0).toLowerCase()}${r.cells[0]!.v.slice(1)}`).join('; ')}.` : ''}` }, { t: 'do', buttons: ways.filter((w) => !w.now && w.board).map((w) => ({ label: `Draft it with ${w.title}`, do: { act: 'say' as const, text: `Draft it with ${w.title}` } })) }];
}
