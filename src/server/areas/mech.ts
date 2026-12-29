// Routes of the mechanical workbench: findings, drawings and data, and a look at what an operation would do without storing anything.
import { z } from 'zod';
import { applyMech, MECH_BLIND, MECH_RULES, mechFindings, MechOp, MECH_SIDES, outer, titleMech } from '../../core/mech.ts';
import { drawingSvg, mechJson, panelSvg, VIEWS, type View } from '../../core/mechdraw.ts';
import { mechWords } from '../../core/mechwords.ts';
import type { Engine } from '../engine.ts';
import { UserError } from '../files.ts';
import { solidInput, stl } from '../shapes.ts';
export interface AreaCtx { e: Engine; /** Registers a route. ":id" stands for one path part, which arrives in c.p. */ on: (method: string, path: string, h: (c: { p: string[]; body: () => Promise<unknown>; url: URL; res: import('node:http').ServerResponse }) => unknown) => void; /** Wraps slow work, so that not too much runs at once. */ job: <T>(f: () => T) => T }
const file = (res: import('node:http').ServerResponse, name: string, type: string, data: string | Buffer) => { res.writeHead(200, { 'content-type': type, 'content-disposition': `attachment; filename="${name.replace(/[^\w.-]/g, '-')}"`, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }); res.end(data); return undefined; };
export function routes({ e, on, job }: AreaCtx): void {
  const doc = (id: string) => e.store.project(id);
  on('GET', '/api/projects/:id/mechanical', (c) => { const p = doc(c.p[0]!); return { findings: mechFindings(p.doc), rules: MECH_RULES, blind: MECH_BLIND, outside: p.doc.enclosure ? outer(p.doc.enclosure) : null, version: p.version }; });
  // What an operation would leave behind. Nothing is stored, and nothing counts as decided.
  on('POST', '/api/projects/:id/mechanical/preview', async (c) => { const b = z.object({ ops: z.array(MechOp).min(1).max(40) }).strict().parse(await c.body()); const p = doc(c.p[0]!); const d = structuredClone(p.doc); const titles = b.ops.map((o) => titleMech(o, p.doc)); try { b.ops.forEach((o, i) => applyMech(d, o, 'user', `preview-${i}`)); } catch (x) { return { ok: false, why: x instanceof Error ? x.message : 'This cannot be done', titles }; } return { ok: true, titles, before: mechFindings(p.doc), after: mechFindings(d), outside: d.enclosure ? outer(d.enclosure) : null }; });
  on('POST', '/api/projects/:id/mechanical/words', async (c) => { const b = z.object({ text: z.string().min(1).max(600) }).strict().parse(await c.body()); const p = doc(c.p[0]!); return { result: mechWords(b.text, p.doc) }; });
  on('GET', '/api/projects/:id/mechanical/drawing/:id', (c) => { const p = doc(c.p[0]!); const v = c.p[1]!; if (!(v in VIEWS)) throw new UserError('There is no such view', 404); const bad = new Set(mechFindings(p.doc).filter((f) => f.level === 'error').flatMap((f) => f.on)); return file(c.res, `${p.slug}-${v}.svg`, 'image/svg+xml', drawingSvg(p.doc, v as View, bad)); });
  on('GET', '/api/projects/:id/mechanical/panel/:id', (c) => { const p = doc(c.p[0]!); const s = c.p[1] as (typeof MECH_SIDES)[number]; if (!MECH_SIDES.includes(s)) throw new UserError('There is no such side', 404); if (!p.doc.enclosure) throw new UserError('Define an enclosure first'); return file(c.res, `${p.slug}-panel-${s}.svg`, 'image/svg+xml', panelSvg(p.doc, s)); });
  on('GET', '/api/projects/:id/mechanical/data', (c) => { const p = doc(c.p[0]!); return file(c.res, `${p.slug}-mechanical.json`, 'application/json', JSON.stringify(mechJson(p.doc, mechFindings(p.doc)), null, 2)); });
  // A mounting plate has no lid, so it does not go through the export of base and lid. The solid is computed and handed over, and no record says that anything was proven.
  on('POST', '/api/projects/:id/mechanical/plate', (c) => job(async () => { const p = doc(c.p[0]!); let input: string; try { input = solidInput(p.doc, { plate: true }); } catch (x) { throw new UserError(x instanceof Error ? x.message : 'This cannot be built'); } const m = await e.worker<{ base: { status: string; bodies: number; positions: number[]; triangles: number[] } }>('geometry', input, AbortSignal.timeout(60_000), 60_000); if (m.base.bodies !== 1) throw new UserError('The plate falls apart into separate pieces. Nothing was exported.'); e.store.emit('bench.work', { what: 'solid' }, { projectId: p.id }); return file(c.res, `${p.slug}-plate.stl`, 'model/stl', stl(m.base)); }));
}
