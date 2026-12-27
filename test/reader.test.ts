import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { agentOf, mayBeAutomatic, PROVIDERS } from '../src/core/providers.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

const ODD = 'hmm that whirly bit up there, honestly, what is its whole deal in this contraption of ours'; let server: Server | null = null; afterEach(() => { server?.closeAllConnections(); server?.close(); server = null; });
async function lab(names = ['small:1', 'other:2']) {
  const asked: string[] = []; server = createServer((q, r) => { let b = ''; q.on('data', (x) => (b += x)); q.on('end', () => { r.setHeader('content-type', 'application/json'); if (q.url === '/api/chat') asked.push((JSON.parse(b) as { model: string }).model); r.end(JSON.stringify(q.url === '/api/tags' ? { models: names.map((name) => ({ name, size: 1 })) } : q.url === '/api/show' ? { capabilities: ['completion'] } : { message: { content: 'no form' } })); }); }); await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok));
  const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const m = new Minds(e, new Ollama((server.address() as AddressInfo).port)); const k = new Talk(e, m, new Orchestrator(e, labRegistry(m)), new Desk(e, dir)); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const id = k.create(p.id).id; const say = async (text: string, pressed = false) => { const n = k.threads.messages(id).length; k.send(id, text, null, pressed); await k.rest(); return k.threads.messages(id).slice(n + 1).flatMap((x) => x.blocks); }; return { e, m, k, p, id, asked, say };
}
describe('who reads a message', () => {
  it('is never a program from outside by itself', () => { expect(PROVIDERS.filter(mayBeAutomatic).map((p) => p.id)).toEqual(['rules', 'ollama']); expect(agentOf('auto')).toBeNull(); expect(agentOf('agent:ollama')).toBeNull(); expect(agentOf('agent:codex')!.name).toBe('Codex'); });
  it('is chosen for one conversation or for all, and a choice that means nothing is refused', async () => {
    const l = await lab(); expect((await l.k.choose(l.id, 'other:2', false)).reader).toEqual({ choice: 'other:2', general: 'auto' }); await l.say(ODD); expect(l.asked.length).toBeGreaterThan(0); expect(new Set(l.asked)).toEqual(new Set(['other:2'])); expect((await l.k.choose(l.id, 'off', true)).reader).toEqual({ choice: 'off', general: 'off' }); const n = l.asked.length; await l.say(ODD); expect(l.asked.length).toBe(n);
    for (const x of ['agent:bash', 'agent:ollama', 'nothing:9', '']) await expect(l.k.choose(l.id, x, true)).rejects.toThrow(); expect(l.m.choice).toBe('off');
  });
  it('sends nothing to a chosen program, and offers to hand the message over', async () => {
    const l = await lab(); await l.k.choose(l.id, 'agent:codex', false); const b = await l.say('Swap the fan for a quieter one'); expect(b[0]).toEqual({ t: 'handoff', client: 'codex', words: 'Swap the fan for a quieter one' }); expect(l.asked).toEqual([]); expect(l.e.sessions.list(null)).toEqual([]); expect(l.e.store.proposals(l.p.id)).toEqual([]);
    // The other button answers here, with rules and the model of this computer.
    const here = await l.say('How much power does it draw?', true); expect(here.some((x) => x.t === 'handoff')).toBe(false); expect(here.length).toBeGreaterThan(0);
  });
  it('reads here when there is no project that could be handed over', async () => { const l = await lab(); await l.k.choose(l.id, 'agent:codex', true); const t = l.k.create(null).id; l.k.send(t, 'I want a small lamp with an ESP32', null); await l.k.rest(); expect(l.k.threads.messages(t).flatMap((x) => x.blocks).some((x) => x.t === 'handoff')).toBe(false); });
  it('says when the chosen model is gone, and does not take another one', async () => { const l = await lab(['small:1']); l.k.threads.setMind(l.id, 'gone:7'); const b = await l.say(ODD); expect(JSON.stringify(b)).toContain('gone:7 is not there right now. Fixed rules read your message instead.'); expect(l.asked).toEqual([]); });
  it('shows a task where it came from', async () => { const l = await lab(); l.k.handed(l.id, 'se_1'); expect(l.k.threads.messages(l.id).at(-1)!.blocks).toEqual([{ t: 'task', id: 'se_1' }]); });
});
