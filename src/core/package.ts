// The invention package: one file that holds what a design really has, for the revision that is open. A plain tar without compression, written here, so that every other program can open it.
// Nothing fills the package: a file is only there when the design has something for it. What was left out is named with its reason, and the manifest lists every file with its checksum.
import { createHash } from 'node:crypto';
import { railBudgets } from './budget.ts';
import { bom, bomCsv, cell, worksheetCsv } from './bom.ts';
import type { CatalogPart } from './catalog.ts';
import { METHODS, PIECES, HARDWARE } from './fab.ts';
import { orderProblems, unverified } from './fabassembly.ts';
import { MECH_SIDES, mechFindings } from './mech.ts';
import { drawingSvg, mechJson, panelSvg, VIEWS, type View } from './mechdraw.ts';
import type { OwnedRow } from './owned.ts';
import { LEVELS, ProjectDoc, upgradeDoc, type Level } from './project.ts';
import type { Lookup } from './wiring.ts';

/** Where a file of the package comes from. */
export const ORIGINS = { generated: 'Written now from the design', stored: 'A file that ALCHEMAX made earlier and kept', owner: "A file of yours, or one that you changed" } as const;
export type Origin = keyof typeof ORIGINS;
export const LIMITS = { file: 8_000_000, all: 40_000_000, files: 600, name: 200 } as const;
export const FORMAT = 'alchemax-invention-package';

/** A file that stands beside the design: a solid, a program, a build. The server reads it, and never through a link. */
export interface Beside { /** Where it goes in the package. */ path: string; data: Uint8Array; origin: Exclude<Origin, 'generated'>; /** The version of the design it was made for, when that is known. */ docVersion?: number | null; note?: string }
export interface Left { path: string; why: string }
export interface Reading { name: string; quantity: string; value: number | null; text: string | null; unit: string; uncertainty: number | null; expected: number | null; tolerance: number | null; expectedFrom: string | null; component: string | null; revision: number | null; instrument: string; conditions: string; verdict: string; taken: string; source: string }
export interface Proof { id: string; kind: string; level: Level; title: string; outcome: string; tool: string; toolVersion: string; docVersion: number | null; created: string }
export interface PackageInput {
  project: { id: string; slug: string; name: string; version: number }; /** The newest stored revision, or null when none was stored yet. */ revision: number | null; alchemax: string; created: string;
  doc: ProjectDoc; lookup: Lookup; owned: OwnedRow[]; all?: CatalogPart[];
  /** Takes keys out of a text. The server hands in its own, so that what the pages hide is hidden here as well. */ clean?: (t: string) => string;
  evidence: Proof[]; /** Readings that a person stands behind. Made-up telemetry is never handed in here. */ readings: Reading[]; beside: Beside[]; /** What the server could not or would not read. */ left: Left[];
}
export interface ManifestFile { path: string; bytes: number; sha256: string; origin: Origin; docVersion?: number | null; note?: string }
export interface Manifest { format: typeof FORMAT; formatVersion: 1; alchemax: string; created: string; project: { id: string; name: string }; revision: number | null; designVersion: number; files: ManifestFile[]; left: Left[]; says: string }
export interface Entry { path: string; data: Uint8Array }

export const sha = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');
const enc = (s: string) => new TextEncoder().encode(s);
/** A folder of somebody's computer has no place in a file that travels. */
/** A folder of a computer: a home folder, or any path that begins at the root of a disk and names a place where programs and private files live. */
const HOME = /(?:(?<![\w.:\/-])\/(?:Users|home|private|tmp|var|opt|etc|usr|Volumes|mnt|root|Library|Applications)\/|[A-Za-z]:(?:\\{1,2}|\/)Users(?:\\{1,2}|\/)|file:\/\/\/)[^\s"'<>)\]},;]*/gi;
export const hasPath = (t: string): boolean => { HOME.lastIndex = 0; return HOME.test(t); };
const scrub = (t: string) => t.replace(HOME, '(a folder on a computer)');
const md = (s: string) => s.replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|').trim();
const csv = (rows: (string | number | null | undefined)[][]) => `${rows.map((r) => r.map(cell).join(',')).join('\n')}\n`;
const num = (n: number, d = 2) => String(Math.round(n * 10 ** d) / 10 ** d);

/** The texts that are written now, each only when the design has something to say there. */
export function generated(i: PackageInput): { path: string; text: string }[] {
  const d = i.doc; const out: { path: string; text: string }[] = []; const put = (path: string, text: string) => out.push({ path, text: scrub(i.clean ? i.clean(text) : text) }); const live = d.parts.filter((p) => p.status !== 'rejected'); const open = unverified(d, i.lookup);
  const stand = `Revision ${i.revision ?? 'none stored yet'}, design version ${i.project.version}, written by ALCHEMAX ${i.alchemax} on ${i.created.slice(0, 10)}.`;
  if (d.requirements.length) put('requirements.md', `# Requirements of ${d.name}\n\n| Requirement | Kind | Priority | State | Who says so |\n| --- | --- | --- | --- | --- |\n${d.requirements.map((r) => `| ${md(r.text)} | ${r.kind} | ${r.priority} | ${r.status} | ${r.basis} |`).join('\n')}\n`);
  const claims = (['electrical', 'software', 'mechanical'] as const).flatMap((k) => d.architecture[k].map((c) => `| ${k} | ${md(c.text)} | ${c.status} | ${c.basis} |`));
  if (claims.length || d.concepts.length || d.blocks.length || d.unknowns.length) put('architecture.md', [`# Architecture of ${d.name}`, ...(d.concepts.length ? ['## Concepts', ...d.concepts.map((c) => `- **${md(c.name)}** (${c.status}): ${md(c.summary)}`)] : []), ...(d.blocks.length ? ['## Blocks', ...d.blocks.map((b) => `- ${md(b.label)} (${b.kind}${b.partRef ? `, ${b.partRef}` : ''})`), ...(d.links.length ? ['', ...d.links.map((l) => `- ${md(d.blocks.find((b) => b.id === l.from)?.label ?? l.from)} to ${md(d.blocks.find((b) => b.id === l.to)?.label ?? l.to)}: ${l.kind}${l.label ? `, ${md(l.label)}` : ''}`)] : [])] : []), ...(claims.length ? ['## What is claimed', '| Area | Claim | State | Who says so |', '| --- | --- | --- | --- |', ...claims] : []), ...(d.unknowns.length ? ['## Open questions', ...d.unknowns.map((u) => `- ${md(u.text)}${u.note ? ` (${md(u.note)})` : ''}`)] : [])].join('\n\n').replace(/\n\n(?=[-|])/g, '\n') + '\n');
  if (live.length || d.fab.hardware.length) { const b = bom(d, i.owned, i.lookup, { projectId: i.project.id, ...(i.all ? { all: i.all } : {}) }); put('bill-of-materials.csv', bomCsv(b)); put('procurement-worksheet.csv', worksheetCsv(b)); }
  if (d.connections.length) put('wiring.csv', csv([['Wire', 'From part', 'From pin', 'To part', 'To pin', 'Signal', 'Net', 'Compared with the data sheets', 'Who says so', 'Note'], ...d.connections.map((c) => [c.id, c.from.ref, c.from.pin, c.to.ref, c.to.pin, c.signal, c.net ?? '', c.status === 'reviewed' ? 'yes' : 'no', c.basis, c.note ?? ''])]));
  if (d.rails.length) { const l = railBudgets(d, i.lookup); const ma = (x: number | null) => (x === null ? 'unknown' : `${num(x / 1000)} mA`); put('power.md', [`# Power of ${d.name}`, 'Worked out from the currents that are on record. Nothing was measured. A part without a known current is in no sum, and is named.', ...l.flatMap((r) => [`## ${md(r.rail.name)}, ${num(r.volts / 1e6)} V`, r.error ? `This supply could not be worked out: ${r.error}` : `Typical ${ma(r.typ)}, peak ${ma(r.peak)}. The source gives ${r.capacity === null ? 'an unknown current' : ma(r.capacity)}${r.vague ? ', which is a guess' : ''}.${r.headroom === null ? '' : ` Left over at peak: ${ma(r.headroom)}.`}`, ...(r.loads.length ? ['| Part | Number | Typical | Peak | Who says so |\n| --- | --- | --- | --- | --- |\n' + r.loads.map((x) => `| ${x.ref} ${md(x.name)} | ${x.qty} | ${ma(x.typ)} | ${ma(x.peak)} | ${x.basis} |`).join('\n')] : []), ...(r.unknown.length ? [`In no sum, because their current is unknown: ${r.unknown.join(', ')}.`] : []), ...(r.typOnly.length ? [`Only a typical figure is known for ${r.typOnly.join(', ')}, so the peak is too low by an unknown amount.`] : [])])].join('\n\n') + '\n'); }
  if (i.evidence.length) put('evidence.json', JSON.stringify({ says: 'Each record says what kind of proof it is. None of them is a measurement unless its level says "Measured".', records: i.evidence.map((e) => ({ ...e, proof: LEVELS[e.level]?.label ?? e.level, proves: LEVELS[e.level]?.says ?? '', forThisDesign: e.docVersion === i.project.version })) }, null, 1));
  if (d.enclosure || d.mechanical.bodies.length) {
    const f = mechFindings(d); put('mechanical/mechanical.json', JSON.stringify(mechJson(d, f), null, 1));
    if (d.enclosure) { for (const v of Object.keys(VIEWS) as View[]) try { put(`mechanical/drawings/${v}.svg`, drawingSvg(d, v, new Set(f.filter((x) => x.level === 'error').flatMap((x) => x.on)))); } catch { /* A view that cannot be drawn is not in the package. */ } for (const s of MECH_SIDES) try { put(`mechanical/panels/${s}.svg`, panelSvg(d, s)); } catch { /* likewise */ } }
  }
  if (d.steps.length) { const bad = orderProblems(d.steps); const title = (id: string) => d.steps.find((s) => s.id === id)?.title ?? id; put('assembly.md', [`# Assembly of ${d.name}`, 'Only you mark a step as done. "Done" below is what you marked, and nothing here says that a step was done right.', ...(bad.length ? [`**The order contradicts itself:** ${bad.map((b) => md(b.says)).join(' ')}`] : []), ...d.steps.map((s, n) => [`## ${n + 1}. ${md(s.title)}${s.done ? ' (done)' : ''}`, s.detail, ...(s.needs?.length ? [`Only after: ${s.needs.map(title).map(md).join(', ')}.`] : []), ...(s.parts?.length ? [`Parts: ${s.parts.join(', ')}.`] : []), ...(s.tools?.length ? [`Tools: ${s.tools.map(md).join(', ')}.`] : []), ...(s.warning ? [`**Warning:** ${s.warning}`] : []), ...(s.verify ? [`Check: ${s.verify}`] : [])].filter(Boolean).join('\n\n'))].join('\n\n') + '\n'); }
  if (d.fab.parts.length || d.fab.hardware.length || d.fab.notes.length) put('fabrication.md', [`# Fabrication plan of ${d.name}`, 'A plan. Nothing here says that a piece can be made, and no tolerance was worked out.', ...d.fab.parts.map((p) => [`## ${md(p.name)}`, `${PIECES[p.piece]}, ${METHODS[p.method].name}, ${p.material ? md(p.material) : 'material not decided'}, ${p.qty} to make.`, ...(p.from ? [`Made from: ${md(p.from)}`] : []), ...(p.tools.length ? [`Tools: ${p.tools.map(md).join(', ')}.`] : []), ...(p.consumables.length ? [`Consumables: ${p.consumables.map(md).join(', ')}.`] : []), ...(p.constraints.length ? [`Limits that you stated: ${p.constraints.map(md).join('; ')}.`] : []), ...(p.inspect.length ? [`Look at: ${p.inspect.map(md).join('; ')}.`] : []), ...(p.note ? [md(p.note)] : [])].join('\n\n')), ...(d.fab.hardware.length ? ['## Hardware', d.fab.hardware.map((h) => `- ${h.qty} × ${md(h.name)} (${HARDWARE[h.kind]})`).join('\n')] : []), ...(d.fab.notes.length ? ['## Notes', d.fab.notes.map((n) => `- ${md(n)}`).join('\n')] : [])].join('\n\n') + '\n');
  if (d.lab.plans.length) put('measurement-plans.md', [`# Plans for the bench of ${d.name}`, 'You carry out every step yourself. A plan is no result.', ...d.lab.plans.map((p) => [`## ${md(p.title)} (${p.status})`, p.objective, ...(p.equipment.length ? [`Equipment: ${p.equipment.map(md).join(', ')}.`] : []), ...(p.preconditions.length ? [`Before you start:\n${p.preconditions.map((x) => `- ${md(x)}`).join('\n')}`] : []), p.steps.map((s, n) => `${n + 1}. ${md(s.text)}${s.expect ? ` Expected: ${md(s.expect.what)}, ${s.expect.lo ?? '?'} to ${s.expect.hi ?? '?'} ${s.expect.unit}${s.expect.from ? `, ${s.expect.from}` : ''}.` : ''}${s.reading ? ' A reading of yours is linked.' : ''}`).join('\n'), ...(p.stop.length ? [`Stop at once when:\n${p.stop.map((x) => `- ${md(x)}`).join('\n')}`] : []), ...(p.findings.length ? [`Findings:\n${p.findings.map((x) => `- ${md(x.text)} (${x.basis})`).join('\n')}`] : [])].join('\n\n'))].join('\n\n') + '\n');
  if (i.readings.length) put('measurements.csv', csv([['What', 'Quantity', 'Value', 'Unit', 'Uncertainty', 'Expected', 'Tolerance', 'Expected from', 'Part', 'Revision', 'Instrument', 'Conditions', 'Verdict', 'Taken', 'How it came in'], ...i.readings.map((r) => [r.name, r.quantity, r.value ?? r.text ?? '', r.unit, r.uncertainty, r.expected, r.tolerance, r.expectedFrom, r.component, r.revision, r.instrument, r.conditions, r.verdict, r.taken, r.source])]));
  put('limitations.md', [`# What is not established about ${d.name}`, stand, 'ALCHEMAX is software. It compares stored numbers with rules. It has not built, powered or measured anything.', open.map((x) => `- ${x.charAt(0).toUpperCase()}${x.slice(1)}`).join('\n'), i.readings.length ? `${i.readings.length} reading${i.readings.length === 1 ? '' : 's'} by a person ${i.readings.length === 1 ? 'is' : 'are'} in measurements.csv. Each one speaks for the revision it names, and for nothing later.` : 'No reading by a person is on record.', 'A drawing or a solid shows where things are meant to be. It proves no fit, no strength, no heat and no printability. A program that compiled has not run on a board. A price that is empty is unknown, and not zero.', 'Before you rely on this design for anything that matters, have a person with experience look at it, and measure the real thing.', ...(i.left.length ? [`## Left out of this package\n\n${i.left.map((l) => `- ${md(l.path)}: ${md(l.why)}`).join('\n')}`] : [])].join('\n\n') + '\n');
  put('design.json', JSON.stringify(d, null, 1));
  put('README.md', [`# ${d.name}`, d.summary, ...(d.intendedUse ? [`Meant for: ${d.intendedUse}`] : []), stand, `**Not established:** ${open.join('; ')}. More in limitations.md.`, '## In this package', 'manifest.json lists every file with its size, its SHA-256 checksum and where it comes from. design.json is the design itself, and ALCHEMAX can read it again.', `${live.length} part${live.length === 1 ? '' : 's'}, ${d.connections.length} connection${d.connections.length === 1 ? '' : 's'}, ${d.steps.length} assembly step${d.steps.length === 1 ? '' : 's'}.`].filter(Boolean).join('\n\n') + '\n');
  return out;
}

const okName = (p: string) => p.length <= LIMITS.name && !p.startsWith('/') && !/^[A-Za-z]:/.test(p) && !p.includes('\\') && !p.includes('\0') && p.split('/').every((s) => s && s !== '.' && s !== '..') && new TextEncoder().encode(p).length === p.length;
/** Decides what goes in, in a fixed order, within the limits. Needs no file system. */
export function contents(i: PackageInput): { root: string; files: (ManifestFile & { data: Uint8Array })[]; left: Left[] } {
  const root = `${i.project.slug.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60) || 'invention'}-design-${i.project.version}`; const left = [...i.left]; const files: (ManifestFile & { data: Uint8Array })[] = []; let sum = 0; const seen = new Set<string>();
  const add = (f: { path: string; data: Uint8Array; origin: Origin; docVersion?: number | null; note?: string }) => {
    if (!okName(f.path) || f.path === 'manifest.json') return void left.push({ path: f.path.slice(0, 200), why: 'Its name cannot be written into a package.' }); if (seen.has(f.path.toLowerCase())) return void left.push({ path: f.path, why: 'Another file has the same name.' });
    if (f.data.length > LIMITS.file) return void left.push({ path: f.path, why: `It is larger than ${LIMITS.file / 1e6} MB.` }); if (files.length >= LIMITS.files - 1) return void left.push({ path: f.path, why: `A package holds at most ${LIMITS.files} files.` }); if (sum + f.data.length > LIMITS.all) return void left.push({ path: f.path, why: `The package would be larger than ${LIMITS.all / 1e6} MB.` });
    seen.add(f.path.toLowerCase()); sum += f.data.length; files.push({ path: f.path, bytes: f.data.length, sha256: sha(f.data), origin: f.origin, ...(f.docVersion !== undefined ? { docVersion: f.docVersion } : {}), ...(f.note ? { note: f.note } : {}), data: f.data });
  };
  /* The files beside the design are decided on first, so that the page about limits can name what was left out. The texts are small and always fit. */ const texts = (l: Left[]) => generated({ ...i, left: l }); const room = texts(left).reduce((n, t) => n + enc(t.text).length, 0); sum = room; const before = files.length;
  for (const b of [...i.beside].sort((a, b) => (a.path < b.path ? -1 : 1))) add(b); sum -= room; const beside = files.splice(before);
  for (const t of texts(left)) add({ path: t.path, data: enc(t.text), origin: 'generated', docVersion: i.project.version }); files.push(...beside);
  return { root, files, left };
}

// ---- tar, the plain kind (ustar) ----
const field = (b: Uint8Array, at: number, len: number, s: string) => { const e = enc(s); if (e.length > len) throw new Error('A name is too long for a package'); b.set(e, at); };
const octal = (n: number, len: number) => n.toString(8).padStart(len - 1, '0') + '\0';
/** Splits a long name the way ustar wants it: a folder part of at most 155 signs and a rest of at most 100. */
const split = (p: string): [string, string] | null => { if (enc(p).length <= 100) return ['', p]; for (let k = p.indexOf('/'); k !== -1; k = p.indexOf('/', k + 1)) if (k <= 155 && p.length - k - 1 <= 100) return [p.slice(0, k), p.slice(k + 1)]; return null; };
export function tar(entries: Entry[], mtime: number): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const e of entries) {
    const names = split(e.path); if (!names) throw new Error(`"${e.path.slice(0, 80)}" is too long for a package`); const h = new Uint8Array(512); field(h, 0, 100, names[1]); field(h, 100, 8, octal(0o644, 8)); field(h, 108, 8, octal(0, 8)); field(h, 116, 8, octal(0, 8)); field(h, 124, 12, octal(e.data.length, 12)); field(h, 136, 12, octal(Math.max(0, Math.floor(mtime)), 12)); h.fill(32, 148, 156); h[156] = 48; field(h, 257, 6, 'ustar\0'); field(h, 263, 2, '00'); field(h, 345, 155, names[0]);
    let s = 0; for (const x of h) s += x; field(h, 148, 8, `${s.toString(8).padStart(6, '0')}\0 `); parts.push(h, e.data); const pad = (512 - (e.data.length % 512)) % 512; if (pad) parts.push(new Uint8Array(pad));
  }
  parts.push(new Uint8Array(1024)); const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}
/** Reads a tar that holds plain files only. Anything else in it, such as a link, is a reason to stop. */
export function untar(bytes: Uint8Array): Entry[] {
  const out: Entry[] = []; const text = (a: number, n: number) => { const s = bytes.subarray(a, a + n); const z = s.indexOf(0); return new TextDecoder().decode(z === -1 ? s : s.subarray(0, z)); };
  for (let at = 0; at + 512 <= bytes.length;) {
    const h = bytes.subarray(at, at + 512); if (h.every((x) => x === 0)) break; let s = 0; for (let k = 0; k < 512; k++) s += k >= 148 && k < 156 ? 32 : h[k]!; if (s !== parseInt(text(at + 148, 8).trim() || '-1', 8)) throw new Error('The package is damaged: a header does not add up');
    const type = h[156]; if (type !== 48 && type !== 0) throw new Error('The package holds something that is no plain file'); const size = parseInt(text(at + 124, 12).trim(), 8); if (!Number.isFinite(size) || size < 0 || at + 512 + size > bytes.length) throw new Error('The package is damaged: a file is cut off');
    const pre = text(at + 345, 155); const path = `${pre ? `${pre}/` : ''}${text(at, 100)}`; if (!okName(path)) throw new Error('The package holds a file name that is not allowed'); if (out.length >= LIMITS.files + 1) throw new Error('The package holds too many files'); out.push({ path, data: bytes.slice(at + 512, at + 512 + size) }); at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

/** Builds the package in memory. */
export function buildPackage(i: PackageInput): { name: string; bytes: Uint8Array; manifest: Manifest } {
  const c = contents(i); const manifest: Manifest = { format: FORMAT, formatVersion: 1, alchemax: i.alchemax, created: i.created, project: { id: i.project.id, name: i.doc.name }, revision: i.revision, designVersion: i.project.version, files: c.files.map(({ data: _d, ...f }) => f), left: c.left, says: 'Every file of this package is listed with its SHA-256 checksum. A file that is not listed does not belong to it. Nothing in it was built or measured by ALCHEMAX.' };
  const all: Entry[] = [{ path: `${c.root}/manifest.json`, data: enc(scrub(i.clean ? i.clean(JSON.stringify(manifest, null, 1)) : JSON.stringify(manifest, null, 1))) }, ...c.files.map((f) => ({ path: `${c.root}/${f.path}`, data: f.data }))]; const t = Date.parse(i.created);
  return { name: `${c.root}.tar`, bytes: tar(all, Number.isFinite(t) ? t / 1000 : 0), manifest };
}

export interface Checked { ok: boolean; problems: string[]; manifest: Manifest | null; files: string[] }
/** Reads a package back and proves it: one folder, a manifest, exactly the files that it lists, every checksum, and a design that can be read. */
export function checkPackage(bytes: Uint8Array): Checked {
  const problems: string[] = []; let l: Entry[]; try { l = untar(bytes); } catch (e) { return { ok: false, problems: [e instanceof Error ? e.message : 'The package cannot be read'], manifest: null, files: [] }; }
  const roots = new Set(l.map((e) => e.path.split('/')[0])); if (roots.size !== 1 || l.some((e) => !e.path.includes('/'))) return { ok: false, problems: ['The package does not have exactly one folder'], manifest: null, files: l.map((e) => e.path) }; const root = [...roots][0]!; const rel = new Map(l.map((e) => [e.path.slice(root.length + 1), e.data])); if (rel.size !== l.length) problems.push('Two files have the same name');
  let m: Manifest | null = null; try { m = JSON.parse(new TextDecoder().decode(rel.get('manifest.json') ?? new Uint8Array())) as Manifest; } catch { /* said below */ } if (!m || m.format !== FORMAT || !Array.isArray(m.files)) return { ok: false, problems: [...problems, 'The manifest is missing or cannot be read'], manifest: null, files: [...rel.keys()] };
  const listed = new Set<string>(); for (const f of m.files) { if (typeof f?.path !== 'string' || listed.has(f.path)) { problems.push('The manifest lists a file twice or without a name'); continue; } listed.add(f.path); const d = rel.get(f.path); if (!d) { problems.push(`${f.path} is listed and not there`); continue; } if (d.length !== f.bytes || sha(d) !== f.sha256) problems.push(`${f.path} is not what the manifest says: its checksum differs`); }
  for (const k of rel.keys()) if (k !== 'manifest.json' && !listed.has(k)) problems.push(`${k} is there and not listed`);
  const d = rel.get('design.json'); if (!d) problems.push('The design itself is missing'); else try { const v = ProjectDoc.safeParse(upgradeDoc(JSON.parse(new TextDecoder().decode(d)))); if (!v.success) problems.push(`The design inside cannot be read: ${v.error.issues[0]!.message}`); } catch { problems.push('The design inside cannot be read'); }
  return { ok: problems.length === 0, problems, manifest: m, files: [...rel.keys()].sort() };
}

/** Sentences that ask for the whole invention as one file. The answer points at the place where it is made, and makes nothing. */
export function packageWords(text: string): { says: string[]; place: 'fabrication' } | null {
  const t = text.trim().toLowerCase().replace(/[.!?\s]+$/, ''); if (t.length > 160 || /\b(?:not|never|don't|dont)\b/.test(t)) return null;
  const whole = /^(?:(?:please|can you|could you|now|then) )*(?:export|download|save|package|bundle|give me|make|create|build|prepare)\b.{0,40}\b(?:(?:complete|whole|entire|full) (?:invention|project|design)|everything|invention package|(?:project|design) package|package of (?:the|this|my) (?:invention|project|design))\b/.test(t) || /^(?:(?:please|can you|could you) )*(?:export|package) (?:it all|all of it|the invention)$/.test(t);
  return whole ? { says: ['The invention package is one file with everything this design really has: the design itself, requirements, wiring, power, bill of materials, drawings and solids, programs, assembly, plans for the bench, your own readings, and a page about what is not established.', 'It is made for the design as it is now, and every file in it is listed with a checksum. Nothing is sent anywhere: the file is saved on this computer.'], place: 'fabrication' } : null;
}
