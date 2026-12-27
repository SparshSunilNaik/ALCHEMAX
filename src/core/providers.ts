// Who can think along, and in which way ALCHEMAX may use them. The engineering rules never depend on who that is.

/** How a provider is reached. These are different things, and the interface must not mix them up. */
export const WAYS = {
  'built-in': 'Part of ALCHEMAX', direct: 'ALCHEMAX asks it directly', mediated: 'ALCHEMAX starts it for one task', external: 'You start it, and it connects to ALCHEMAX',
} as const;
export type Way = keyof typeof WAYS;
/** Where the words go. "leaves" means a company outside this computer receives them. */
export const DATA = { stays: 'Everything stays on this computer', leaves: 'What it reads goes to its maker', depends: 'Where the words go depends on the model you gave it' } as const;
export const COST = { free: 'Costs nothing', plan: 'Uses the allowance of your plan', depends: 'So does the cost' } as const;
export interface ProviderSpec { id: string; name: string; about: string; ways: Way[]; data: keyof typeof DATA; cost: keyof typeof COST }

export const RULES_ID = 'rules'; export const LOCAL_ID = 'ollama';
export const PROVIDERS: ProviderSpec[] = [
  { id: RULES_ID, name: 'Fixed rules', about: 'Reads sentences with rules and works everything out from your records. The same words and the same project give the same answer.', ways: ['built-in'], data: 'stays', cost: 'free' },
  { id: LOCAL_ID, name: 'Local model', about: 'A language model that Ollama runs on this computer. It helps when the rules are not sure.', ways: ['direct'], data: 'stays', cost: 'free' },
  { id: 'claude-code', name: 'Claude Code', about: 'The program of Anthropic. You start it with a task that ALCHEMAX has prepared.', ways: ['external'], data: 'leaves', cost: 'plan' },
  { id: 'codex', name: 'Codex', about: 'The program of OpenAI. You start it with a task that ALCHEMAX has prepared.', ways: ['external'], data: 'leaves', cost: 'plan' },
  { id: 'opencode', name: 'OpenCode', about: 'An open program that works with many models. ALCHEMAX prepares it for your local model.', ways: ['external', 'mediated'], data: 'depends', cost: 'depends' },
];
export const providerOf = (id: string): ProviderSpec | undefined => PROVIDERS.find((p) => p.id === id);
/** What the owner can choose for a conversation: "auto", "off" for rules only, the name of a local model, or "agent:" with a program that takes over whole tasks. */
export const AGENT = 'agent:'; export const agentOf = (choice: string): ProviderSpec | null => { const p = choice.startsWith(AGENT) ? providerOf(choice.slice(AGENT.length)) : undefined; return p?.ways.includes('external') ? p : null; };
/** Only these may ever be used without the owner choosing them for a request. */
export const mayBeAutomatic = (p: ProviderSpec) => p.data === 'stays' && p.cost === 'free' && p.ways.some((w) => w === 'built-in' || w === 'direct');
