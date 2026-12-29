// One look over all workbenches: the electrical rules, the checks of the housing, the comparison of the sources with the wiring, and what the workbenches say differently about the same part.
// Nothing is worked out a second time here. Each check is asked, and a check that cannot run says so. An empty list means that nothing was found only where "ran" is true.
import { everyFinding, runChecks, type Finding } from './checks.ts';
import { fwFindings, type FwFinding } from './fwplan.ts';
import { mechFindings, type MechFinding, type MechLevel } from './mech.ts';
import type { ProjectDoc } from './project.ts';
import { identity } from './unified.ts';
import type { Lookup } from './wiring.ts';

export type Bench = 'electrical' | 'mechanical' | 'firmware' | 'cross';
export interface CrossFinding { rule: string; level: MechLevel; title: string; detail: string; on: string[] }
/** True when the check ran. Otherwise the reason why it did not, or why it had little to go by. */ export type Ran = string | true;
export interface BenchFindings { electrical: Finding[]; mechanical: MechFinding[]; firmware: FwFinding[]; cross: CrossFinding[]; ran: { electrical: Ran; mechanical: Ran; firmware: Ran } }
export interface BenchEntry { bench: Bench; severity: string; title: string; detail: string; on: string[] }
export interface BenchDiff { added: BenchEntry[]; gone: BenchEntry[]; still: BenchEntry[] }
/** How far a body may be from the size in the library, in millimetres, before the two are said to disagree. */ export const SIZE_APART = 0.5;
/** The most that a plug or an antenna is taken to stand out of its board, in millimetres. A body that is larger still is not explained by it. */ const STICKS_OUT = 15;
const FAILED = 'This check could not be run';
const broke = (e: unknown) => `${FAILED}: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`;
/** Whether a check broke down. That is something else than a check that has nothing to look at. */ export const failed = (r: Ran): boolean => r !== true && r.startsWith(FAILED);

/** What two workbenches say differently about one part. */
function crossFindings(doc: ProjectDoc, lookup: Lookup): CrossFinding[] {
  const out: CrossFinding[] = [];
  for (const b of doc.mechanical.bodies) { const p = b.ref ? doc.parts.find((x) => x.ref === b.ref && x.status !== 'rejected') : undefined; const spec = p && lookup(p.componentId); const d = spec?.dims; if (!p || !d) continue; const off = (l: number | undefined, w: number | undefined) => [['length', b.size.l, l], ['width', b.size.w, w], ['height', b.size.h, d.h]].flatMap(([k, has, want]) => (typeof has === 'number' && typeof want === 'number' && Math.abs(has - want) > SIZE_APART ? [{ says: `${String(k)} ${has} mm, and ${want} mm in the library`, larger: has > want && has - want <= STICKS_OUT }] : []));
    /* A body may be drawn with its length and width the other way round. */ const l = [off(d.l, d.w), off(d.w, d.l)].sort((x, y) => x.length - y.length || Number(y.every((v) => v.larger)) - Number(x.every((v) => v.larger)))[0]!; /* The library may give the bare board and say in a note what sticks out of it. A body that is only larger can be right then, and making it smaller would be the mistake. */ const room = /overhang|beyond|stick|protru|outline|without|exclud|not includ/i.test(d.note ?? '') && l.every((x) => x.larger); if (l.length) out.push({ rule: 'cross.size', level: room ? 'unknown' : 'warning', title: `The body "${b.name}" does not have the size of ${spec.name}`, detail: `${p.ref} is ${spec.name} in the parts list. The body has: ${l.map((x) => x.says).join('; ')}. ${d.note ? `The library says about its size: "${d.note}" ` : ''}${room ? 'If the body leaves room for that, it is right. Compare it with your part.' : b.basis === 'user' ? 'You entered the size of the body, so one of the two is not your part.' : 'One of the two is wrong, or the body was drawn for another part.'}`, on: [p.ref, b.id] }); }
  const known = identity(doc, lookup, { version: 0, owned: [], findings: [], rails: [], waiting: 0, needs: [], owns: false, evidence: [], artifacts: [], measurements: [], firmware: null });
  /* The size was compared above, with the height and with a tolerance. */ for (const s of known.strays) if ((s.bench === 'mechanics' || s.bench === 'wiring') && !/and the library says/.test(s.says)) out.push({ rule: s.bench === 'wiring' ? 'cross.wires' : 'cross.body', level: 'warning', title: s.says.replace(/\.$/, ''), detail: s.bench === 'wiring' ? 'Take the wires out, or take the part back in.' : 'Take it out of the housing, or say which part it is now.', on: s.ref ? [s.ref] : [] });
  return out;
}

/** Every check that applies to the design. Files are the sources of the firmware as fwFindings takes them, or null when there is none. It never throws. */
export function benchFindings(doc: ProjectDoc, lookup: Lookup, files: Parameters<typeof fwFindings>[1] | null): BenchFindings {
  const run = <T>(f: () => { list: T[]; ran: Ran }): { list: T[]; ran: Ran } => { try { return f(); } catch (e) { return { list: [], ran: broke(e) }; } };
  const electrical = run<Finding>(() => { const list = everyFinding(runChecks(doc, lookup)); return { list, ran: !doc.parts.some((p) => p.status !== 'rejected') ? 'No part is in the design.' : !doc.connections.length ? 'Nothing is wired, so only what holds without wires was checked.' : true }; });
  const mechanical = run<MechFinding>(() => { const list = mechFindings(doc); return { list, ran: !doc.enclosure && !doc.mechanical.bodies.length ? 'There is no housing and no placed part.' : true }; });
  const firmware = run<FwFinding>(() => (files === null || !files.length ? { list: [], ran: 'There are no source files.' } : { list: fwFindings(doc, files, lookup), ran: true }));
  const cross = run<CrossFinding>(() => ({ list: crossFindings(doc, lookup), ran: true }));
  return { electrical: electrical.list, mechanical: mechanical.list, firmware: firmware.list, cross: cross.ran === true ? cross.list : [{ rule: 'cross.failed', level: 'unknown', title: 'The workbenches could not be compared with each other', detail: String(cross.ran), on: [] }], ran: { electrical: electrical.ran, mechanical: mechanical.ran, firmware: firmware.ran } };
}

const entries = (b: BenchFindings): BenchEntry[] => [
  ...b.electrical.map((f): BenchEntry => ({ bench: 'electrical', severity: f.severity, title: f.title, detail: f.explain, on: [...f.refs] })), ...b.mechanical.map((f): BenchEntry => ({ bench: 'mechanical', severity: f.level, title: f.title, detail: f.detail, on: [...f.on] })),
  ...b.firmware.map((f): BenchEntry => ({ bench: 'firmware', severity: f.level, title: f.text, detail: f.file ? `${f.file}${f.line ? `, line ${f.line}` : ''}` : '', on: f.file ? [f.file] : [] })), ...b.cross.map((f): BenchEntry => ({ bench: 'cross', severity: f.level, title: f.title, detail: f.detail, on: [...f.on] })),
];
/** What a change brings, takes away and leaves. Two findings with one title are two. A check that broke down afterwards took nothing away: it is named as something that nobody knows. */
export function benchDiff(before: BenchFindings, after: BenchFindings): BenchDiff {
  const key = (e: BenchEntry) => `${e.bench}|${e.severity}|${e.title}`; const down = (['electrical', 'mechanical', 'firmware'] as const).filter((k) => failed(after.ran[k])); const crossDown = after.cross.some((c) => c.rule === 'cross.failed'); const left = new Map<string, BenchEntry[]>(); for (const e of entries(before)) left.set(key(e), [...(left.get(key(e)) ?? []), e]);
  const added: BenchEntry[] = []; const still: BenchEntry[] = []; for (const e of entries(after)) { const l = left.get(key(e)); if (l?.length) { l.shift(); still.push(e); } else if (e.severity !== 'info') added.push(e); }
  for (const k of down) added.push({ bench: k, severity: 'unknown', title: `The ${k} checks could not be run on the changed design`, detail: String(after.ran[k]), on: [] });
  return { added, gone: [...left.values()].flat().filter((e) => !down.some((k) => k === e.bench) && !(crossDown && e.bench === 'cross')), still };
}
