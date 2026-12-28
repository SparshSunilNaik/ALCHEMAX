// Routes of the invention package. They read the design and the files beside it, and build the package in memory. Nothing is written, and no file is reached through a link.
import { FORMAT, LIMITS, ORIGINS, buildPackage, checkPackage, contents, hasPath, type Beside, type Left, type PackageInput } from '../../core/package.ts';
import { VERSION, type Engine } from '../engine.ts';
import { readInside, sha256 } from '../files.ts';
import { redact } from '../secrets.ts';
import type { AreaCtx } from './fab.ts';

const TEXT = /\.(?:c|h|cpp|hpp|cc|ino|py|txt|md|json|ini|cmake|toml|yaml|yml|cfg|csv|scad|svg|net|kicad_sch|kicad_pcb|ld|s|S|mk)$|(?:^|\/)(?:CMakeLists\.txt|Makefile|platformio\.ini)$/; const FW = 'firmware';
/** A file of the project folder, or the reason why it stays out. Text that holds a key or a folder of this computer does not travel. */
function take(root: string, rel: string, left: Left[], as: string): Buffer | null {
  let b: Buffer; try { b = readInside(root, rel); } catch (e) { left.push({ path: as, why: e instanceof Error ? e.message : 'It cannot be read.' }); return null; }
  if (b.length > LIMITS.file) { left.push({ path: as, why: `It is larger than ${LIMITS.file / 1e6} MB.` }); return null; }
  /* Every file that is text is read, whatever it is called. A key does not need a known ending. */ /* A small file with zero bytes can be a key in another encoding, or one with a byte added. It is read both ways before it goes in. */ /* The size makes no difference: a long log with a key at its end is read to its end. */ const texts = !b.includes(0) ? [b.toString('utf8')] : [b.toString('latin1').replace(/\0/g, ''), b.toString('utf16le'), b.length % 2 === 0 ? Buffer.from(b).swap16().toString('utf16le') : '']; for (const t of texts) { if (hasPath(t) || redact(t) !== t) { left.push({ path: as, why: 'It holds something that looks like a key, or the name of a folder on this computer. Look at it, and add it by hand if it is harmless.' }); return null; } }
  return b;
}
/** Everything the package is made from, for one project as it is now. */
export function gather(e: Engine, id: string): PackageInput {
  const s = e.store; const p = s.project(id); const root = s.projectDir(p); const left: Left[] = []; const beside: Beside[] = []; const ev = s.evidenceList(p.id, { limit: 200 }); const made = new Map(ev.map((x) => [x.id, x.docVersion]));
  /* The newest record of each path. A file that differs from its record was changed by somebody, and is called the owner's. */ const newest = new Map<string, ReturnType<typeof s.artifacts>[number]>(); for (const a of s.artifacts(p.id)) if (!newest.has(a.path)) newest.set(a.path, a);
  for (const a of newest.values()) {
    if (a.path.startsWith(`${FW}/`) || a.path.startsWith('lab/')) continue; const v = a.evidenceId ? made.get(a.evidenceId) ?? null : null; const older = v !== null && v !== p.version; const solid = a.path.startsWith('artifacts/enclosure/'); const tail = a.path.replace(/^artifacts\//, '').replace(/^enclosure\//, '');
    const as = solid ? `mechanical/${older ? `solids-of-design-version-${v}` : v === null ? 'solids-of-unknown-state' : 'solids'}/${tail}` : `files/${older ? `of-design-version-${v}/` : ''}${tail}`; const b = take(root, a.path, left, as); if (!b) continue; const same = sha256(b) === a.sha256;
    beside.push({ path: as, data: b, origin: same ? 'stored' : 'owner', docVersion: same ? v : null, ...(older && same ? { note: `Made for design version ${v}. The design is at version ${p.version} now, so this file may no longer fit it.` } : !same ? { note: 'Changed since ALCHEMAX wrote it, so nobody knows which state of the design it belongs to.' } : v === null ? { note: 'Nobody recorded which state of the design it was made for.' } : {}) });
  }
  let fw: { path: string; bytes: number }[] = []; try { fw = p.doc.firmware ? e.fwFiles(p.id) : []; } catch (x) { left.push({ path: 'firmware', why: x instanceof Error ? x.message : 'The folder cannot be read.' }); }
  for (const f of fw.slice(0, LIMITS.files)) { const as = `firmware/${f.path}`; const b = take(root, `${FW}/${f.path}`, left, as); if (b) beside.push({ path: as, data: b, origin: s.isOwners(p.id, `${FW}/${f.path}`, b) ? 'owner' : 'stored' }); }
  const all = s.measurements(p.id); const mine = all.filter((m) => m.confirmed && !m.withdrawn); const waiting = all.filter((m) => !m.confirmed && !m.withdrawn).length; if (waiting) left.push({ path: 'measurements.csv', why: `${waiting} reading${waiting === 1 ? ' was' : 's were'} never confirmed by you, so ${waiting === 1 ? 'it is' : 'they are'} not in the list.` });
  return { project: { id: p.id, slug: p.slug, name: p.name, version: p.version }, revision: s.revisions(p.id)[0]?.number ?? null, alchemax: VERSION, created: new Date().toISOString(), doc: p.doc, clean: redact, lookup: s.lookup, owned: s.owned(), all: s.parts(), evidence: ev.map((x) => ({ id: x.id, kind: x.kind, level: x.level, title: x.title, outcome: x.outcome, tool: x.tool, toolVersion: x.toolVersion, docVersion: x.docVersion, created: x.created })),
    readings: mine.map((m) => ({ name: m.name, quantity: m.quantity, value: m.value, text: m.text, unit: m.unit, uncertainty: m.uncertainty, expected: m.expected, tolerance: m.tolerance, expectedFrom: m.expectedFrom, component: m.component, revision: m.revision, instrument: m.instrument, conditions: m.conditions, verdict: m.verdict, taken: m.taken, source: m.source === 'imported' ? 'Imported, and confirmed by you' : 'Reported by you' })), beside, left };
}
export function makePackage(e: Engine, id: string) { const r = buildPackage(gather(e, id)); const c = checkPackage(r.bytes); if (!c.ok) throw new Error(`The package did not pass its own check: ${c.problems[0]}`); return r; }

export function routes({ e, on, job }: AreaCtx): void {
  on('GET', '/api/projects/:id/package/contents', (c) => { const i = gather(e, c.p[0]!); const x = contents(i); return { format: FORMAT, name: `${x.root}.tar`, revision: i.revision, designVersion: i.project.version, origins: ORIGINS, files: x.files.map(({ data: _d, ...f }) => f), left: x.left, bytes: x.files.reduce((n, f) => n + f.bytes, 0) }; });
  // Always a download and never shown: the package holds text from anywhere.
  on('GET', '/api/projects/:id/package', (c) => job(() => { const r = makePackage(e, c.p[0]!); const b = Buffer.from(r.bytes); c.res.writeHead(200, { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'", 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-resource-policy': 'same-origin', 'content-disposition': `attachment; filename="${r.name}"`, 'content-length': b.length }); c.res.end(b); return undefined; }));
}
