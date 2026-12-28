// What becomes of a circuit when a part is left out or its two sides are joined. Nothing here knows words or kinds of parts: the changed circuit is built, the same rules run over it, and what is new is told.
import { everyFinding, runChecks, type Finding } from './checks.ts';
import { notIn } from './diff.ts';
import type { Connection, ProjectDoc } from './project.ts';
import type { Block } from './talk.ts';
import { buildNets, key, type Lookup } from './wiring.ts';

const BAD = new Set(['error', 'warning']);
/** The design with a wire where a part was: both of its nets become one. Null when the part does not stand between exactly two nets. */
export function bridged(doc: ProjectDoc, ref: string, lookup: Lookup): ProjectDoc | null {
  const nets = buildNets(doc, lookup).filter((n) => n.pins.some((p) => p.ref === ref)); if (nets.length !== 2) return null;
  const at = doc.connections.filter((c) => (c.from.ref === ref) !== (c.to.ref === ref)); const ends = [...new Map(at.map((c) => { const p = c.from.ref === ref ? c.to : c.from; return [key(p), { p, c }] as const; })).values()]; const rest = doc.connections.filter((c) => c.from.ref !== ref && c.to.ref !== ref); if (ends.length < 2) return null;
  const chain = ends.slice(1).map(({ p, c }, i): Connection => { const { net: _n, note: _t, ...old } = c as Connection & { note?: string }; return { ...old, id: `joined-${i + 1}`, from: ends[i]!.p, to: p, status: 'provisional' }; });
  return { ...doc, parts: doc.parts.map((p) => (p.ref === ref ? { ...p, status: 'rejected' as const } : p)), connections: [...rest, ...chain] };
}
/** The errors and warnings that a changed design has and the old one does not. */
export const worse = (before: ProjectDoc, after: ProjectDoc, lookup: Lookup): Finding[] => notIn(everyFinding(runChecks(before, lookup)), everyFinding(runChecks(after, lookup))).filter((f) => BAD.has(f.severity));

export interface Consequence { ref: string; /** Joining its two sides was worked out. */ joined: Finding[] | null }
export const consequence = (doc: ProjectDoc, ref: string, lookup: Lookup): Consequence => { const b = bridged(doc, ref, lookup); return { ref, joined: b && worse(doc, b, lookup) }; };
/** One line for each part that keeps something from happening. Empty where the rules see no harm, which is no permission. */
export function holds(doc: ProjectDoc, refs: string[], lookup: Lookup): string[] {
  const say = (who: string, found: Finding[]) => { /* The most common one in plain words: a light that nothing else protects. */ const lit = [...new Set(found.filter((f) => f.rule === 'led.resistor').flatMap((f) => f.refs).filter((r) => lookup(doc.parts.find((p) => p.ref === r)?.componentId)?.family === 'led'))]; if (lit.length) return `${who} ${who.includes(' and ') ? 'limit' : 'limits'} the current through ${lit.join(' and ')}. Without a resistor, ${lit.length > 1 ? 'they' : lit[0]} and the pin or supply in front can burn out. Never wire ${lit.length > 1 ? 'them' : 'it'} directly.`;
    const l = [...new Set(found.map((f) => f.title))]; const worst = found.find((f) => f.severity === 'error') ?? found[0]!; return `Never join the wires of ${who} directly instead. The rules would then report: ${l.slice(0, 3).join('; ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}. ${worst.explain}`; };
  const each = refs.slice(0, 8).flatMap((ref) => { const c = consequence(doc, ref, lookup); return c.joined?.length ? [say(ref, c.joined)] : []; }); if (each.length || refs.length < 2) return each;
  /* Two resistors in a row: either of them may go, and not both. */ let all = doc; const gone: string[] = []; for (const ref of refs.slice(0, 8)) { const b = bridged(all, ref, lookup); if (b) { all = b; gone.push(ref); } }
  const found = gone.length > 1 ? worse(doc, all, lookup) : []; return found.length ? [say(gone.join(' and '), found)] : [];
}
/** The answer to "Can I replace it with a wire?". It changes nothing and prepares nothing. */
export function wireInstead(doc: ProjectDoc, refs: string[], lookup: Lookup): Block[] {
  return refs.slice(0, 4).flatMap((ref): Block[] => {
    const c = consequence(doc, ref, lookup); const name = doc.parts.find((p) => p.ref === ref)?.name ?? ref;
    if (!c.joined) return [{ t: 'say', text: `What a wire in place of ${ref} would do cannot be worked out, because ${name} does not stand between exactly two places in the wiring. That is no permission. Leave it in until you know what it is for.` }];
    if (!c.joined.length) return [{ t: 'say', text: `With a wire in place of ${ref}, the rules report nothing new. That does not prove that it is safe: they do not know everything that a part is there for. Look up why ${name} is in the design before you leave it out.` }];
    return [{ t: 'say', text: `${c.joined.some((f) => f.severity === 'error') ? 'No.' : 'Better not.'} With a wire in place of ${ref}, the rules report something new. This was worked out from your wiring, and nothing was changed.` }, { t: 'list', title: `With a wire instead of ${ref}`, items: c.joined.slice(0, 6).map((f) => ({ text: f.title, note: `${f.explain} ${f.action}`.slice(0, 600), tone: 'bad' as const })), ...(c.joined.length > 6 ? { more: c.joined.length - 6 } : {}) }];
  });
}
/** A plain wire, and not a part whose name begins with one. */
export const isWire = (s: string): boolean => /^(?:just |simply |only )?(?:an? |the |some |one )?(?:(?:piece|bit|length) of )?(?:plain |bare |simple |short |straight |copper |jumper |normal )*(?:wires?|jumpers?|solder bridge|bridge|short(?: circuit)?|cable|direct (?:wire|connection)|nothing)$/i.test(s.trim().replace(/[?.!]+$/, ''));
