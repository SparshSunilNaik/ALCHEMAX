// The one door to a design. Whoever changes a project, by hand, by a proposal, through another program, by undo, from an old revision or from a file, passes here, and every check runs every time.
// What differs between the ways is written down in one table and nowhere else: a new way has to say what it does about each check, or it does not compile.
import { isDeepStrictEqual } from 'node:util';
import { emptyDoc, ProjectDoc, type CheckItem } from './project.ts';
import { settleReviews, stops, type Stop } from './verdict.ts';
import type { Lookup } from './wiring.ts';

/** How a design comes to be written. */
export type Way = 'edit' | 'proposal' | 'program' | 'model' | 'system' | 'undo' | 'restore' | 'record' | 'create' | 'import';
interface Rule {
  /** Everything it adds counts as a suggestion of an AI, whatever it says about itself. */ suggest: boolean;
  /** "Reviewed" on a wire: "ask" refuses a new mark that does not hold, "drop" takes away every mark that does not hold. */ marks: 'ask' | 'drop';
  /** "ask" takes a pass only from a tick of the owner, and never from a design that is saved as a whole. "drop" brings back what the older design says, and opens what does not hold. */ proofs: 'ask' | 'drop';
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
const electrical = (d: ProjectDoc) => [d.rails.map(({ note: _n, ...r }) => r), d.connections.map(({ note: _n, status: _s, ...c }) => c), d.parts.map(({ x: _x, y: _y, note: _n, quotes: _q, unitCost: _u, costBasis: _c, role: _r, ...p }) => p), /* Where things sit counts as well: a part outside its housing is found by the same gate. */ d.mechanical, d.enclosure];
/** What somebody decides, without what they only found out. The true limit of a supply is a fact: whoever enters it must not be asked to keep the wrong one. */
const decided = (d: ProjectDoc) => [d.rails.map(({ maxMa: _m, limitBasis: _l, efficiencyPct: _e, basis: _b, note: _n, ...r }) => r), d.connections.map(({ note: _n, status: _s, basis: _b, ...c }) => c), d.parts.map((p) => [p.ref, p.componentId, p.railId, p.qty, p.ohms, p.farads, p.i2cAddress, p.status]), d.mechanical, d.enclosure];
const list = (l: Stop[]) => `${l.slice(0, 3).map((f) => f.title).join('. ')}.${l.length > 3 ? ` And ${l.length - 3} more.` : ''}`;

/** What is wrong with a ticked check. `tick` says it to somebody who ticks it now, `says` to somebody who finds it open again. `old` means that nobody wrote down what it stands on. */
export interface Problem { says: string; tick: string; old?: true }
export interface Judge { /** `fresh` is a tick of this moment. It may not rest on a result of which nobody knows what it stands on. */ problem: (c: CheckItem, doc: ProjectDoc, fresh?: boolean) => Problem | null; /** Whether the owner marked this check as failed after this very pass was given. */ failed?: (c: CheckItem) => boolean; /** The fingerprint of what this check asks for and is about, in this design. */ seal: (c: CheckItem, doc: ProjectDoc) => string }
export const ASK_AGAIN = 'It passed before ALCHEMAX recorded what a result stands on. Look at it again.';
const plain = ({ holdsFor: _h, lapsed: _l, askAgain: _a, ...c }: CheckItem): CheckItem => c;
/** A check that had passed and does not hold any more. It is open, says why, and never goes quietly. One from before anything was recorded keeps its evidence, so that the owner can look at it once more. */
function lapse(c: CheckItem, p: Problem, seal: string): CheckItem { if (p.old) return { ...plain(c), status: 'pending', holdsFor: seal, lapsed: ASK_AGAIN, askAgain: true }; const { evidenceId: _e, ...x } = plain(c); return { ...x, status: 'pending', lapsed: p.says.slice(0, 400) }; }
/** The checks of a stored design as they stand today. A source file or the record of a part can change without anybody touching the design. */
export function standingChecks(doc: ProjectDoc, j: Judge): ProjectDoc { if (!doc.checks.some((c) => c.status === 'pass' || c.askAgain)) return doc; const checks = doc.checks.map((c) => { if (c.askAgain) return moved(c, doc, j); const p = c.status === 'pass' ? j.problem(c, doc) : null; return p ? lapse(c, p, j.seal(c, doc)) : c; }); return checks.every((c, i) => c === doc.checks[i]) ? doc : { ...doc, checks }; }
/** One check that the owner ticks, with the fingerprint of what the page showed them. It is an act of its own. */
export interface Tick { id: string; shown: string }
export const FAILED_SINCE = 'It was marked as failed after it had passed. Look at it again.';
export const LOOK_AGAIN = 'This check, or something it stands on, has changed since you opened this page. Look at it as it is now, and then decide.';
/** The owner may only say "it still holds" about the design that was there when the question came up. */
const moved = (c: CheckItem, doc: ProjectDoc, j: Judge): CheckItem => (c.holdsFor === j.seal(c, doc) ? c : lapse(c, { says: 'It passed before ALCHEMAX recorded what a result stands on, and the design has changed since, or the words of this check.', tick: '' }, ''));
/** One check on its way in. Whether it may stay ticked is asked every time, whatever was changed and by whom. */
function settleCheck(raw: CheckItem, was: CheckItem | undefined, way: Way, doc: ProjectDoc, o: { checks: Judge; tick?: Tick }): CheckItem {
  const rule = WAYS[way]; const j = o.checks; /* Nothing was looked at in a new project. */ if (way === 'create' || way === 'import') { const { evidenceId: _e, ...x } = plain(raw); return raw.status === 'pass' ? { ...x, status: 'pending' } : { ...plain(raw) }; }
  const back = rule.proofs === 'drop'; const tick = !back && way === 'edit' && o.tick?.id === raw.id ? o.tick : null; const keep = (x: CheckItem, y: CheckItem | undefined): CheckItem => ({ ...plain(x), ...(y?.holdsFor ? { holdsFor: y.holdsFor } : {}), ...(y?.lapsed ? { lapsed: y.lapsed } : {}), ...(y?.askAgain ? { askAgain: true as const } : {}) });
  /* Going back brings a design that was stored here. Everything else says these fields of itself, so they are taken from what is stored. */ let c: CheckItem = back ? raw : keep(raw, was); /* What the owner found to be wrong is not talked away by an older design in which nobody had looked yet. */ if (back && c.status === 'pass' && (j.failed ? j.failed(c) : was?.status === 'fail')) { if (way === 'restore' && was?.status === 'fail') return plain(was); const { evidenceId: _e, ...x } = plain(was?.status === 'fail' ? was : c); return { ...x, status: 'pending', lapsed: FAILED_SINCE }; }
  /* A page that was open for an hour still shows what was true then, and saves all of it. So a saved design never passes a check, and never changes what a pass rests on. Only a tick does. */
  if (!back && !tick && c.status === 'pass' && (was?.status !== 'pass' || was.evidenceId !== c.evidenceId)) { const { evidenceId: _e, ...x } = c; c = { ...x, status: was?.status ?? 'pending', ...(was?.evidenceId ? { evidenceId: was.evidenceId } : {}) }; }
  if (c.status !== 'pass') { if (rule.suggest && was?.status === 'pass') return { ...plain(c), lapsed: 'An AI program changed what this check asks for.' }; if (c.status !== 'pending') return plain(c); return c.askAgain && (back || was?.evidenceId === c.evidenceId) ? moved(c, doc, j) : { ...plain(c), ...(c.lapsed ? { lapsed: c.lapsed } : {}) }; }
  const seal = j.seal(c, doc); const clean = (x: CheckItem): CheckItem => { const { lapsed: _l, askAgain: _a, ...y } = x; return y; };
  if (!tick) { const p = j.problem(clean(c), doc); return p ? lapse(c, p, seal) : clean(c); }
  if (!was || j.seal(was, doc) !== tick.shown) throw new GateError(LOOK_AGAIN);
  /* "It still holds", said about the very design that was there when it was asked. */ const again = was.askAgain && was.evidenceId === c.evidenceId && was.holdsFor === seal; const next: CheckItem = again ? clean(c) : { ...plain(c), holdsFor: seal }; const p = j.problem(next, doc, !again); if (p) throw new GateError(p.tick, 400); return next;
}

/** Checks one change and gives the design that may be stored. `checks` says what is wrong with the evidence of a ticked check. */
export function pass(before: ProjectDoc | null, raw: unknown, way: Way, o: { lookup: Lookup; checks: Judge; /** The one check that the owner ticks with this. */ tick?: Tick; /** Incompatibilities that the owner has read. */ seen?: string[]; /** A change of form by the program itself, which alone may touch the three workbenches as "system". */ migration?: true }): Passed {
  const rule = WAYS[way]; let doc = ProjectDoc.parse(raw); if (rule.suggest) doc = ProjectDoc.parse(restrainAgent(before ?? emptyDoc(doc.name), doc));
  /* The program itself has no reason to write into the three workbenches, except when it brings an old design into a new form and says so. */ if (way === 'system' && before && !o.migration) doc = { ...doc, mechanical: before.mechanical, lab: before.lab, fab: before.fab };
  doc = { ...doc, checks: doc.checks.map((c) => settleCheck(c, before?.checks.find((x) => x.id === c.id), way, doc, o)) };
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
  d.checks = mark(before.checks, d.checks, (x) => x.id, (x, p) => { const { evidenceId: _e, ...rest } = x; /* What passed was the old question. */ const other = p?.status === 'pass' && (p.text !== x.text || p.method !== x.method || p.expected !== x.expected); return { ...rest, by: 'ai' as const, status: other ? 'pending' as const : p?.status ?? 'pending', ...(p?.evidenceId && !other ? { evidenceId: p.evidenceId } : {}) }; });
  d.steps = mark(before.steps, d.steps, (x) => x.id, (x, p) => ({ ...x, basis: 'ai', done: p?.done ?? false }));
  d.annotations = mark(before.annotations, d.annotations, (x) => x.id, (x, p) => ({ ...x, basis: 'ai', status: p?.status ?? 'open' }));
  d.milestones = mark(before.milestones, d.milestones, (x) => x.id, (x, p) => ({ ...x, basis: 'ai', status: p?.status ?? 'open' }));
  d.circuits = mark(before.circuits, d.circuits, (x) => x.id, (x) => ({ ...x, basis: 'ai' }));
  d.placement = before.placement; // how the table looks is the owner's business
  /* Mechanics, bench and fabrication hold sizes "entered by you", prices, closed plans and links to readings. No other program has a way to write them yet, so what one sends there is not taken. */ d.mechanical = before.mechanical; d.lab = before.lab; d.fab = before.fab;
  d.concepts = mark(before.concepts, d.concepts, (x) => x.id, (x, p) => ({ ...x, status: p?.status ?? 'candidate', parts: x.parts.map((q) => (p?.parts.some((o) => isDeepStrictEqual(o, q)) ? q : { ...q, basis: 'ai' })), facts: x.facts.map((q) => (p?.facts.some((o) => isDeepStrictEqual(o, q)) ? q : { ...q, basis: 'ai' })) }));
  if (d.enclosure && !isDeepStrictEqual(before.enclosure, d.enclosure)) d.enclosure = { ...d.enclosure, basis: 'ai', fitGapBasis: before.enclosure && d.enclosure.fitGap === before.enclosure.fitGap ? before.enclosure.fitGapBasis : 'ai', boards: mark(before.enclosure?.boards ?? [], d.enclosure.boards, (x) => x.id, (x) => ({ ...x, basis: 'ai' })), cutouts: mark(before.enclosure?.cutouts ?? [], d.enclosure.cutouts, (x) => x.id, (x) => ({ ...x, basis: 'ai' })) };
  return d;
}
