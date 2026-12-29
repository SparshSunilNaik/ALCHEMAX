// What each provider can do, and how that is known. Nothing here is concluded from the name of a model.
// "code" is true because ALCHEMAX itself makes it so, "docs" is what the maker writes, "run" was really tried. Only "run" counts as tested.
import { COST, DATA, providerOf, WAYS, type ProviderSpec, type Way } from './providers.ts';

export const CAPS = {
  language: ['Plain language', 'Understands sentences that no rule was written for'], turns: ['Conversation', 'Keeps the thread over several messages'], form: ['Fixed form', 'Answers in a form that can be checked'],
  tools: ['Tools', 'Chooses engineering tools and calls them'], stream: ['Live progress', 'Can be watched while it works'], resume: ['Continuing', 'Picks up an earlier session'], cancel: ['Stopping', 'Can be stopped from ALCHEMAX'],
  research: ['Web search', 'Looks things up on the internet by itself'], files: ['Files', 'Can read files on this computer'], offline: ['Offline', 'Works without internet'], usage: ['Usage', 'Says how much a request took'], permissions: ['Limits', 'Its rights can be limited'],
} as const;
export type Cap = keyof typeof CAPS;
export type Has = 'yes' | 'part' | 'no' | 'unknown'; export type How = 'code' | 'docs' | 'run';
export const HOWS: Record<How, string> = { code: 'Built that way', docs: 'Its maker says so, not tried', run: 'Tried' };
export interface Claim { has: Has; how: How; says: string; source?: string }
const code = (has: Has, says: string): Claim => ({ has, how: 'code', says }); const run = (has: Has, says: string): Claim => ({ has, how: 'run', says }); const docs = (has: Has, says: string, source: string): Claim => ({ has, how: 'docs', says, source });
const CC = 'https://code.claude.com/docs/en/'; const CX = 'https://developers.openai.com/codex/'; const OC = 'https://opencode.ai/docs/';
const YOURS = code('no', 'You start it and you stop it. ALCHEMAX can only close the task, and then its tools refuse');

export const CLAIMS: Record<string, Record<Cap, Claim>> = {
  rules: { language: run('part', 'Common wishes and questions in English. Long messages and unusual words often go wrong'), turns: run('part', '"It", "the second one" and short corrections'), form: code('yes', 'Its result is a form'), tools: code('yes', 'Plans from a fixed list of tools'), stream: code('yes', 'Every step is shown when it happens'), resume: code('yes', 'The conversation is kept'), cancel: code('yes', 'At any step'), research: code('part', 'Product lists of makers and pages of parts, no search of the whole web'), files: code('no', 'Only the records of the project'), offline: code('yes', 'Except for looking up parts'), usage: code('yes', 'It costs nothing'), permissions: code('yes', 'It can prepare changes and never decide') },
  ollama: { language: run('part', 'Better than rules with unusual words, and still often wrong with a small model'), turns: run('part', 'It is told what was said before, in a few words'), form: run('yes', 'Checked after every answer. An answer beside the form is thrown away'), tools: run('part', 'One step at a time from a short list. See the results for each model'), stream: code('no', 'ALCHEMAX waits for the whole form, because half a form cannot be checked'), resume: code('no', 'Every request stands alone. ALCHEMAX keeps the thread'), cancel: run('yes', 'It stops at once'), research: code('no', 'It has no access to the web'), files: code('no', 'It sees only what a request contains'), offline: run('yes', 'It runs on this computer'), usage: run('yes', 'Tokens and time are counted'), permissions: code('yes', 'It returns a form and can start nothing') },
  'claude-code': { language: docs('yes', 'Built around a large language model', `${CC}overview`), turns: docs('yes', 'Sessions with many turns', `${CC}overview`), form: docs('yes', 'With a schema, in its mode for scripts', `${CC}headless`), tools: docs('yes', 'Through MCP', `${CC}mcp`), stream: code('part', 'You see each ALCHEMAX tool it calls, and nothing else of its work'), resume: docs('yes', 'In your terminal', `${CC}cli-reference`), cancel: YOURS, research: docs('yes', 'Search and fetch are built in. The prepared task switches them on only if you allow it', `${CC}tools-reference`), files: docs('yes', 'The prepared task switches this off', `${CC}tools-reference`), offline: docs('no', 'It needs the service of Anthropic', `${CC}overview`), usage: docs('part', 'In your terminal. ALCHEMAX counts only the tool calls', `${CC}costs`), permissions: docs('yes', 'Allowed tools and one single server', `${CC}cli-reference`) },
  codex: { language: docs('yes', 'Built around a large language model', CX), turns: docs('yes', 'Sessions with many turns', CX), form: docs('yes', 'With a schema, in its mode for scripts', `${CX}noninteractive`), tools: run('yes', 'It finds and calls the tools. With a small local model it solved two small tasks'), stream: code('part', 'You see each ALCHEMAX tool it calls, and nothing else of its work'), resume: docs('yes', 'In your terminal', `${CX}noninteractive`), cancel: YOURS, research: docs('yes', 'A service of OpenAI. The prepared task switches it on only if you allow it', `${CX}web-search`), files: docs('yes', 'The prepared task keeps it to reading', CX), offline: run('part', 'Only with a local model'), usage: docs('part', 'In your terminal. ALCHEMAX counts only the tool calls', `${CX}noninteractive`), permissions: docs('yes', 'Allowed tools and a sandbox', `${CX}mcp`) },
  opencode: { language: run('part', 'As good as the model you give it'), turns: docs('yes', 'Sessions with many turns', `${OC}cli/`), form: code('no', 'ALCHEMAX gets text and the tool calls'), tools: run('part', 'With a small local model it solves small tasks when it gets few tools'), stream: run('yes', 'Steps and tool calls while it works'), resume: docs('yes', 'In your terminal. ALCHEMAX does not use it', `${OC}cli/`), cancel: code('yes', 'ALCHEMAX ends what it has started itself'), research: docs('part', 'With permission. The prepared task switches it off', `${OC}permissions/`), files: docs('yes', 'The prepared task switches this off', `${OC}permissions/`), offline: run('yes', 'With a local model'), usage: run('part', 'Tokens are reported at the end'), permissions: run('yes', 'Everything is refused except the tools that are named') },
};
export const CONTEXT_SAYS: Record<string, string> = { rules: 'No limit that matters', ollama: 'ALCHEMAX asks for 8,192 tokens and sends less', 'claude-code': 'Large. ALCHEMAX still sends only what a task needs', codex: 'Large with a model of OpenAI, 4,096 tokens with the usual settings of Ollama', opencode: 'With the usual settings of Ollama 4,096 tokens, which the descriptions of all tools do not fit' };

/** The steps of a real test, from "it is there" to "it finished a piece of work". */
export const STEPS = { connect: 'It connects', tool: 'It runs a tool', model: 'Its model chooses a tool', task: 'It finished a task' } as const;
export type Step = keyof typeof STEPS;
export interface Proof { step: Step; ok: boolean; /** Tried before the release, or on this computer. */ by: 'release' | 'here'; version: string; on: string; says: string }
/** What was tried for this version, with failures. What happens on this computer is added at runtime. */
export const PROOFS: Record<string, Proof[]> = {
  'claude-code': [{ step: 'connect', ok: false, by: 'release', version: '2.1.358', on: '2026-12-27', says: 'Not tried. The configuration was accepted, and the connection needs a session of yours.' }],
  codex: [{ step: 'tool', ok: true, by: 'release', version: '0.180.0', on: '2026-12-29', says: 'It found all 90 tools and ran six of them, without a model.' }, { step: 'model', ok: true, by: 'release', version: '0.167.1', on: '2026-12-27', says: 'With qwen3:4b on this kind of computer it solved 2 of 2 small tasks, in 100 and 43 seconds. As a task from ALCHEMAX the same small model read it and gave no result, twice. No model of OpenAI was asked.' }],
  opencode: [{ step: 'model', ok: true, by: 'release', version: '2.5.1', on: '2026-12-27', says: 'With qwen3:4b it solved 2 of 3 small tasks. As a task from ALCHEMAX it finished 2 of 3, in two and a half to three and a half minutes, and the other one ran out of time.' }],
};

/** One word for where a provider stands. "Prepared" and "tested" are never the same. */
export const STATES = {
  ready: ['pass', 'Always there'], tested: ['pass', 'Tested here'], untested: ['pending', 'There, not tested here'], failed: ['fail', 'Tested, not reliable'],
  worked: ['pass', 'Finished a task here'], used: ['pass', 'Has used a tool here'], prepared: ['pending', 'Prepared, not used here yet'], absent: ['skipped', 'Not on this computer'], off: ['skipped', 'Switched off'],
} as const satisfies Record<string, readonly [string, string]>;
export type State = keyof typeof STATES;
export interface Facts { installed: boolean; prepared: boolean; usedTool: boolean; finished: boolean; tested: boolean | null; off: boolean }
export function stateOf(p: ProviderSpec, f: Facts): State {
  if (p.ways.includes('built-in')) return 'ready'; if (!f.installed) return 'absent'; if (f.off) return 'off';
  if (p.ways.includes('direct')) return f.tested === null ? 'untested' : f.tested ? 'tested' : 'failed';
  return f.finished ? 'worked' : f.usedTool ? 'used' : f.prepared ? 'prepared' : 'absent';
}
/** Six different things that people call "connected". None of them follows from the one before it, and each has a proof of its own. */
export const LADDER = {
  configured: ['Set up', 'A settings file for it is in the ALCHEMAX folder. That says nothing about the program.'],
  discovered: ['Found', 'The program is on this computer and told its version. It was not started for that.'],
  connected: ['Connection', 'It has opened a connection to ALCHEMAX on this computer.'],
  tool: ['Tool', 'It has used a tool of ALCHEMAX here, and the tool worked. A person can cause that as well as a model.'],
  reasoning: ['Understanding', 'You ran the 24 fixed questions with it, and it reached the mark.'],
  workflow: ['Whole task', 'It has finished a task that you gave it here.'],
} as const satisfies Record<string, readonly [string, string]>;
export type Rung = keyof typeof LADDER; export interface Stand { rung: Rung; is: 'shown' | 'not shown' | 'failed'; says: string }
export interface Seen { file: string | null; version: string | null; found: boolean; connected: string | null; tool: { on: string; name: string } | null; checked: { on: string; right: number; of: number; passed: boolean; model: string | null } | null; finished: string | null }
export function ladder(s: Seen): Stand[] {
  const at = (rung: Rung, is: Stand['is'], says: string): Stand => ({ rung, is, says }); const no = 'not shown' as const;
  return [
    s.file ? at('configured', 'shown', `By ${s.file}.`) : at('configured', no, 'No settings file for it is there.'), s.found ? at('discovered', 'shown', `Version ${s.version ?? 'unknown'}.`) : at('discovered', no, 'It was not found on this computer.'),
    s.connected ? at('connected', 'shown', `Last on ${s.connected}.`) : at('connected', no, 'No connection is on record.'), s.tool ? at('tool', 'shown', `${s.tool.name}, on ${s.tool.on}.`) : at('tool', no, 'It has not used a tool here.'),
    !s.checked ? at('reasoning', no, 'Nobody has run the questions with it here.') : at('reasoning', s.checked.passed ? 'shown' : 'failed', `${s.checked.right} of ${s.checked.of} right${s.checked.model ? ` with ${s.checked.model}` : ''}, on ${s.checked.on}. Written down by you.`), s.finished ? at('workflow', 'shown', `On ${s.finished}.`) : at('workflow', no, 'It has not finished a task here.'),
  ];
}
/** Can this provider be used in this way at all? Asked before anything is offered. */
export const can = (id: string, cap: Cap): Has => CLAIMS[id]?.[cap].has ?? 'unknown'; export const goes = (id: string, way: Way): boolean => providerOf(id)?.ways.includes(way) ?? false;

const WORD: Record<Has, string> = { yes: 'yes', part: 'partly', no: 'no', unknown: 'not known' };
/** The registry as a page of the documentation. A test keeps the page and this file the same. */
export function matrix(list: ProviderSpec[]): string {
  const caps = Object.keys(CAPS) as Cap[]; const cell = (c: Claim) => `${WORD[c.has]}${c.how === 'run' ? ', tried' : c.how === 'docs' ? ', read' : ''}`; const row = (x: string[]) => `| ${x.join(' | ')} |`;
  return ['# What each provider can do', '', 'Made from `src/core/capabilities.ts` with `npm run matrix`. Please change that file and not this page.', '',
    '"tried" was really run. "read" is what the maker writes, and nobody tried it for this version. Without a word it is so because ALCHEMAX is built that way. Nothing is concluded from the name of a model.', '',
    row(['Ability', ...list.map((p) => p.name)]), row(['---', ...list.map(() => '---')]), ...caps.map((k) => row([CAPS[k][0], ...list.map((p) => cell(CLAIMS[p.id]![k]))])), '',
    ...list.flatMap((p) => [`## ${p.name}`, '', p.about, '', `${p.ways.map((w) => WAYS[w]).join('. ')}. ${DATA[p.data]}. ${COST[p.cost]}. Room for text: ${CONTEXT_SAYS[p.id]}.`, '', row(['Ability', 'What that means', 'Known from']), row(['---', '---', '---']), ...caps.map((k) => { const c = CLAIMS[p.id]![k]; return row([CAPS[k][0], `${WORD[c.has]}. ${c.says}`, c.source ? `[${HOWS[c.how]}](${c.source})` : HOWS[c.how]]); }), '', ...(PROOFS[p.id] ?? []).map((x) => `- **${STEPS[x.step]}: ${x.ok ? 'worked' : 'not shown'}** (version ${x.version}, ${x.on}). ${x.says}`), ...(PROOFS[p.id] ? [''] : [])])].join('\n');
}
