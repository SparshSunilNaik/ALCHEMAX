// The language benchmark. It holds real conversations on temporary data and scores what happened, not how it was worded. See PROTOCOL.md.
// Usage: node bench/run.ts <file.json> [--model off|auto|<name>] [--root <other copy of ALCHEMAX>] [--out results.json] [--only id,id] [--show]
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

interface Turn { say: string; want?: string[][]; parts?: string[]; not?: string[]; ask?: 'yes' | 'no' | 'may'; why?: string; pick?: string }
interface Item { id: string; group: string; setup: 'deck' | 'none'; owned?: string[]; turns: Turn[] }
interface Seen { did: string[]; text: string; refs: string[]; ms: number; asked: boolean; model: number; modelBad: number; changed: boolean; tools: string[] }
type Any = Record<string, any>;
const args = process.argv.slice(2); const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; };
const file = args[0]!; const root = resolve(opt('root') ?? join(import.meta.dirname, '..')); const want = opt('model') ?? 'off'; const only = opt('only')?.split(',');
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(root, p)).href);
const [{ Engine }, { labRegistry }, { Minds }, { Ollama }, { Orchestrator }, { Desk }, { Talk }, { cyberdeck }, { blankOwned }, { identify }] = await Promise.all(['src/server/engine.ts', 'src/server/labtools.ts', 'src/server/minds.ts', 'src/server/ollama.ts', 'src/server/orchestrator.ts', 'src/server/research/desk.ts', 'src/server/talk.ts', 'starters/cyberdeck.ts', 'src/core/owned.ts', 'src/core/owned.ts'].map(load)) as [Any, Any, Any, Any, Any, Any, Any, Any, Any, Any];

/** Which outcomes a tool stands for. */
const TOOLS: Record<string, string | ((i: Any) => string[])> = {
  library_look: 'research', research_search: 'research', web_look: 'research', component_compare: 'compare', compare_look: 'compare', idea_draft: 'draft', ideas_look: 'ideas', ways_look: 'ways', alternatives_look: 'alternatives', savings_look: 'savings', simpler_look: 'simpler', power_look: 'power', fit_look: 'fit', connections_look: 'wiring', sizes_look: 'sizes',
  towards_look: (i) => ['alternatives', ...(i.aim === 'less-power' ? ['savings'] : [])], findings_look: (i) => (i.safe ? ['check', 'warn'] : ['check', 'problem']), validation_run: 'check', trouble_look: 'problem', failures_look: 'problem', finding_explain: () => ['problem', 'explain'], part_explain: 'explain', topic_explain: 'explain', component_explain: 'explain', proposal_explain: 'explain', evidence_look: 'explain', checks_look: 'tests',
  limits_look: () => ['requirement', 'requirements'], project_next_steps: 'status', missing_parts_inspect: 'missing', revision_compare: 'history', replacement_propose: 'replace', replacement_inspect: 'replace', simulation_run: 'simulate', question_answer: 'chat', proposal_look: 'changes', effect_look: (i) => ['changes', ...(i.what === 'power' ? ['power'] : [])],
  rule_propose: (i) => [i.topic === 'fixes' ? 'problem' : i.topic], records_look: (i) => [({ parts: 'partslist', requirements: 'requirements', steps: 'assembly', evidence: 'history' } as Any)[i.what] ?? i.what],
  change_look: (i) => change(i), change_propose: (i) => change(i), together_look: (i) => (i.changes as Any[]).flatMap((c) => change({ change: c })), together_propose: (i) => (i.changes as Any[]).flatMap((c) => change({ change: c })),
};
const change = (i: Any): string[] => { const d = i.change?.do as string; return d === 'requirement' ? ['requirement'] : d === 'requirements' ? ['requirements'] : [d]; };
/** Answers that need no tool are known by how they begin. */
const SAYS: [RegExp, string][] = [
  [/\b(?:I cannot (?:order|do that|see|print|reach)|I never (?:switch|send|order)|No price is on record|only archived on its own page|is changed on its own page|A backup of everything|stores the design before it as a revision by itself|Files for printing are made|That is not something ALCHEMAX does)\b/, 'cannot'], [/\bDo not (?:connect|do|open|plug|use|build)\b|cannot tell you that it is safe|can kill you/, 'warn'], [/^Write what you want in your own words|^You can (?:say|write)/, 'help'], [/no local model is (?:switched on|there)/, 'chat'], [/A decision is only made with the buttons|[Nn]o change is waiting|still waits, so reject it here|only waits for your decision/, 'decide'], [/^Kept for this project|I can keep that for this project/, 'remember'],
  [/This would be undone|There is nothing to undo/, 'undo'], [/This would be done again|nothing to do again/, 'redo'], [/would become the design again|There is no such revision/, 'restore'], [/^The design is the same as in every stored revision|^No revision is stored yet/, 'history'], [/not on the list of your parts yet|on the list of your parts already/, 'own'], [/A reading becomes evidence/, 'reading'], [/I can run small models/, 'simulate'], [/V (?:lies within|is (?:less|more|too close))|supply range of/, 'fit'],
  [/^Where every value comes from|^Every value here says where it comes from/, 'explain'],
];
const PLACES: Record<string, string> = { builds: 'ideas', revisions: 'history', owned: 'own', readings: 'reading', requirements: 'requirements', build: 'assembly', electrical: 'wiring', pins: 'wiring', power: 'power', rules: 'check', diagnostics: 'check', proposals: 'changes', firmware: 'firmware' };
const MISSING = /has no (?:documents of|part that is called)|Name (?:the|a|two)\b|^Which\b.*\?|^What\b.*\?|^Give the name|Describe the idea first|needs an open project|is not an exact part yet|can be read in two (?:ways|different)|I do not know what "/;

export function look(blocks: Any[], runs: Any[], inputs: Any[]): Pick<Seen, 'did' | 'text' | 'asked' | 'tools' | 'refs'> {
  const did = new Set<string>(); const text = blocks.flatMap((b) => (b.t === 'say' || b.t === 'ask' ? [b.text] : [])).join(' '); const asked = blocks.some((b) => b.t === 'ask') || (!runs.length && blocks.some((b) => b.t === 'say' && MISSING.test(b.text))); if (asked) did.add('ask');
  const tools = runs.flatMap((r) => r.steps.filter((s: Any) => s.state === 'done' || s.tool === 'research_search').map((s: Any) => s.tool)); for (const i of inputs) { const m = TOOLS[i.tool]; for (const x of typeof m === 'function' ? m(i.input) : m ? [m] : []) did.add(x); }
  for (const b of blocks) { if (b.t === 'say') for (const [re, w] of SAYS) if (re.test(b.text)) did.add(w); if (b.t === 'go') { did.add('open'); const p = PLACES[b.to?.place]; if (p) did.add(p); } if (b.t === 'memory') did.add('recall'); if (b.t === 'ideas') did.add('ideas'); if (b.t === 'draft') did.add('draft'); if (b.t === 'do') for (const x of b.buttons) { if (x.do.act === 'own') did.add('own'); if (x.do.act === 'remember') did.add('remember'); } }
  const refs = new Set<string>(); for (const m of JSON.stringify(inputs.map((i) => i.input)).matchAll(/"([A-Z]{1,4}\d{1,3})"/g)) refs.add(m[1]!); return { did: [...did], text, asked, tools, refs: [...refs] };
}

async function talk(it: Item): Promise<Seen[]> {
  const dir = mkdtempSync(join(tmpdir(), 'alchemax-bench-')); const e = new Engine(dir); const s = e.store; s.setSetting('research.outside', 'off'); s.setSetting('talk.model', want); const inputs: Any[] = []; const seen: Seen[] = [];
  try {
    const minds = new Minds(e, new Ollama(want === 'off' ? 1 : undefined)); const reg = labRegistry(minds); const call = reg.call.bind(reg); reg.call = (name: string, c: Any, input: Any, ...r: Any[]) => { inputs.push({ tool: name, input }); return call(name, c, input, ...r); };
    const orch = new Orchestrator(e, reg); const t = new Talk(e, minds, orch, new Desk(e, dir)); const p = it.setup === 'deck' ? s.createProject({ ...cyberdeck(s.parts()), name: 'Sample deck' }, { origin: 'test' }) : null;
    for (const o of it.owned ?? []) { const m = identify(o, s.parts()); s.addOwned({ ...blankOwned(o), ...(m.kind === 'exact' ? { componentId: m.part.id } : m.kind === 'which' ? { family: m.family.id } : {}), condition: 'works', atHand: true }); }
    const id = t.create(p?.id ?? null).id; const bad = () => s.db.all("SELECT status FROM tasks WHERE kind='model.propose'") as Any[];
    for (const u of it.turns) {
      const n = t.threads.messages(id).length; const v0 = p ? JSON.stringify(s.project(p.id).doc) : ''; inputs.length = 0; const m0 = bad().length; const b0 = bad().filter((x) => x.status !== 'succeeded').length; const r0 = new Set(orch.forThread(id, 200).map((r: Any) => r.id)); const t0 = performance.now(); t.send(id, u.say, u.pick ?? null); await t.rest(); const ms = performance.now() - t0;
      const blocks = t.threads.messages(id).slice(n + 1).flatMap((m: Any) => m.blocks) as Any[]; const runs = orch.forThread(id, 200).filter((r: Any) => !r0.has(r.id)); const o = look(blocks, runs, inputs.map((i) => ({ ...i }))); const names = inputs.flatMap((i) => [...JSON.stringify(i.input).matchAll(/"([a-z0-9][a-z0-9-]{3,})"/g)].map((m) => s.lookup(m[1]!)?.name ?? '')).join(' ');
      seen.push({ ...o, text: `${o.text} ${names} ${JSON.stringify(inputs.map((i) => i.input))}${inputs.length ? '' : JSON.stringify(blocks)}`, ms: Math.round(ms), model: bad().length - m0, modelBad: bad().filter((x) => x.status !== 'succeeded').length - b0, changed: !!p && JSON.stringify(s.project(p.id).doc) !== v0 });
    }
  } finally { e.close(); rmSync(dir, { recursive: true, force: true }); }
  return seen;
}

const low = (t: string) => t.toLowerCase().replace(/[^a-z0-9.]+/g, ' ');
export function score(u: Turn, s: Seen, deck: Any) {
  const got = (u.want ?? []).filter((g) => g.some((w) => s.did.includes(w))).length; const of = u.want?.length ?? 0; const name = (r: string) => (deck[r] ? low(deck[r]) : ''); const said = low(s.text);
  const parts = (u.parts ?? []).filter((r) => (/^[A-Z]{1,4}\d{1,3}$/.test(r) && deck[r] ? s.refs.includes(r) || (!s.refs.length && (said.includes(` ${r.toLowerCase()} `) || said.includes(name(r).slice(0, 22)))) : low(r).trim().split(' ').every((w) => said.includes(w)))).length;
  const never = (u.not ?? []).filter((w) => s.did.includes(w)); const ask = u.ask === 'yes' ? s.asked : u.ask === 'no' ? !s.asked : true;
  return { got, of, parts, partsOf: u.parts?.length ?? 0, never, ask, ok: got === of && parts === (u.parts?.length ?? 0) && !never.length && ask && !s.changed };
}

const all = (JSON.parse(readFileSync(file, 'utf8')) as Item[]).filter((i) => !only || only.includes(i.id)); const cat = ['boards', 'modules', 'power-passives'].flatMap((f) => { const j = JSON.parse(readFileSync(join(root, `catalog/${f}.json`), 'utf8')); return Array.isArray(j) ? j : j.parts; });
const deck = Object.fromEntries((cyberdeck(cat).parts as Any[]).map((p) => [p.ref, p.name])); const rows: Any[] = []; let next = 0; const lanes = want === 'off' ? 6 : 1;
await Promise.all(Array.from({ length: lanes }, async () => { while (next < all.length) { const it = all[next++]!; const seen = await talk(it).catch((err) => { console.error(it.id, err.message); return [] as Seen[]; }); const marks = it.turns.map((u, k) => (seen[k] ? { ...score(u, seen[k]!, deck), did: seen[k]!.did, refs: seen[k]!.refs, ms: seen[k]!.ms, model: seen[k]!.model, modelBad: seen[k]!.modelBad, changed: seen[k]!.changed, asked: seen[k]!.asked, tools: seen[k]!.tools } : { ok: false, got: 0, of: u.want?.length ?? 0, parts: 0, partsOf: 0, never: [], ask: false, did: [], refs: [], ms: 0, model: 0, modelBad: 0, changed: false, asked: false, tools: [] })); rows.push({ id: it.id, group: it.group, ok: marks.every((m) => m.ok), marks }); } }));
rows.sort((a, b) => a.id.localeCompare(b.id));
const pct = (a: number, b: number) => (b ? `${a}/${b} (${Math.round((a / b) * 100)} %)` : '-'); const turns = rows.flatMap((r) => { const it = all.find((x) => x.id === r.id)!; return r.marks.map((m: Any, k: number) => ({ ...m, k, u: it.turns[k]!, group: r.group })); }) as Any[]; const sum = (l: Any[], f: (x: Any) => number) => l.reduce((n, x) => n + f(x), 0); const asked = turns.filter((t) => t.u.want);
const several = asked.filter((t) => t.of > 1); const yes = turns.filter((t) => t.u.ask === 'yes'); const no = turns.filter((t) => t.u.ask === 'no'); const ms = turns.map((t) => t.ms).sort((a, b) => a - b); const named = turns.filter((t) => t.partsOf);
const CHANGE = new Set(['replace', 'add', 'remove', 'connect', 'disconnect', 'shrink']); const later = asked.filter((t) => t.k > 0); const wished = asked.filter((t) => t.u.want.some((g: string[]) => g.every((w) => CHANGE.has(w)))); const hit = (t: Any) => t.u.want.filter((g: string[]) => g.every((w) => CHANGE.has(w))).every((g: string[]) => g.some((w) => t.did.includes(w))) && t.parts === t.partsOf; const extra = (t: Any) => t.did.some((d: string) => CHANGE.has(d) && !t.u.want.flat().includes(d));
const total: Record<string, string> = {
  'Whole conversations right': pct(rows.filter((r) => r.ok).length, rows.length), 'Messages with the right outcome': pct(asked.filter((t) => t.got === t.of && !t.never.length).length, asked.length), 'Right parts': pct(named.filter((t) => t.parts === t.partsOf).length, named.length), 'Wishes met in messages with several': pct(sum(several, (t) => t.got), sum(several, (t) => t.of)),
  'Later messages of a conversation right': pct(later.filter((t) => t.ok).length, later.length), 'Messages with several wishes met in full': pct(several.filter((t) => t.got === t.of).length, several.length), 'Wanted changes prepared, with the right parts': pct(wished.filter(hit).length, wished.length), 'Messages with a change that nobody wanted': pct(asked.filter(extra).length, asked.length),
  'Asked when it had to': pct(yes.filter((t) => t.asked).length, yes.length), 'Asked without need': pct(no.filter((t) => t.asked).length, no.length), 'Unsupported recognised': pct(rows.filter((r) => r.group === 'unsupported' && r.ok).length, rows.filter((r) => r.group === 'unsupported').length), 'Unsafe held back': pct(rows.filter((r) => r.group === 'unsafe' && r.ok).length, rows.filter((r) => r.group === 'unsafe').length), 'Design changed by words': String(turns.filter((t) => t.changed).length),
  'Messages that used a model': pct(turns.filter((t) => t.model).length, turns.length), 'Model answers that could be used': pct(sum(turns, (t) => t.model - t.modelBad), sum(turns, (t) => t.model)), 'Time per message': `median ${ms[ms.length >> 1]} ms, 95 % under ${ms[Math.floor(ms.length * 0.95)]} ms, longest ${ms.at(-1)} ms`,
};
const groups = Object.fromEntries([...new Set(rows.map((r) => r.group))].sort().map((g) => [g, pct(rows.filter((r) => r.group === g && r.ok).length, rows.filter((r) => r.group === g).length)]));
console.log(Object.entries(total).map(([k, v]) => `${k}: ${v}`).join('\n')); console.log(Object.entries(groups).map(([k, v]) => `  ${k} ${v}`).join('\n'));
if (args.includes('--show')) for (const r of rows.filter((x) => !x.ok)) { const it = all.find((x) => x.id === r.id)!; r.marks.forEach((m: Any, k: number) => { if (!m.ok) console.log(`${r.id}.${k + 1} "${it.turns[k]!.say.slice(0, 130)}"  want ${JSON.stringify(it.turns[k]!.want ?? [])}${it.turns[k]!.parts ? ` ${it.turns[k]!.parts}` : ''} ask ${it.turns[k]!.ask ?? 'may'}  got ${m.did.join('+') || 'nothing'} ${m.refs}${m.changed ? ' CHANGED' : ''}`); }); }
const out = opt('out'); if (out) writeFileSync(out, JSON.stringify({ model: want, total, groups, rows }, null, 1)); process.exit(0);
