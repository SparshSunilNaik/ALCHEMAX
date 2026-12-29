// The state of every provider, put together from what is written in the registry and what really happened on this computer.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CLAIMS, CONTEXT_SAYS, PROOFS, ladder, stateOf, type Stand, type Claim, type Cap, type Proof, type State } from '../core/capabilities.ts';
import { LOCAL_ID, PROVIDERS, RULES_ID, type ProviderSpec } from '../core/providers.ts';
import { CLIENTS, clientOf, Clients, isClient, type ClientId } from './clients.ts';
import { checkedBy } from './providercheck.ts';
import { opened } from './sound.ts';
import { ROOT, VERSION, type Engine } from './engine.ts';
import { linkView, START, startIn, type LinkView } from './links.ts';
import { MCP_TOOLS } from '../mcp/tools.ts';
import type { Minds, Tested } from './minds.ts';
import type { LocalModel, Trouble } from './ollama.ts';

export interface ProviderView extends ProviderSpec { state: State; /** One sentence about where it stands right now. */ says: string; version: string | null; claims: Record<Cap, Claim>; context: string; proofs: Proof[]; /** Six separate facts, for programs that connect from outside. */ ladder: Stand[]; models: (LocalModel & { tested: Tested | null })[]; trouble: { kind: Trouble; says: string; at: string } | null; file: string | null; site: string | null; /** Its connection to this copy, as the server noted it. */ link: LinkView | null; /** What to paste into a terminal, so that it finds this copy. */ start: string | null }
export interface Providers { /** This copy: its version, the folder it lies in, its data and its tools. */ here: { version: string; folder: string; data: string; tools: number }; choice: string; using: string | null; running: boolean; providers: ProviderView[] }
interface Call { at: string; ok: boolean; client: string; tool: string }

const day = (iso: string) => iso.slice(0, 10);
/** What clients did with the tools here. The name is what the client says about itself. */
const calls = (e: Engine): Call[] => e.store.db.all<{ payload: string; at: string }>("SELECT payload, at FROM events WHERE type='mcp.call' ORDER BY seq DESC LIMIT 2000").map((r) => ({ at: r.at, ...(opened(r.payload) as Omit<Call, 'at'> & { provider?: string }) })).filter((x) => x.provider !== LOCAL_ID); /* The local model is no client, whatever its name looks like. */

export async function providerViews(e: Engine, minds: Minds, clients: Clients, /** Clients that have finished a task here, with the day. */ finished: (id: ClientId) => string | null = () => null): Promise<Providers> {
  const m = await minds.gateway.ollama.models(); const using = await minds.model(); const seen = calls(e); const tests = minds.tests();
  const providers = await Promise.all(PROVIDERS.map(async (p): Promise<ProviderView> => {
    const base = { ...p, claims: CLAIMS[p.id]!, context: CONTEXT_SAYS[p.id] ?? '', proofs: PROOFS[p.id] ?? [], ladder: [], models: [], trouble: minds.gateway.trouble(p.id), version: null, file: null, site: null, link: null, start: null };
    if (p.id === RULES_ID) return { ...base, state: 'ready', says: 'It works without internet and without any model.' };
    if (p.id === LOCAL_ID) {
      const models = m.models.map((x) => ({ ...x, tested: tests[x.name] ?? null })); const chat = models.filter((x) => x.chat); const now = chat.find((x) => x.name === using) ?? null; const t = now?.tested ?? null; const far = models.filter((x) => x.remote);
      const state = stateOf(p, { installed: chat.length > 0, prepared: true, usedTool: false, finished: false, tested: t ? t.right * 2 > t.of : chat.length && !using && minds.choice !== 'off' && chat.every((x) => x.tested) ? false : null, off: minds.choice === 'off' });
      return { ...base, models, state, says: !m.running ? 'Ollama is not running.' : !chat.length ? 'Ollama runs, but it has no model on this computer that answers in text.' : minds.choice === 'off' ? 'You switched it off.' : now ? `${now.name} is used${t ? `. It sorted ${t.right} of ${t.of} test sentences correctly` : ', and has not been tested here'}.` : 'No model is used, because the test went badly. You can still choose one.', ...(far.length ? { trouble: base.trouble ?? { kind: 'refused' as const, says: `${far.map((x) => x.name).join(', ')} would run on a computer of Ollama, so ${far.length === 1 ? 'it is' : 'they are'} not used.`, at: new Date().toISOString() } } : {}) };
    }
    if (!isClient(p.id)) return { ...base, state: 'absent', says: 'Nothing on this computer can be used for it.' };
    const c = CLIENTS[p.id]; const f = await clients.find(p.id); const mine = seen.filter((x) => clientOf(x.client) === p.id); const ok = mine.find((x) => x.ok); const done = finished(p.id); const set = existsSync(join(ROOT, c.file));
    const here: Proof[] = [...(ok ? [{ step: 'tool' as const, ok: true, by: 'here' as const, version: f?.version ?? '', on: day(ok.at), says: `It used the tool ${ok.tool}.` }] : []), ...(done ? [{ step: 'task' as const, ok: true, by: 'here' as const, version: f?.version ?? '', on: done, says: 'It finished a task that you gave it.' }] : [])];
    const state = stateOf(p, { installed: !!f, prepared: set, usedTool: !!ok, finished: !!done, tested: null, off: false });
    const met = e.store.setting(`seen.${p.id}`, ''); const c2 = checkedBy(e.dataDir, p.id); const steps = ladder({ file: set ? c.file : null, version: f?.version ?? null, found: !!f, connected: met ? day(met) : mine[0] ? day(mine[0].at) : null, tool: ok ? { on: day(ok.at), name: ok.tool } : null, checked: c2 ? { ...c2, on: day(c2.on) } : null, finished: done });
    return { ...base, ladder: steps, version: f?.version ?? null, file: c.file, site: c.site, link: linkView(e.store, p.id, VERSION), start: startIn(ROOT, START[p.id]), proofs: [...here, ...base.proofs], state, says: !f ? 'It was not found on this computer.' : done ? `It finished a task here on ${done}.` : ok ? `It used a tool here on ${day(ok.at)}.` : 'It is installed. It has not used ALCHEMAX here yet.' };
  }));
  return { here: { version: VERSION, folder: ROOT, data: resolve(e.dataDir), tools: MCP_TOOLS.length }, choice: minds.choice, using, running: m.running, providers };
}
