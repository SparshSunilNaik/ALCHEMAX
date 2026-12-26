// A component under review: the documents that were read, what they say, and what the owner decided about each statement.
import { z } from 'zod';
import { CatalogPart, Family, Pin, RATING_UNITS, TRAITS, type Proof, type RatingKey, type TraitKey } from './catalog.ts';
import { conflicts, FACT_NAMES, factText, isRating, isTrait, needed, type Conflict, type Fact, type FactKey } from './extract.ts';

const KEYS = [...Object.keys(RATING_UNITS), ...Object.keys(TRAITS), 'dims', 'interface', 'i2cAddress'] as unknown as [FactKey, ...FactKey[]];
const Num = z.number().finite().min(-1e7).max(1e7).optional(); const Url = z.string().max(600).refine((u) => /^https?:\/\//.test(u), { message: 'Expected a web address' });
export const OriginName = z.enum(['maker', 'seller', 'third-party', 'your-file', 'you']);
export const FactSchema = z.object({
  id: z.string().max(40), key: z.enum(KEYS), min: Num, typ: Num, max: Num, text: z.string().max(300).optional(), unit: z.string().max(10), original: z.string().max(400), conditions: z.string().max(300), limit: z.enum(['absolute', 'recommended']).optional(),
  where: z.string().max(200), docId: z.string().max(40), origin: OriginName, method: z.enum(['table', 'text', 'shop-data', 'model', 'by-hand']), status: z.enum(['unreviewed', 'approved', 'corrected', 'rejected']), retrieved: z.string().max(40), note: z.string().max(300).optional(),
}).strict();
export const DocMeta = z.object({ id: z.string().max(40), title: z.string().max(300), url: Url.optional(), kind: z.enum(['page', 'pdf']), origin: OriginName, sha256: z.string().length(64), bytes: z.number().int(), pages: z.number().int().nullable(), revision: z.string().max(80).optional(), retrieved: z.string().max(40), etag: z.string().max(200).optional(), scope: z.enum(['single', 'shared', 'none']), notes: z.array(z.string().max(400)).max(12).default([]), links: z.array(z.object({ url: Url, label: z.string().max(160) }).strict()).max(16).default([]), /** Left out of the review, but kept in the history. */ replacedBy: z.string().max(40).optional() }).strict();
export type DocMeta = z.infer<typeof DocMeta>;
export const Identity = z.object({ manufacturer: z.string().trim().max(80).default(''), name: z.string().trim().max(120).default(''), mpn: z.string().trim().max(80).default(''), variant: z.string().trim().max(160).default(''), boardRevision: z.string().trim().max(80).default(''), family: Family.default('other'), /** The owner said: this is exactly the part I mean. */ confirmed: z.boolean().default(false) }).strict();
export type Identity = z.infer<typeof Identity>;
export const Dossier = z.object({ query: z.string().max(200), /** Set when an AI client started it. AI clients can only add to these. */ by: z.literal('mcp').optional(), identity: Identity, documents: z.array(DocMeta).max(20), facts: z.array(FactSchema).max(400), pins: z.object({ like: z.string().max(60).optional(), list: z.array(Pin).max(120).default([]), src: Url.optional(), basis: z.enum(['verified', 'user', 'assumption']), note: z.string().max(300).default('') }).strict().nullable().default(null), summary: z.string().max(400).default(''), log: z.array(z.object({ at: z.string().max(40), says: z.string().max(300) }).strict()).max(200).default([]) }).strict();
export type Dossier = z.infer<typeof Dossier>;
export interface DossierRow { id: string; name: string; status: 'open' | 'saved' | 'closed'; version: number; partId: string | null; projectId: string | null; created: string; updated: string; doc: Dossier }

export const ORIGIN_NAMES: Record<z.infer<typeof OriginName>, string> = { maker: 'The maker', seller: 'A shop', 'third-party': 'Somebody else', 'your-file': 'Your file', you: 'You' };
export const METHOD_NAMES: Record<Fact['method'], string> = { table: 'Read from a table by fixed rules', text: 'Read from a line of text by fixed rules', 'shop-data': 'Read from the product data of the page', model: 'Picked out by an AI model', 'by-hand': 'Entered by hand' };
export interface Review { conflicts: Conflict[]; missing: FactKey[]; approved: number; open: number; problems: string[] }
const live = (d: Dossier) => { const gone = new Set(d.documents.filter((x) => x.replacedBy).map((x) => x.id)); return d.facts.filter((f) => !gone.has(f.docId)); };
const taken = (f: Fact) => f.status === 'approved' || f.status === 'corrected';
export interface DossierEdit { identity?: Identity | undefined; summary?: string | undefined; decide?: Record<string, 'approved' | 'rejected' | 'unreviewed'> | undefined; edit?: { id: string; min?: number | undefined; typ?: number | undefined; max?: number | undefined; text?: string | undefined } | undefined; add?: { key: FactKey; min?: number | undefined; typ?: number | undefined; max?: number | undefined; text?: string | undefined; original?: string | undefined; where?: string | undefined; conditions?: string | undefined; docId?: string | undefined } | undefined; origin?: { docId: string; origin: DocMeta['origin'] } | undefined; pins?: { like?: string | undefined; list: Pin[]; src?: string | undefined } | null | undefined }
const checkValue = (key: FactKey, v: { min?: number | undefined; typ?: number | undefined; max?: number | undefined; text?: string | undefined }) => { const { min, typ, max } = v; if (isRating(key)) { if (min === undefined && typ === undefined && max === undefined) throw new Error('Enter at least one number.'); if ((min !== undefined && max !== undefined && min > max) || (typ !== undefined && ((min !== undefined && typ < min) || (max !== undefined && typ > max)))) throw new Error('These numbers are not in order.'); } else if (!v.text?.trim()) throw new Error('Enter a value.'); else if (key === 'dims' && !/^\d+(\.\d+)?( x \d+(\.\d+)?){1,2}$/.test(v.text.trim())) throw new Error('Write sizes in millimetres, like 85 x 56 x 17.'); else if (key === 'i2cAddress' && !/^0x[0-7][0-9a-f]$/i.test(v.text.trim())) throw new Error('Write the address like 0x3C.'); };
const strip = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
/** Every change the owner can make to a review. What the document said stays next to a corrected value. */
export function editDossier(d: Dossier, e: DossierEdit, lookup: (id: string) => CatalogPart | undefined, at = new Date().toISOString()): Dossier {
  const n = structuredClone(d); if (e.identity) n.identity = e.identity; if (e.summary !== undefined) n.summary = e.summary;
  if (e.origin) { const m = n.documents.find((x) => x.id === e.origin!.docId); if (!m) throw new Error('That document is not here.'); m.origin = e.origin.origin; for (const f of n.facts) if (f.docId === m.id && f.origin !== 'you') f.origin = e.origin.origin; }
  for (const [id, status] of Object.entries(e.decide ?? {})) { const f = n.facts.find((x) => x.id === id); if (!f) throw new Error('That statement is not here.'); if (status === 'approved' && isRating(f.key) && f.text !== undefined) throw new Error('The document leaves this open. Enter the value that applies to your part.'); f.status = status; }
  if (e.edit) { const f = n.facts.find((x) => x.id === e.edit!.id); if (!f) throw new Error('That statement is not here.'); checkValue(f.key, e.edit); const { min: _a, typ: _b, max: _c, text: _d, ...rest } = f; Object.assign(f, { ...rest }); delete f.min; delete f.typ; delete f.max; delete f.text; Object.assign(f, strip(isRating(f.key) ? { min: e.edit.min, typ: e.edit.typ, max: e.edit.max } : { text: e.edit.text?.trim() }), { status: 'corrected' as const }); }
  if (e.add) { const a = e.add; checkValue(a.key, a); const m = n.documents.find((x) => x.id === a.docId); if (n.facts.length >= 400) throw new Error('That is too much for one part.'); let i = n.facts.length + 1; while (n.facts.some((f) => f.id === `you-${i}`)) i++; n.facts.push(strip({ id: `you-${i}`, key: a.key, ...(isRating(a.key) ? { min: a.min, typ: a.typ, max: a.max } : { text: a.text!.trim() }), unit: isRating(a.key) ? RATING_UNITS[a.key] : a.key === 'dims' ? 'mm' : '', original: a.original ?? '', conditions: a.conditions ?? '', where: a.where ?? '', docId: m?.id ?? 'you', origin: 'you' as const, method: 'by-hand' as const, status: 'approved' as const, retrieved: at })); }
  if (e.pins !== undefined) { if (e.pins === null) n.pins = null; else { const like = e.pins.like ? lookup(e.pins.like) : undefined; if (e.pins.like && !like) throw new Error('That part is not in the library.'); const official = !!like && n.documents.some((m) => m.url === e.pins!.src && m.origin === 'maker' && !m.replacedBy); n.pins = { ...(like ? { like: like.id } : {}), list: like ? [] : e.pins.list, ...(e.pins.src ? { src: e.pins.src } : {}), basis: official ? 'verified' : 'user', note: like ? `Pins taken over from ${like.name}, because you confirmed that the layout is the same.` : 'Pins entered by hand.' }; } }
  return n;
}
/** What is still to decide. Nothing here blocks saving except an unclear identity and two values that exclude each other. */
export function review(d: Dossier): Review {
  const facts = live(d); const yes = facts.filter(taken); const have = new Set(yes.filter((f) => f.limit !== 'absolute' || f.key === 'ioMaxV').map((f) => f.key)); const problems: string[] = [];
  if (!d.identity.name.trim()) problems.push('Give the part its exact name.'); else if (!d.identity.confirmed) problems.push('Confirm that this is exactly the part you mean.');
  for (const c of conflicts(yes)) problems.push(`Two approved values exclude each other. ${c.says}. Keep one.`);
  return { conflicts: conflicts(facts), missing: needed(d.identity.family).filter((k) => !have.has(k)), approved: yes.length, open: facts.filter((f) => f.status === 'unreviewed').length, problems };
}
/** Newer documents never change what was approved. Whatever differs is listed for the owner. */
export interface Difference { key: FactKey; before: string; now: string; factId: string; kind: 'changed' | 'new' | 'gone' }
export function differences(before: Fact[], now: Fact[]): Difference[] {
  const out: Difference[] = []; const same = (a: Fact, b: Fact) => a.key === b.key && (a.limit ?? '') === (b.limit ?? '') && a.conditions === b.conditions; const multi = (k: FactKey) => isTrait(k) || k === 'interface' || k === 'i2cAddress';
  for (const f of now) { if (before.some((b) => same(b, f) && factText(b) === factText(f))) continue; const old = multi(f.key) ? undefined : before.find((b) => same(b, f)); out.push({ key: f.key, before: old ? factText(old) : '', now: factText(f), factId: f.id, kind: old ? 'changed' : 'new' }); }
  for (const b of before) if (taken(b) && !now.some((f) => same(b, f))) out.push({ key: b.key, before: factText(b), now: '', factId: b.id, kind: 'gone' });
  return out;
}

const FACES = ['gpio', 'i2c', 'spi', 'uart', 'usb', 'hdmi', 'dsi', 'csi', 'pcie', 'ethernet', 'wifi', 'bluetooth', 'analog', 'pwm', '1-wire', 'quadrature'] as const;
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\+/g, ' plus ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56);
export const partIdOf = (i: Identity, taken: (id: string) => boolean): string => { const base = (slug(i.name).length > 1 ? slug(i.name) : `part-${slug(i.mpn)}`).replace(/-+$/, '') || 'part'; let id = base; for (let n = 2; taken(id); n++) id = `${base}-${n}`; return id; };

/** Turns the approved statements into a library part. Unapproved ones are left out and listed as missing, so checks treat them as unknown. */
export function toPart(d: Dossier, id: string, dossierId: string, at: string, pinsOf: (partId: string) => CatalogPart | undefined): CatalogPart {
  const r = review(d); if (r.problems.length) throw new Error(r.problems[0]!); const facts = live(d).filter(taken); const docs = new Map(d.documents.map((x) => [x.id, x])); const notes: string[] = [];
  const proof = (f: Fact): Proof => ({ quote: f.original.slice(0, 400), where: f.where.slice(0, 200), title: (docs.get(f.docId)?.title ?? '').slice(0, 300), origin: f.origin, method: f.method, ...(f.conditions ? { conditions: f.conditions } : {}), retrieved: f.retrieved, reviewed: at });
  const src = (f: Fact) => docs.get(f.docId)?.url; const basis = (f: Fact) => (f.status === 'corrected' || f.method === 'by-hand' || f.origin === 'you' ? 'user' as const : f.origin === 'maker' && src(f) ? 'verified' as const : f.origin === 'your-file' || f.origin === 'maker' ? 'user' as const : 'reported' as const);
  const order = { verified: 0, user: 1, reported: 2 }; const best = (l: Fact[]) => [...l].sort((a, b) => order[basis(a)] - order[basis(b)] || Number(b.method === 'table') - Number(a.method === 'table'))[0]!;
  const ratings: Record<string, unknown> = {}; const traits: Record<string, unknown> = {};
  for (const key of new Set(facts.map((f) => f.key))) {
    const all = facts.filter((f) => f.key === key);
    if (isRating(key)) {
      const abs = all.filter((f) => f.limit === 'absolute' && key !== 'ioMaxV'); for (const f of abs) notes.push(`Absolute maximum, never a working value. ${FACT_NAMES[key]}: ${factText(f)}${f.conditions ? ` (${f.conditions})` : ''}.`);
      const use = all.filter((f) => !abs.includes(f) && f.text === undefined); if (!use.length) continue; const main = best(use); const more = use.filter((f) => f !== main && basis(f) === basis(main) && f.conditions === main.conditions); const v: { min?: number; typ?: number; max?: number } = {}; for (const k of ['min', 'typ', 'max'] as const) { const x = main[k] ?? more.find((f) => f[k] !== undefined)?.[k]; if (x !== undefined) v[k] = x; }
      for (const f of use) if (f !== main && !more.includes(f)) notes.push(`${FACT_NAMES[key]} according to ${ORIGIN_NAMES[f.origin].toLowerCase()}${f.conditions ? ` (${f.conditions})` : ''}: ${factText(f)}.`);
      ratings[key] = { ...v, basis: basis(main), ...(src(main) ? { src: src(main) } : {}), ...(main.limit ? { limit: main.limit } : {}), ...(key === 'recommendedSupplyMa' ? { note: 'What the power supply should be able to deliver. The part itself draws less.' } : main.conditions ? { note: main.conditions } : {}), from: proof(main) };
    } else if (isTrait(key)) { const main = best(all); const text = [...new Set(all.map((f) => f.text ?? ''))].filter(Boolean).join('; ').slice(0, 300); if (text) traits[key as TraitKey] = { text, basis: basis(main), ...(src(main) ? { src: src(main) } : {}), from: proof(main) }; }
  }
  const size = facts.filter((f) => f.key === 'dims'); let dims: unknown; if (size.length) { const f = best(size); const [l, w, h] = (f.text ?? '').split(' x ').map(Number); if (l && w) dims = { l, w, ...(h ? { h } : {}), basis: basis(f), ...(src(f) ? { src: src(f) } : {}), ...(f.note ? { note: f.note } : {}), from: proof(f) }; }
  const like = d.pins?.like ? pinsOf(d.pins.like) : undefined; const pins = like ? like.pins : d.pins?.list ?? []; const seen = new Map<string, string>(); for (const x of r.missing) seen.set(x, FACT_NAMES[x]); if (!pins.length) seen.set('pins', 'Pins');
  const main = d.documents.find((x) => x.origin === 'maker' && x.url && x.kind === 'page' && !x.replacedBy) ?? d.documents.find((x) => x.url && !x.replacedBy); const pdf = d.documents.find((x) => x.kind === 'pdf' && x.url && !x.replacedBy); const official = facts.length > 0 && facts.filter((f) => isRating(f.key)).every((f) => basis(f) === 'verified');
  return CatalogPart.parse({
    id, family: d.identity.family, name: d.identity.name, manufacturer: d.identity.manufacturer || 'unknown', mpn: d.identity.mpn || 'unknown', variant: d.identity.variant, revision: d.identity.boardRevision || 'unknown', summary: d.summary || `${d.identity.name}, added from ${d.documents.length === 1 ? 'one document' : `${d.documents.length} documents`} after review.`,
    ...(main?.url ? { sourceUrl: main.url } : {}), ...(pdf?.url ? { datasheetUrl: pdf.url } : {}), ratings, interfaces: [...new Set(facts.filter((f) => f.key === 'interface').map((f) => f.text!).filter((x) => (FACES as readonly string[]).includes(x)))], i2cAddresses: [...new Set(facts.filter((f) => f.key === 'i2cAddress').map((f) => parseInt(f.text ?? '', 16)).filter((n) => n >= 3 && n <= 0x77))].slice(0, 16),
    pins, pinsBasis: pins.length ? (d.pins!.basis === 'verified' && d.pins!.src ? 'verified' : d.pins!.basis === 'verified' ? 'user' : d.pins!.basis) : 'unknown', ...(d.pins?.src ? { pinsSrc: d.pins.src } : {}), ...(dims ? { dims } : {}), confidence: official && !r.missing.length ? 'official-docs' : official ? 'partial' : 'unverified', lastVerified: at.slice(0, 10),
    notes: [...(d.pins?.note && pins.length ? [d.pins.note] : []), ...notes].map((n) => n.slice(0, 400)).slice(0, 12), ...(Object.keys(traits).length ? { traits } : {}),
    research: { dossierId, approved: at, documents: d.documents.filter((x) => !x.replacedBy).map((x) => ({ title: x.title, ...(x.url ? { url: x.url } : {}), sha256: x.sha256, pages: x.pages, origin: x.origin, retrieved: x.retrieved, ...(x.revision ? { revision: x.revision } : {}) })), missing: [...seen.values()].slice(0, 30) },
  });
}
export type { Conflict, Fact, FactKey, RatingKey };
