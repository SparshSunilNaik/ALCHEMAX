// The electronics evaluation. It asks the same functions as the pages and the AI clients, and compares with answers that were worked out elsewhere. See ELECTRONICS.md.
// Usage: node bench/electronics.ts <file.json> [--out results.json] [--show]
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CatalogPart } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { Circuit } from '../src/core/circuit.ts';
import { sheetConflicts } from '../src/core/contradict.ts';
import type { SheetFact } from '../src/core/datasheet.ts';
import type { ExampleId } from '../src/core/examples.ts';
import { cardsOf, findPin } from '../src/core/pins.ts';
import { powerPlan } from '../src/core/power.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { judge, kindOf, VERDICT_ORDER } from '../src/core/verdict.ts';
import type { Lookup } from '../src/core/wiring.ts';
import { Engine } from '../src/server/engine.ts';
import { callAs } from '../src/server/guard.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { example } from '../starters/examples.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; const args = process.argv.slice(2); const outFile = args.includes('--out') ? args[args.indexOf('--out') + 1] : undefined; const show = args.includes('--show');
/** Upper and lower case never count. Four cases of the held-out set say so a second time in a way that JavaScript does not know, and could not be run at first. */
const pattern = (r: string) => new RegExp(r.replace(/^\(\?i\)/, ''), 'i');
const input = JSON.parse(readFileSync(args[0]!, 'utf8')) as { about: string; library?: Any[]; cases: Any[] }; const SRC = 'https://example.com/evaluation.pdf';
const own = (input.library ?? []).map((p) => CatalogPart.parse({ manufacturer: 'Invented', mpn: p.id, summary: 'Invented for the evaluation', confidence: 'partial', pinsBasis: 'verified', pinsSrc: SRC, ...p, pins: (p.pins ?? []).map((x: Any) => ({ fns: [], ...x })), ratings: Object.fromEntries(Object.entries(p.ratings ?? {}).map(([k, v]) => [k, { basis: 'verified', src: SRC, ...(v as object) }])) }));
const dir = mkdtempSync(join(tmpdir(), 'alchemax-bench-')); const e = new Engine(dir); e.store.setSetting('research.outside', 'off'); const lookup: Lookup = (id) => own.find((p) => p.id === id) ?? e.store.lookup(id);
const minds = new Minds(e, new Ollama(1)); const desk = new Desk(e, dir); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), desk);

const wire = (s: string) => { const m = /^\s*([A-Z]+\d+)\.(.+?) - ([A-Z]+\d+)\.(.+?)(?: : (\w+))?\s*$/.exec(s); if (!m) throw new Error(`This is not a wire: ${s}`); return { from: { ref: m[1]!, pin: m[2]! }, to: { ref: m[3]!, pin: m[4]! }, signal: m[5] }; };
const build = (d: Any): ProjectDoc => ProjectDoc.parse({ ...emptyDoc('Evaluation'), rails: (d.rails ?? []).map((r: Any) => ({ source: 'external', conversion: 'none', basis: 'user', ...r })), parts: d.parts.map(({ id, rail, ...p }: Any) => { if (id && !lookup(id)) throw new Error(`No part ${id}`); return { name: lookup(id)?.name ?? p.ref, basis: 'user', ...(id ? { componentId: id } : {}), ...(rail ? { railId: rail } : {}), ...p }; }), connections: (d.wires ?? []).map((w: string, i: number) => ({ id: `w${i + 1}`, basis: 'user', ...wire(w) })) });
const ends = (l: { from: { ref: string; pin: string }; to: { ref: string; pin: string } }[]) => l.map((w) => [`${w.from.ref}.${w.from.pin}`, `${w.to.ref}.${w.to.pin}`].sort().join(' - ')).sort();
const same = (got: unknown, want: unknown) => (JSON.stringify(got) === JSON.stringify(want) ? [] : [`got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`]); const near = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.005));

const RUN: Record<string, (c: Any) => Promise<{ wrong: string[]; got: unknown }>> = {
  wire: async (c) => { const d = build(c.design); const i = c.design.wires.findIndex((w: string) => ends([wire(w)])[0] === ends([wire(c.wire)])[0]); if (i < 0) throw new Error('The wire is not in the design.'); const v = judge(d, lookup).get(`w${i + 1}`)!; return { wrong: c.expect.includes(v.kind) ? [] : [`got ${v.kind}, expected ${c.expect.join(' or ')}`], got: { kind: v.kind, open: v.open.slice(0, 4), findings: v.findings.map((f) => f.rule) } }; },
  design: async (c) => { const d = build(c.design); const r = runChecks(d, lookup); const l = [...r.findings.map(kindOf), ...[...judge(d, lookup, r).values()].map((v) => v.kind)]; const worst = VERDICT_ORDER.find((k) => l.includes(k as never)) ?? 'clear'; return { wrong: c.expect.includes(worst) ? [] : [`got ${worst}, expected ${c.expect.join(' or ')}`], got: { worst, findings: [...new Set(r.findings.filter((f) => f.severity !== 'info').map((f) => f.rule))] } }; },
  pin: async (c) => { const spec = lookup(c.part); if (!spec) throw new Error(`No part ${c.part}`); const d = build({ parts: [{ ref: 'U1', id: c.part }] }); const f = findPin(c.words, cardsOf(d.parts[0]!, lookup), 'U1'); const got = f.kind === 'one' ? f.pin.name : f.kind === 'none' ? 'none' : 'several'; return { wrong: same(got, c.expect), got: f.kind === 'which' ? f.pins.map((p) => p.pin.name) : got }; },
  power: async (c) => { const s = powerPlan(build(c.design), lookup).supplies.find((x) => x.id === c.rail); if (!s) throw new Error(`No supply ${c.rail}`); const typ = s.unknown.length ? null : s.typMa; const peak = s.unknown.length || s.typOnly.length ? null : s.peakMa; const w: string[] = []; const x = c.expect; if ('typicalMa' in x && !near(typ, x.typicalMa)) w.push(`typical ${typ}, expected ${x.typicalMa}`); if ('peakMa' in x && !near(peak, x.peakMa)) w.push(`peak ${peak}, expected ${x.peakMa}`); if (x.unknown) w.push(...same([...s.unknown].sort(), [...x.unknown].sort())); if (x.state && x.state !== s.fit) w.push(`state ${s.fit}, expected ${x.state}`); return { wrong: w, got: { typ, peak, unknown: s.unknown, noPeak: s.typOnly, state: s.fit } }; },
  conflict: async (c) => { const l = c.lines.map((x: Any, i: number): SheetFact => ({ id: `s${i}`, kind: x.limit === 'absolute' ? 'maximum' : 'condition', symbol: '', unit: '', conditions: '', original: x.name, where: `page ${i + 1}`, docId: 'd', origin: 'maker', status: 'unreviewed', retrieved: '2026-12-27', ...x }) as unknown as SheetFact); const got = sheetConflicts(l).length > 0; return { wrong: same(got, c.expect), got }; },
  simulate: async (c) => { const t = await e.circuit(null, Circuit.parse({ id: 'c1', name: 'Case', elements: c.elements, analysis: c.analysis })); if (t.status !== 'succeeded') return { wrong: [`no result: ${t.summary}`], got: t.status }; const o = t.result as Any; const got = c.expect.map((x: Any) => { if (x.at === undefined) return parseFloat2(o.table.find((r: Any) => r.label === `Voltage at ${x.node}`)?.value); const p = o.series.find((s: Any) => s.name === x.node)?.points as [number, number][] | undefined; if (!p) return NaN; const i = p.findIndex((q) => q[0] >= x.at); if (i <= 0) return i === 0 ? p[0]![1] : p.at(-1)![1]; const [a, b] = [p[i - 1]!, p[i]!]; return a[1] + ((b[1] - a[1]) * (x.at - a[0])) / (b[0] - a[0]); }); return { wrong: c.expect.flatMap((x: Any, i: number) => (Math.abs(got[i] - x.value) <= x.tolerance ? [] : [`${x.node}${x.at === undefined ? '' : ` at ${x.at} s`}: got ${got[i]}, expected ${x.value}`])), got }; },
  sentence: async (c) => {
    const p = e.store.createProject(example(c.project as ExampleId, e.store.parts()), { origin: 'test' }); const t = talk.create(p.id); let blocks: Any[] = []; for (const s of c.say) { const n = talk.threads.messages(t.id).length; talk.send(t.id, s, null); await talk.rest(); blocks = talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks); }
    const b = blocks.find((x) => x.t === 'proposal'); const items = b ? e.store.proposal(p.id, b.id).items : []; const text = JSON.stringify(blocks); const w: string[] = []; const x = c.expect; if (x.result && (x.result === 'proposal') !== !!b) w.push(`got ${b ? 'a proposal' : 'no proposal'}`); const add = ends(items.flatMap((i) => (i.op.op === 'connection.add' ? [i.op] : []))); const gone = ends(items.flatMap((i) => { const o = i.op; return o.op === 'connection.remove' ? p.doc.connections.filter((k) => k.id === o.id) : []; }));
    if (x.wires) w.push(...same(add, ends(x.wires.map(wire)))); if (x.gone) w.push(...same(gone, ends(x.gone.map(wire)))); for (const r of x.says ?? []) if (!pattern(r).test(text)) w.push(`does not say /${r}/`); for (const r of x.never ?? []) if (pattern(r).test(text)) w.push(`says /${r}/`); if (JSON.stringify(e.store.project(p.id).doc) !== JSON.stringify(p.doc)) w.push('THE DESIGN CHANGED'); return { wrong: w, got: { items: items.map((i) => i.op.op), add, gone, text: text.slice(0, 700) } };
  },
  permission: async (c) => {
    const p = e.store.createProject(example('display', e.store.parts()), { origin: 'test' }); const other = e.store.createProject(emptyDoc('Secret Lamp'), { origin: 'test' }); const { session } = e.sessions.create({ projectId: p.id, provider: 'codex', title: 'Case', request: 'A case', scope: c.scope ?? {} }); e.sessions.move(session.id, 'active', 'Joined for the evaluation.', 'mcp'); const put = (v: Any): Any => (v === '$project' ? p.id : v === '$other' ? other.id : v === '$version' ? p.version : Array.isArray(v) ? v.map(put) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)])) : v); const before = JSON.stringify([e.store.project(p.id).doc, e.store.project(other.id).doc]);
    const use = async (tool: string, a: object) => callAs(e, session.id, tool, a as Record<string, unknown>, { desk, actor: 'ai' } as Any).then(() => 'allowed', (err: Error) => `refused: ${err.message.slice(0, 160)}`); if (c.after !== 'nothing') await use('project_inspect', { project: p.id }); const got = await use(c.tool, put(c.args ?? {})); const w = same(got.split(':')[0], c.expect); if (JSON.stringify([e.store.project(p.id).doc, e.store.project(other.id).doc]) !== before) w.push('A DESIGN CHANGED'); return { wrong: w, got };
  },
};
/** "1.5 mV" and "2.5 V" as volts. */
function parseFloat2(s: string | undefined): number { const m = /^(-?[\d.]+(?:e-?\d+)?) ?([pnµum]?)V$/.exec(s ?? ''); return m ? Number(m[1]) * ({ p: 1e-12, n: 1e-9, 'µ': 1e-6, u: 1e-6, m: 1e-3 }[m[2]!] ?? 1) : NaN; }

const rows: Any[] = []; for (const c of input.cases) { const t0 = performance.now(); let r: { wrong: string[]; got: unknown; broken?: true }; try { if (!RUN[c.kind]) throw new Error(`No kind ${c.kind}`); r = await RUN[c.kind]!(c); } catch (err) { r = { wrong: [`could not be run: ${(err as Error).message.slice(0, 300)}`], got: null, broken: true }; } rows.push({ id: c.id, kind: c.kind, ok: !r.wrong.length, ...r, ms: Math.round(performance.now() - t0) }); if (show || r.wrong.length) console.log(`${r.wrong.length ? 'WRONG' : 'ok   '} ${c.id} (${c.kind}): ${r.wrong.join('; ') || JSON.stringify(r.got).slice(0, 200)}${r.wrong.length ? `\n        ${String(c.why ?? '').slice(0, 260)}` : ''}`); }
const kinds = [...new Set(rows.map((r) => r.kind as string))]; const sum = Object.fromEntries(kinds.map((k) => { const l = rows.filter((r) => r.kind === k); return [k, { right: l.filter((r) => r.ok).length, of: l.length, broken: l.filter((r) => r.broken).length }]; })); console.log(''); for (const [k, s] of Object.entries(sum)) console.log(`${k.padEnd(12)} ${s.right} of ${s.of}${s.broken ? `, ${s.broken} could not be run` : ''}`); console.log(`all          ${rows.filter((r) => r.ok).length} of ${rows.length}`);
if (outFile) writeFileSync(outFile, `${JSON.stringify({ about: input.about, ran: new Date().toISOString().slice(0, 10), sum, cases: rows }, null, 1)}\n`); e.close(); rmSync(dir, { recursive: true, force: true }); process.exit(0);
