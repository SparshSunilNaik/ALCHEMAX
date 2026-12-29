// What a result stands on. Every result carries a fingerprint of everything it was made with, piece by piece, and there is one comparison that says whether the design of now is still the same thing.
// What is missing, new, different or not known counts as changed. A result that is opened again without need costs a minute. One that stays green without right costs a board.
import { createHash } from 'node:crypto';
import { onlyUp, stepsUp } from './budget.ts';
import { isController, type CatalogPart } from './catalog.ts';
import type { Quantity } from './measure.ts';
import type { ProjectDoc } from './project.ts';

/** "electrical" is the whole circuit with its values and the records behind it. "calculated" adds who says so, because the rules look at that. "running" adds the program, for what a board does. "whole" is the thing on the bench: circuit, program and case. "layout" adds the KiCad files to the circuit, and "all" is everything there is. */
export type Of = 'electrical' | 'calculated' | 'running' | 'firmware' | 'enclosure' | 'layout' | 'whole' | 'all';
/** Version 1 left out some things that count, such as the names of pins. Whatever carries it is looked at once more. */
export interface Subject { v: 2; of: Of; on: Record<string, string>; /** Why this result can stand for no design at all. */ never?: string }
export interface Around { record: (id: string | undefined) => CatalogPart | undefined; /** Path and checksum of every firmware source. A value that begins with a question mark is a thing that nobody can compare. */ sources: () => Record<string, string>; /** The same for the KiCad files. */ boards: () => Record<string, string> }

const KINDS: Record<string, Of> = { measurement: 'electrical', simulation: 'electrical', 'pcb-files': 'electrical', validation: 'calculated', 'power-budget': 'calculated', 'host-test': 'firmware', 'firmware-build': 'firmware', 'syntax-check': 'firmware', 'object-compile': 'firmware', enclosure: 'enclosure', openscad: 'enclosure', erc: 'layout', drc: 'layout', gerber: 'layout' };
/** A kind of result that nobody listed stands on everything. */
export const ofKind = (kind: string): Of => (Object.hasOwn(KINDS, kind) ? KINDS[kind]! : 'all');
/** Words that speak of wires and joints, and the few others that such a sentence needs. */
const JOINTS = /^(?:polarity|shorts?|shorted|short-circuits?|continuity|solder(?:ed|ing)?|joints?|bridges?|wires?|wired|wiring|connections?|connectors?|orientation|crimps?)$/; const BESIDE = /^(?:an?|the|is|are|no|not|none|there|between|and|or|to|from|of|in|all|every|each|both|either|right|correct|correctly|clean|tight|loose|firm|as|drawn|planned|way|round|circuits?|pins?|pads?|sides?|ends?|ground|gnd|supply|rail|plus|minus|positive|negative|cathode|anode|resistors?|capacitors?|diodes?|parts?|boards?|breadboard|plan|drawing|diagram|schematic|connected|matches|match|looks?|[a-z]{1,4}\d{1,3}|[+-]?\d+(?:\.\d+)?|[+-]?\d+(?:\.\d+)?v\d*|v|vcc|vdd|sda|scl)$/;
/** What somebody looked at. That is the whole thing with its program and its case. Only a sentence in which every word speaks of wires and joints stands on the circuit alone. */
export const ofInspection = (text: string): Of => { const l = (text.toLowerCase().match(/[\p{L}\p{N}.+-]+/gu) ?? []).map((w) => w.replace(/^[.-]+(?=\p{L})|[.+-]+$/gu, '')).filter(Boolean); return l.some((w) => JOINTS.test(w)) && l.every((w) => JOINTS.test(w) || BESIDE.test(w)) ? 'electrical' : 'whole'; };
/** What a reading speaks of. A current or a voltage depends on what the program does. "No program yet" is a state like any other, and the first program ends it. A temperature, and whether something works, depend on the case as well. The resistance between two points depends on the circuit alone, and so does a yes or no in which every word speaks of wires and joints. */
export const ofReading = (quantity: Quantity, words: string): Of => (quantity === 'resistance' || quantity === 'function' && ofInspection(words) === 'electrical' ? 'electrical' : quantity === 'length' || quantity === 'function' || quantity === 'temperature' ? 'whole' : 'running');

/** What is left out, by its exact place. A star stands for any name or number on the way. A name alone would also hit things of the same name further in, such as the job of a pin. */
interface Drop { [k: string]: Drop | true }
const places = (...l: string[]): Drop => { const root: Drop = {}; for (const p of l) { let at = root; const way = p.split('.'); way.forEach((k, i) => { if (i === way.length - 1) at[k] = true; else at = at[k] && at[k] !== true ? at[k] : (at[k] = {}); }); } return root; };
/** Keys in a fixed order and without the places that are no content, so that the same thing always gives the same fingerprint. */
const bare = (v: unknown, drop: Drop): unknown => { const at = (k: string): Drop | true => (Object.hasOwn(drop, k) ? drop[k]! : Object.hasOwn(drop, '*') ? drop['*']! : {}); return Array.isArray(v) ? v.map((x) => bare(x, at('*') as Drop)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && at(k) !== true).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, bare(x, at(k) as Drop)])) : v; };
const mark = (v: unknown, drop: Drop = {}) => createHash('sha256').update(JSON.stringify(bare(v, drop)) ?? 'nothing').digest('hex').slice(0, 24);
// These lists name what is left out. A field that is added later counts until somebody decides that it does not. test/subject.test.ts changes every single field and looks that the rules never notice something that the fingerprint does not.
const PART = ['ref', 'componentId', 'name', 'role', 'x', 'y', 'note', 'quotes', 'unitCost', 'costBasis', 'status']; const PART_WHO = ['basis', 'currentBasis']; /* What a supply is called is part of what a result stands on since the rule about its highest voltage reads the whole name. */ const RAIL = ['id', 'note']; const RAIL_WHO = ['basis', 'limitBasis'];
/** Where something was read. Under which conditions it was measured there belongs to the value. */
const read = (at: string) => ['quote', 'where', 'title', 'origin', 'method', 'retrieved', 'reviewed'].map((k) => `${at}.${k}`);
const WORDS = ['id', 'summary', 'sourceUrl', 'datasheetUrl', 'pinsSrc', 'pinsFrom', 'notes', 'availability', 'lastVerified', 'confidence', 'research', 'dims', 'fits.src', 'fits.note', ...['ratings.*', 'traits.*', 'support.*', 'routes.*', 'sheet.*'].flatMap((x) => [`${x}.src`, ...read(`${x}.from`)]), 'ratings.*.note'];
const RECORD_WHO = ['pinsBasis', 'fits.basis', 'ratings.*.basis', 'traits.*.basis', 'support.*.basis', 'sheet.*.basis'];
/** Everything that is left out of the marks of a part, a supply and a record. "Who says so" is only left out where nobody but the rules asks for it. */
export const LEFT_OUT = { part: PART, partWho: PART_WHO, rail: RAIL, railWho: RAIL_WHO, record: WORDS, recordWho: RECORD_WHO } as const;
const D = { part: [places(...PART), places(...PART, ...PART_WHO)], rail: [places(...RAIL), places(...RAIL, ...RAIL_WHO)], record: [places(...WORDS), places(...WORDS, ...RECORD_WHO)], enclosure: places('basis', 'fitGapBasis', 'note', ...['boards.*', 'cutouts.*'].flatMap((x) => [`${x}.id`, `${x}.name`, `${x}.basis`, `${x}.source`])) };
/** More pieces than this are kept as one fingerprint. Then it can be said that something changed, and not what. */
const MANY = 400;
const group = (name: string, l: [string, string][]): [string, string][] => (l.length > MANY ? [[`${name}:*`, mark(l)], /* What nobody can compare is never hidden in a sum. */ ...l.filter(([, v]) => v.startsWith('?')).map(([k, v]) => [`${name}:${k}`, v] as [string, string])] : l.map(([k, v]) => [`${name}:${k}`, v]));
/** A wire by its two ends. What its net is called is a label. It only counts where one pin carries two different ones, because the rules take that for two jobs. */
const wires = (doc: ProjectDoc, said: boolean): [string, string][] => {
  const n = new Map<string, number>(); const labels = new Map<string, Set<string>>(); const ends = (c: ProjectDoc['connections'][number]) => [`${c.from.ref}.${c.from.pin}`, `${c.to.ref}.${c.to.pin}`].sort(); for (const c of doc.connections) if (c.net) for (const e of ends(c)) labels.set(e, (labels.get(e) ?? new Set()).add(c.net));
  return doc.connections.map((c) => [ends(c).join(' to '), mark([c.signal, ends(c).map((e) => Math.max(1, labels.get(e)?.size ?? 1)), ...(said ? [c.status, c.basis] : [])])] as [string, string]).sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1)).map(([k, v]) => { const i = (n.get(k) ?? 0) + 1; n.set(k, i); return [i > 1 ? `${k} (${i})` : k, v]; });
};
/** What a part is called is a label as well, once its exact model is known. The rules still read from it whether a converter goes up. */
const called = (p: ProjectDoc['parts'][number]) => (p.componentId ? [stepsUp(p.name, undefined), onlyUp(p.name, undefined)] : p.name);

export function subjectOf(doc: ProjectDoc, of: Of, o: Around): Subject {
  const parts = doc.parts.filter((p) => p.status !== 'rejected'); const on: [string, string][] = []; const said = of === 'calculated'; const who = said ? 0 : 1;
  if (of !== 'firmware' && of !== 'enclosure') on.push(...group('part', parts.map((p) => [p.ref, mark(p.componentId ?? `name ${p.name}`)])), ...group('value', parts.map((p) => [p.ref, mark([called(p), bare(p, D.part[who]!)])])), ...group('record', parts.flatMap((p) => (p.componentId ? [[p.ref, mark(o.record(p.componentId), D.record[who])] as [string, string]] : []))), ...group('rail', doc.rails.map((r) => [r.id, mark(r, D.rail[who])])), ...group('wire', wires(doc, said)));
  if (of === 'firmware' || of === 'running' || of === 'whole' || of === 'all') on.push(...group('source', Object.entries(o.sources())), ['setting:firmware', mark(doc.firmware)], ...group('board', parts.filter((p) => isController(o.record(p.componentId)) || p.componentId && p.componentId === doc.firmware?.board).map((p) => [p.ref, mark(p.componentId)])));
  if (of === 'enclosure' || of === 'whole' || of === 'all') on.push(['enclosure', mark(doc.enclosure, D.enclosure)], ...group('envelope', doc.envelope.map((x) => [x.id, mark([x.dims, x.measured ?? null])])), ...group('size', parts.map((p) => { const d = o.record(p.componentId)?.dims; return [p.ref, mark([p.componentId ?? p.name, p.qty, d ? [d.l, d.w, d.h ?? null] : null])]; })));
  if (of === 'layout' || of === 'all') on.push(...group('pcb', Object.entries(o.boards())));
  return { v: 2, of, on: Object.fromEntries(on) };
}
/** What counts of the record of a part. Two versions with the same fingerprint differ in words, links and prices only. */
export const recordMark = (p: CatalogPart) => mark(p, D.record[1]);
/** One fingerprint of the whole, for a check that has no result of its own to carry it. */
export const seal = (s: Subject) => mark([s.of, s.on]);
/** What a check asks for. A pass answers this very question and no other one. */
export const asks = (c: { text: string; method: string; expected?: string | undefined }) => mark([c.text, c.method, c.expected ?? '']);

/** Why a result does not speak of this design. `says` is half a sentence, such as "R1 got other values". */
export interface Lapse { says: string; /** Another part stands there now. */ swap?: { ref: string; now: string }; /** Nobody knows, because it was not written down when the result was made. */ old?: true; /** It never could. */ never?: true; /** Something is there that nobody can compare. */ blind?: true }
export const OLD = 'it is from before ALCHEMAX recorded what a result stands on';
const isSubject = (x: unknown): x is Subject => !!x && typeof x === 'object' && (x as Subject).v === 2 && typeof (x as Subject).of === 'string' && !!(x as Subject).on && typeof (x as Subject).on === 'object' && !Array.isArray((x as Subject).on);
export const subjectIn = (inputs: unknown): Subject | null => { const s = (inputs as { subject?: unknown } | null | undefined)?.subject; return isSubject(s) ? s : null; };
const BLIND: Record<string, string> = { '?link': 'is a link, and what is behind it cannot be compared. Put the files themselves there', '?locked': 'cannot be read, so it cannot be compared', '?many': 'has more files or deeper folders than can be compared', '?odd': 'is no ordinary file, so it cannot be compared' };
/** What stands in the way of any comparison, as half a sentence. What cannot be seen is never "the same". */
export const blind = (s: Subject): string | null => { const e = Object.entries(s.on).find(([, v]) => v.startsWith('?')); if (!e) return null; const at = e[0].slice(e[0].indexOf(':') + 1); const of = e[0].startsWith('pcb:') ? 'pcb' : 'firmware'; return at === '.' ? `the folder ${of} ${BLIND[e[1]] ?? 'cannot be compared'}` : `in the folder ${of}, ${at} ${BLIND[e[1]] ?? 'cannot be compared'}`; };
/** For everything that leaves the store: another program, a file, an event, a page. What a result stands on names every file and part, and the marks of the gate are of use to nobody else. */
export function outside<T>(v: T): T {
  if (Array.isArray(v)) return v.map(outside) as T; if (!v || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return v; const o = v as Record<string, unknown>; const check = 'status' in o && 'method' in o;
  return Object.fromEntries(Object.entries(o).filter(([k, x]) => !(k === 'subject' && x && typeof x === 'object' && 'of' in x && 'on' in x) && !(check && k === 'holdsFor')).map(([k, x]) => [k, outside(x)])) as T;
}
/** The one comparison. Null means that nothing it stands on has changed. */
export function compare(then: Subject | null, now: Subject, doc: Pick<ProjectDoc, 'parts' | 'rails' | 'envelope'>): Lapse | null {
  if (!then || then.of !== now.of) return { says: OLD, old: true }; if (then.never) return { says: then.never, never: true }; const no = blind(now); if (no) return { says: no, blind: true };
  const l = [...new Set([...Object.keys(then.on), ...Object.keys(now.on)])].filter((k) => !Object.hasOwn(then.on, k) || !Object.hasOwn(now.on, k) || then.on[k] !== now.on[k]); if (!l.length) return null;
  const has = (k: string) => Object.hasOwn(now.on, k); const had = (k: string) => Object.hasOwn(then.on, k); const split = (k: string) => { const i = k.indexOf(':'); return [i < 0 ? k : k.slice(0, i), i < 0 ? '' : k.slice(i + 1)] as const; }; const came = (k: string, what: string, other: string) => `${what} ${!had(k) ? 'was added' : !has(k) ? 'is gone' : other}`;
  const swapped = l.find((k) => /^(?:part|board):/.test(k) && k !== 'part:*' && has(k) && had(k)); if (swapped) { const ref = split(swapped)[1]; const p = doc.parts.find((x) => x.ref === ref); return { says: `${p?.name ?? 'another part'} became ${ref}`, swap: { ref, now: p?.name ?? 'another part' } }; }
  const one = (k: string): string => { const [g, x] = split(k); if (x === '*' || !x && g !== 'enclosure') return `the ${({ part: 'parts', value: 'values of the parts', record: 'library records', rail: 'supplies', wire: 'wiring', source: 'firmware files', pcb: 'KiCad files' } as Record<string, string>)[g] ?? 'design'} changed`;
    switch (g) { case 'part': case 'board': case 'size': return came(k, x, 'changed its size'); case 'value': return came(k, x, 'got other values'); case 'record': return came(k, `the library record of ${x}`, 'changed'); case 'rail': return came(k, `the supply ${doc.rails.find((r) => r.id === x)?.name ?? x}`, 'changed'); case 'wire': return came(k, `the wire ${x}`, 'changed'); case 'source': return came(k, x, 'changed'); case 'setting': return 'the firmware settings changed'; case 'pcb': return came(k, x, 'changed'); case 'enclosure': return 'the enclosure changed'; case 'envelope': return came(k, `the size of ${doc.envelope.find((e) => e.id === x)?.item ?? x}`, 'changed'); default: return 'the design changed'; } };
  const say = [...new Set(l.map(one))]; return { says: `${say[0]!}${say.length > 1 ? `, and ${say.length - 1} more thing${say.length > 2 ? 's' : ''} changed` : ''}` };
}
export const sentence = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
