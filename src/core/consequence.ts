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
  const each = refs.slice(0, 8).flatMap((ref) => { if (guards(doc, ref, lookup)) return [GUARD(ref)]; const c = consequence(doc, ref, lookup); return c.joined?.length ? [say(ref, c.joined)] : []; }); if (each.length || refs.length < 2) return each;
  /* Two resistors in a row: either of them may go, and not both. */ let all = doc; const gone: string[] = []; for (const ref of refs.slice(0, 8)) { const b = bridged(all, ref, lookup); if (b) { all = b; gone.push(ref); } }
  const found = gone.length > 1 ? worse(doc, all, lookup) : []; return found.length ? [say(gone.join(' and '), found)] : [];
}
/** The answer to "Can I replace it with a wire?". It changes nothing and prepares nothing. */
export function wireInstead(doc: ProjectDoc, refs: string[], lookup: Lookup): Block[] {
  /* Several at once are worked out together. Either of two resistors in a row may go, and not both. */
  if (refs.length > 1 && !refs.some((r) => guards(doc, r, lookup))) { let all: ProjectDoc | null = doc; for (const r of refs) all = all && bridged(all, r, lookup); const who = `${refs.slice(0, -1).join(', ')} and ${refs.at(-1)}`; if (!all) return [{ t: 'say', text: `What wires in place of ${who} would do cannot be worked out, because not each of them stands between exactly two places in the wiring. That is no permission. Leave them in until you know what they are for.` }]; const l = worse(doc, all, lookup); if (!l.length) return [{ t: 'say', text: `With wires in place of ${who}, all at once, the rules report nothing new. That does not prove that it is safe: they do not know everything that a part is there for.` }]; return [{ t: 'say', text: `${l.some((f) => f.severity === 'error') ? 'No.' : 'Better not.'} With wires in place of ${who}, all at once, the rules report something new. This was worked out from your wiring, and nothing was changed.` }, { t: 'list', title: `With wires instead of ${who}`, items: l.slice(0, 6).map((f) => ({ text: f.title, note: `${f.explain} ${f.action}`.slice(0, 600), tone: 'bad' as const })), ...(l.length > 6 ? { more: l.length - 6 } : {}) }]; }
  return refs.slice(0, 4).flatMap((ref): Block[] => {
    if (guards(doc, ref, lookup)) return [{ t: 'say', text: `No. ${GUARD(ref)}` }];
    const c = consequence(doc, ref, lookup); const name = doc.parts.find((p) => p.ref === ref)?.name ?? ref;
    if (!c.joined) return [{ t: 'say', text: `What a wire in place of ${ref} would do cannot be worked out, because ${name} does not stand between exactly two places in the wiring. That is no permission. Leave it in until you know what it is for.` }];
    if (!c.joined.length) return [{ t: 'say', text: `With a wire in place of ${ref}, the rules report nothing new. That does not prove that it is safe: they do not know everything that a part is there for. Look up why ${name} is in the design before you leave it out.` }];
    return [{ t: 'say', text: `${c.joined.some((f) => f.severity === 'error') ? 'No.' : 'Better not.'} With a wire in place of ${ref}, the rules report something new. This was worked out from your wiring, and nothing was changed.` }, { t: 'list', title: `With a wire instead of ${ref}`, items: c.joined.slice(0, 6).map((f) => ({ text: f.title, note: `${f.explain} ${f.action}`.slice(0, 600), tone: 'bad' as const })), ...(c.joined.length > 6 ? { more: c.joined.length - 6 } : {}) }];
  });
}
const JOINS = new Set('wire wires jumper jumpers bridge link links short cable cables solder dupont hookup clip paperclip foil strap nothing connection'.split(' ')); const PLAIN = new Set('just simply only a an the some one piece bit length blob drop of plain bare simple short straight copper jumper normal thick thin little solid stranded direct tin aluminium aluminum paper circuit female male wire solder hookup'.split(' '));
/** A plain wire or whatever else joins two places with next to no resistance, and not a part whose name begins with such a word. */
export const isWire = (s: string): boolean => { const t = s.trim().toLowerCase().replace(/[?.!]+$/, '').trim(); if (/^(?:an? |the )?(?:0|zero|null)[- ]?(?:ohms?|Ω|r)(?:[- ](?:resistors?|links?|jumpers?|bridges?))?$/iu.test(t)) return true; const w = t.split(/[\s-]+/); return w.length > 0 && w.some((x) => JOINS.has(x)) && w.every((x) => JOINS.has(x) || PLAIN.has(x)); };
/** What is there for the moment when something goes wrong. No rule sees that it is missing, because the circuit works without it. */
export const guards = (doc: ProjectDoc, ref: string, lookup: Lookup): boolean => { const p = doc.parts.find((x) => x.ref === ref); const s = lookup(p?.componentId); return /\b(?:poly)?fuses?\b|\bfuse ?holder\b|\b(?:circuit )?breakers?\b|\bpptc\b|\bptc resettable\b|\btvs\b|\bvaristors?\b|\bsurge\b|\bbms\b|\b(?:reverse|over-?current|over-?voltage|under-?voltage|short-?circuit|polarity|battery|esd|thermal)[- ]?(?:polarity )?protect\w*|\bprotection (?:circuit|board|module|diode)|\b(?:flyback|freewheel\w*|snubber|clamp\w*) diodes?\b|\bthermal cut-?off\b/i.test(`${p?.name ?? ''} ${p?.role ?? ''} ${s?.name ?? ''} ${s?.summary ?? ''}`); };
const GUARD = (ref: string) => `${ref} is there for the moment when something goes wrong. Without it that moment ends in heat, damage or fire, and the circuit seems to work all the same until then. Never leave it out and never join its wires. When it trips, find out what draws too much, with the power off.`;
