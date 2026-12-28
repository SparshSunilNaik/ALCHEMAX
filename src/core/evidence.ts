// How far a value has come, from a page that a stranger wrote to a number the checks may use. The state is worked out here, from the review, and is stored nowhere, so nothing can claim one.
import { conflicts } from './contradict.ts';
import { factText, isRating, type Fact, type FactKey } from './extract.ts';
import type { Basis, CatalogPart } from './catalog.ts';
import type { DocMeta, Dossier } from './research.ts';

export const STATES = {
  source: { label: 'Source, nothing taken from it', says: 'A document that was read. What strangers write is not true because it is written.' },
  candidate: { label: 'Not clear, needs you', says: 'A line speaks of this, but it could not be read with certainty. It holds no number, and only a person can enter one.' },
  parsed: { label: 'Read, without its line', says: 'A value whose wording in the document is not on record.' },
  linked: { label: 'Read, with its line', says: 'A value with the wording, the place and the document it came from. Nobody has looked at it yet.' },
  checked: { label: 'Two sources say the same', says: 'Another document from somewhere else gives the same value. That is no review.' },
  reviewed: { label: 'Reviewed by you', says: 'You approved it, or entered it yourself.' },
  conflicting: { label: 'Contradicted', says: 'Another statement excludes this one. Nothing is chosen for you.' },
  invalid: { label: 'No longer counts', says: 'It was rejected, or its document was replaced. It is kept as history.' },
  unknown: { label: 'Unknown', says: 'No document says anything about it.' },
} as const;
export type State = keyof typeof STATES;
export type Who = 'reader' | 'source' | 'owner' | 'program';
/** Every step there is, and who can cause it. A program and a model only bring lines: what they hand in is read again by the same fixed rules, so they cause no step of their own. */
export const STEPS: { from: State; to: State; by: Who }[] = [
  { from: 'unknown', to: 'candidate', by: 'reader' }, { from: 'unknown', to: 'parsed', by: 'reader' }, { from: 'unknown', to: 'linked', by: 'reader' },
  { from: 'linked', to: 'checked', by: 'source' }, { from: 'checked', to: 'linked', by: 'source' },
  ...(['candidate', 'parsed', 'linked', 'checked', 'conflicting', 'invalid', 'unknown'] as const).map((from) => ({ from, to: 'reviewed' as const, by: 'owner' as const })),
  ...(['parsed', 'linked', 'checked', 'reviewed'] as const).map((from) => ({ from, to: 'conflicting' as const, by: 'source' as const })),
  /* The owner rejected the statement on the other side. */ ...(['parsed', 'linked', 'checked'] as const).map((to) => ({ from: 'conflicting' as const, to, by: 'owner' as const })),
  ...(['candidate', 'parsed', 'linked', 'checked', 'reviewed', 'conflicting'] as const).map((from) => ({ from, to: 'invalid' as const, by: 'owner' as const })),
  ...(['candidate', 'parsed', 'linked', 'checked', 'conflicting'] as const).flatMap((to) => (['reviewed', 'invalid'] as const).map((from) => ({ from, to, by: 'owner' as const }))),
];

const site = (m: DocMeta | undefined) => { try { return m?.url ? new URL(m.url).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
/** Two documents are independent when neither the file nor the site nor the kind of author is the same. Ten shops that copied one page would otherwise count as ten witnesses. */
const apart = (a: DocMeta | undefined, b: DocMeta | undefined) => !!a && !!b && a.sha256 !== b.sha256 && a.origin !== b.origin && (site(a) !== site(b) || !site(a));
/** What a statement has come to, seen from the whole review. */
export function stateOf(d: Dossier, f: Fact, clash = new Set(conflicts(d.facts.filter((x) => !d.documents.some((m) => m.id === x.docId && m.replacedBy))).flatMap((c) => (c.kind === 'conditions' ? [] : c.facts)))): State {
  const doc = (x: Fact) => d.documents.find((m) => m.id === x.docId); if (f.status === 'rejected' || doc(f)?.replacedBy) return 'invalid'; if (clash.has(f.id)) return 'conflicting'; if (f.status === 'approved' || f.status === 'corrected') return 'reviewed';
  if (isRating(f.key) && f.text !== undefined) return 'candidate'; if (!f.original.trim() || !f.where.trim() || !doc(f)) return 'parsed';
  return d.facts.some((x) => x !== f && x.key === f.key && x.limit === f.limit && x.conditions === f.conditions && x.status !== 'rejected' && x.method !== 'by-hand' && !doc(x)?.replacedBy && factText(x) === factText(f) && apart(doc(x), doc(f))) ? 'checked' : 'linked';
}
/** The state of a property: the best statement about it that holds, and a contradiction before everything else. */
export function standing(d: Dossier, key: FactKey): State { const clash = new Set(conflicts(d.facts.filter((x) => !d.documents.some((m) => m.id === x.docId && m.replacedBy))).flatMap((c) => (c.kind === 'conditions' ? [] : c.facts))); const l = d.facts.filter((f) => f.key === key).map((f) => stateOf(d, f, clash)); return (['conflicting', 'reviewed', 'checked', 'linked', 'parsed', 'candidate', 'invalid'] as const).find((s) => l.includes(s)) ?? 'unknown'; }

/** What an approved statement is worth in the library. "Verified" is only what the maker says at an address that anybody can open again, unchanged by hand. This is the one place that gives it. */
export const worth = (f: { origin: string; own?: boolean | undefined; status?: string | undefined; method?: string | undefined }, m: { origin: string; url?: string | undefined } | undefined): 'verified' | 'user' | 'reported' => (f.status === 'corrected' || f.own || f.method === 'by-hand' || f.origin === 'you' ? 'user' : f.origin === 'maker' && (!m || m.origin === 'maker') && m?.url ? 'verified' : f.origin === 'your-file' || f.origin === 'maker' ? 'user' : 'reported');

const flat = (s: string) => s.normalize('NFKC').replace(/[‐-―−]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
/** Where a wording stands in a document, or null. Words that somebody typed or a model wrote are not the words of a document until they are found there. */
export function quoteIn(blocks: { text: string; where: string }[], quote: string): string | null { const q = flat(quote); return q.length < 3 ? null : blocks.find((b) => flat(b.text).includes(q))?.where ?? null; }

/** Another version of a part is another part. What was approved for the first one waits again, and what the owner entered stays, because it is their word about the part in front of them. */
export function elsewhere(was: Dossier['identity'], is: Dossier['identity']): string | null { const of = [['manufacturer', 'maker'], ['mpn', 'part number'], ['variant', 'version'], ['boardRevision', 'board revision']] as const; const n = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, ''); /* What was not known before and is known now also says which part it is. */ return of.find(([k]) => n(was[k]) !== n(is[k]) && (k !== 'manufacturer' || was[k].trim()))?.[1] ?? null; }

/** A part that came from the form of a page and not from a review. It can say what the owner says and nothing more: "verified" stays only where the library had the very same value as verified before. */
export function byHand(p: CatalogPart, before: CatalogPart | undefined): CatalogPart {
  /* Under another name, number or version it is another part, and nothing was verified for that one. */ const old = before && (['name', 'manufacturer', 'mpn', 'variant', 'revision'] as const).some((k) => (p[k] ?? '').trim().toLowerCase() !== (before[k] ?? '').trim().toLowerCase()) ? undefined : before;
  const n = structuredClone(p); const same = (a: unknown, b: unknown) => a !== undefined && JSON.stringify(a) === JSON.stringify(b); const down = <T extends { basis: Basis; from?: unknown }>(x: T, o: unknown): T => { if (same(x, o)) return x; const { from: _f, ...rest } = x; return { ...rest, basis: x.basis === 'verified' || x.basis === 'calculated' ? 'user' : x.basis } as T; };
  for (const k of Object.keys(n.ratings) as (keyof typeof n.ratings)[]) n.ratings[k] = down(n.ratings[k]!, old?.ratings[k]); if (n.traits) for (const k of Object.keys(n.traits) as (keyof typeof n.traits)[]) n.traits[k] = down(n.traits[k]!, old?.traits?.[k]);
  if (n.dims) n.dims = down(n.dims, old?.dims); if (n.fits) n.fits = down(n.fits, old?.fits); /* These carry the words of a document, and a form cannot know them. */ for (const k of ['support', 'routes', 'sheet', 'research'] as const) if (!same(n[k], old?.[k])) delete n[k];
  if (!(same(n.pins, old?.pins) && n.pinsBasis === old?.pinsBasis && same(n.pinsSrc ?? null, old?.pinsSrc ?? null))) { if (n.pinsBasis === 'verified' || n.pinsBasis === 'calculated') n.pinsBasis = 'user'; delete n.pinsFrom; } if (n.confidence !== old?.confidence || !same(n.ratings, old?.ratings) || !same(n.pins, old?.pins)) n.confidence = 'unverified'; if (n.confidence === 'unverified' && n.lastVerified !== old?.lastVerified) delete n.lastVerified;
  return n;
}
