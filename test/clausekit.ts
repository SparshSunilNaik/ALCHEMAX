// Whole conversations about the examples, for the tests of the reader that takes a message as a whole.
import { example } from '../starters/examples.ts';
import { portableDeck, sensorBox } from '../src/core/mechexamples.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { worldOf } from '../src/server/world.ts';
import { engine, tmp } from './kit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Kind = 'temperature' | 'led' | 'display' | 'sensorBox' | 'portableDeck';
export function open(kind: Kind) {
  const e = engine(); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const p = e.store.createProject(kind === 'sensorBox' ? sensorBox() : kind === 'portableDeck' ? portableDeck() : example(kind, e.store.parts()), { origin: 'test' }); const t = talk.create(p.id); const before = JSON.stringify(e.store.project(p.id).doc);
  const say = async (...l: string[]) => {
    let blocks: Any[] = []; for (const s of l) { const n = talk.threads.messages(t.id).length; talk.send(t.id, s, null); await talk.rest(); blocks = talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks); }
    const cards = blocks.filter((x) => x.t === 'proposal'); const pr = cards.length ? e.store.proposals(p.id).find((x) => x.id === cards[0].id)! : null; const items = (pr?.items ?? []) as Any[]; const doc = e.store.project(p.id).doc; const pair = (a: Any, b: Any) => [`${a.ref}.${a.pin}`, `${b.ref}.${b.pin}`].sort().join('-');
    return { cards: cards.length, pr, items, ops: [...new Set(items.map((i) => (i.op.do ? `${i.op.op}:${i.op.do.do}` : i.op.op)))].sort(), adds: items.flatMap((i) => (i.op.op === 'connection.add' ? [pair(i.op.from, i.op.to)] : [])).sort(), drops: items.flatMap((i) => { const c = i.op.op === 'connection.remove' ? doc.connections.find((x) => x.id === i.op.id) : null; return c ? [pair(c.from, c.to)] : []; }).sort(), gone: items.flatMap((i) => (i.op.op === 'part.reject' ? [i.op.ref] : [])).sort(), all: JSON.stringify(blocks), same: JSON.stringify(doc) === before };
  };
  const accept = (id: string) => { const pr = e.store.proposal(p.id, id); e.decide(p.id, id, e.store.project(p.id).version, pr.items.map((i) => i.id), []); };
  return { e, p, talk, t, say, accept };
}
export const chat = (kind: Kind, ...l: string[]) => open(kind).say(...l);
