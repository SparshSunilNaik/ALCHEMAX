// The one door to a design. Whoever changes a project, by hand, by a proposal, through another program, by undo, from an old revision or from a file, passes here, and every check runs every time.
// What differs between the ways is written down in one table and nowhere else: a new way has to say what it does about each check, or it does not compile.
import { isDeepStrictEqual } from 'node:util';
import { standing } from './replace.ts';
import { emptyDoc, ProjectDoc, type CheckItem } from './project.ts';
import { settleReviews, stops, type Stop } from './verdict.ts';
import type { Lookup } from './wiring.ts';

/** How a design comes to be written. */
export type Way = 'edit' | 'proposal' | 'program' | 'model' | 'system' | 'undo' | 'restore' | 'record' | 'create' | 'import';
interface Rule {
  /** Everything it adds counts as a suggestion of an AI, whatever it says about itself. */ suggest: boolean;
  /** "Reviewed" on a wire: "ask" refuses a new mark that does not hold, "drop" takes away every mark that does not hold. */ marks: 'ask' | 'drop';
  /** A check that is ticked needs its evidence: "ask" refuses, "drop" opens the check again. */ proofs: 'ask' | 'drop';
  /** A confirmed incompatibility that was not there before: "refuse" never lets it in, "read" wants a person to have read it when it comes from a decision and not from a fact that was found out, "tell" lets it in and says so, because the design existed before. */ clash: 'refuse' | 'read' | 'tell';
}
export const WAYS: Record<Way, Rule> = {
  edit: { suggest: false, marks: 'ask', proofs: 'ask', clash: 'read' },
  proposal: { suggest: false, marks: 'ask', proofs: 'ask', clash: 'read' },
  program: { suggest: true, marks: 'ask', proofs: 'ask', clash: 'refuse' },
  model: { suggest: true, marks: 'ask', proofs: 'ask', clash: 'refuse' },
  system: { suggest: false, marks: 'ask', proofs: 'ask', clash: 'refuse' },
  undo: { suggest: false, marks: 'drop', proofs: 'drop', clash: 'tell' },
  restore: { suggest: false, marks: 'drop', proofs: 'drop', clash: 'tell' },
  record: { suggest: false, marks: 'ask', proofs: 'ask', clash: 'tell' },
  create: { suggest: false, marks: 'drop', proofs: 'drop', clash: 'tell' },
  import: { suggest: false, marks: 'drop', proofs: 'drop', clash: 'tell' },
};

/** Why a change was not made. `stops` are the incompatibilities that somebody has to read first. */
export class GateError extends Error { status: number; stops: Stop[]; constructor(message: string, status = 409, list: Stop[] = []) { super(message); this.status = status; this.stops = list; } }
export interface Passed { doc: ProjectDoc; /** Confirmed incompatibilities that came in with this change. */ came: Stop[] }

/** What the rules look at. Where a part is drawn, what it costs and what somebody wrote beside it changes no result. */
const electrical = (d: ProjectDoc) => [d.rails.map(({ note: _n, ...r }) => r), d.connections.map(({ note: _n, status: _s, ...c }) => c), d.parts.map(({ x: _x, y: _y, note: _n, quotes: _q, unitCost: _u, costBasis: _c, role: _r, ...p }) => p)];
/** What somebody decides, without what they only found out. The true limit of a supply is a fact: whoever enters it must not be asked to keep the wrong one. */
const decided = (d: ProjectDoc) => [d.rails.map(({ maxMa: _m, limitBasis: _l, efficiencyPct: _e, basis: _b, note: _n, ...r }) => r), d.connections.map(({ note: _n, status: _s, basis: _b, ...c }) => c), d.parts.map((p) => [p.ref, p.componentId, p.railId, p.qty, p.ohms, p.farads, p.i2cAddress, p.status])];
const list = (l: Stop[]) => `${l.slice(0, 3).map((f) => f.title).join('. ')}.${l.length > 3 ? ` And ${l.length - 3} more.` : ''}`;

/** Checks one change and gives the design that may be stored. `proof` says what is wrong with the evidence of a ticked check, and null when it holds. */
export function pass(before: ProjectDoc | null, raw: unknown, way: Way, o: { lookup: Lookup; proof: (c: CheckItem, after: ProjectDoc, /** The design it held for until now. */ was?: ProjectDoc | null) => string | null; /** Incompatibilities that the owner has read. */ seen?: string[] }): Passed {
  const rule = WAYS[way]; let doc = ProjectDoc.parse(raw); if (rule.suggest) doc = ProjectDoc.parse(restrainAgent(before ?? emptyDoc(doc.name), doc));
  const kept = (c: CheckItem) => !!before && isDeepStrictEqual(before.checks.find((x) => x.id === c.id), c); const swapped = !!before && !isDeepStrictEqual(standing(before), standing(doc));
  doc = { ...doc, checks: doc.checks.map((c) => { if (c.status !== 'pass' || !c.evidenceId || (rule.proofs === 'ask' && kept(c) && !swapped)) return c; /* A check that was passed with another part in place is open again, whoever changed the part and however. */ const old = rule.proofs === 'ask' && kept(c); const no = o.proof(c, doc, kept(c) ? before : null); if (!no || old && o.proof(c, before!, before) !== null) return c; if (rule.proofs === 'ask' && !old) throw new GateError(no, 400); const { evidenceId: _e, ...x } = c; return { ...x, status: 'pending' as const }; }) };
  const no = settleReviews(rule.marks === 'drop' ? null : before, doc, o.lookup); if (no) throw new GateError(no);
  if (before && isDeepStrictEqual(electrical(before), electrical(doc))) return { doc, came: [] };
  const came = stops(before ?? { ...doc, parts: [], connections: [], rails: [] }, doc, o.lookup); const fresh = came.filter((f) => !o.seen?.includes(f.key));
  /* A program has read nothing in the name of the owner. */ if (came.length && rule.clash === 'refuse') throw new GateError(`This would bring a confirmed incompatibility into the design: ${list(came)} Nothing was changed. Hand it in as a proposal, so that the owner can read it first.`, 409, came);
  if (fresh.length && rule.clash === 'read' && !(way === 'edit' && before && isDeepStrictEqual(decided(before), decided(doc)))) throw new GateError(`This would bring a confirmed incompatibility into the design: ${list(fresh)} Nothing was changed. Read it first, and confirm that you have.`, 409, fresh);
  return { doc, came };
}

/** What an AI client may write. Whatever it adds or edits is stored as an unapproved AI suggestion. */
export function restrainAgent(before: ProjectDoc, after: ProjectDoc): ProjectDoc {
  const d = structuredClone(after);
  const mark = <T extends object>(old: T[], list: T[], idOf: (x: T) => string, demote: (x: T, prev: T | undefined) => T): T[] =>
    list.map((x) => { const prev = old.find((o) => idOf(o) === idOf(x)); return prev && isDeepStrictEqual(prev, x) ? x : demote(x, prev); });
  const claim = <T extends { id: string; basis: string; status: string; source?: string | undefined }>(o: T[], l: T[]) => mark(o, l, (x) => x.id, (x, p) => { /* A source stood for the old words. It does not vouch for new ones. */ const { source: _s, ...rest } = x; return { ...(p && 'text' in x && 'text' in p && x.text !== p.text && x.source === p.source ? rest : x), basis: 'ai', status: 'proposed' } as typeof x; });
  d.requirements = claim(before.requirements, d.requirements);
  d.unknowns = claim(before.unknowns, d.unknowns);
  for (const k of ['electrical', 'software', 'mechanical'] as const) d.architecture[k] = claim(before.architecture[k], d.architecture[k]);
  d.parts = mark(before.parts, d.parts, (x) => x.ref, (x, p) => { const { quotes: _q, ...rest } = x; return { ...rest, ...(p?.quotes ? { quotes: p.quotes } : {}), basis: 'ai', status: 'proposed', currentBasis: x.typMa !== p?.typMa || x.peakMa !== p?.peakMa || !p ? x.typMa === undefined && x.peakMa === undefined ? 'unknown' : 'ai' : p.currentBasis, costBasis: x.unitCost !== p?.unitCost || !p ? x.unitCost === undefined ? 'unknown' : 'ai' : p.costBasis }; });
  d.connections = mark(before.connections, d.connections, (x) => x.id, (x) => ({ ...x, basis: 'ai', status: 'provisional' }));
  d.rails = mark(before.rails, d.rails, (x) => x.id, (x, p) => { /* A new current limit says nothing about the voltage. */ const { limitBasis: _l, ...rest } = x; const had = p?.limitBasis ?? p?.basis; const same = p && isDeepStrictEqual({ ...rest, limitBasis: undefined, maxMa: undefined, note: undefined, basis: undefined }, { ...p, limitBasis: undefined, maxMa: undefined, note: undefined, basis: undefined }) ? p.basis : undefined; const limit = x.maxMa === undefined ? undefined : x.maxMa === p?.maxMa ? had : 'ai'; const basis = same ?? 'ai'; return { ...rest, basis, ...(limit && limit !== basis ? { limitBasis: limit } : {}) }; });
  d.blocks = mark(before.blocks, d.blocks, (x) => x.id, (x) => ({ ...x, basis: 'ai' }));
  d.envelope = mark(before.envelope, d.envelope, (x) => x.id, (x, p) => { const { measured: _m, ...rest } = x; return { ...rest, basis: 'ai', ...(p?.measured ? { measured: p.measured } : {}) }; });
  d.risks = mark(before.risks, d.risks, (x) => x.id, (x, p) => ({ ...x, basis: 'ai', status: p?.status ?? 'open' }));
  d.checks = mark(before.checks, d.checks, (x) => x.id, (x, p) => { const { evidenceId: _e, ...rest } = x; return { ...rest, by: 'ai' as const, status: p?.status ?? 'pending', ...(p?.evidenceId ? { evidenceId: p.evidenceId } : {}) }; });
  d.steps = mark(before.steps, d.steps, (x) => x.id, (x, p) => ({ ...x, basis: 'ai', done: p?.done ?? false }));
  d.annotations = mark(before.annotations, d.annotations, (x) => x.id, (x, p) => ({ ...x, basis: 'ai', status: p?.status ?? 'open' }));
  d.milestones = mark(before.milestones, d.milestones, (x) => x.id, (x, p) => ({ ...x, basis: 'ai', status: p?.status ?? 'open' }));
  d.circuits = mark(before.circuits, d.circuits, (x) => x.id, (x) => ({ ...x, basis: 'ai' }));
  d.placement = before.placement; // how the table looks is the owner's business
  d.concepts = mark(before.concepts, d.concepts, (x) => x.id, (x, p) => ({ ...x, status: p?.status ?? 'candidate', parts: x.parts.map((q) => (p?.parts.some((o) => isDeepStrictEqual(o, q)) ? q : { ...q, basis: 'ai' })), facts: x.facts.map((q) => (p?.facts.some((o) => isDeepStrictEqual(o, q)) ? q : { ...q, basis: 'ai' })) }));
  if (d.enclosure && !isDeepStrictEqual(before.enclosure, d.enclosure)) d.enclosure = { ...d.enclosure, basis: 'ai', fitGapBasis: before.enclosure && d.enclosure.fitGap === before.enclosure.fitGap ? before.enclosure.fitGapBasis : 'ai', boards: mark(before.enclosure?.boards ?? [], d.enclosure.boards, (x) => x.id, (x) => ({ ...x, basis: 'ai' })), cutouts: mark(before.enclosure?.cutouts ?? [], d.enclosure.cutouts, (x) => x.id, (x) => ({ ...x, basis: 'ai' })) };
  return d;
}
