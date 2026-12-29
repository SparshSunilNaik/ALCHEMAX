// The ten sentences that the owner tries first, word for word, in one conversation that starts without a project and with no language model. Each has to end in the right thing by the fixed readers alone, and none may change the design.
import { beforeAll, describe, expect, it } from 'vitest';
import { example } from '../starters/examples.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { engine, tmp } from './kit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEN = ['I have an ESP32, an OLED display and two buttons. What can I build?', 'Design a small desk gadget using those components.', 'Show me the wiring.', 'Make an enclosure with a removable lid.', 'Generate firmware for it.', 'Make the enclosure smaller without changing the display.', 'What changes if I use another display?', 'Prepare the bill of materials and assembly guide.', 'Tell me which engineering assumptions remain unverified.', 'Export the complete invention.'];
interface Turn { text: string; kinds: string[]; ops: string[]; titles: string[]; buttons: string[] }
const opsOf = (l: Any[]) => l.map((i) => (i.op.op === 'mech.do' || i.op.op === 'lab.do' || i.op.op === 'fab.do' ? `${i.op.op}:${i.op.do.do}` : i.op.op));
function open() { const e = engine(); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); return { e, talk }; }
async function turn(l: ReturnType<typeof open>, t: string, s: string, project: string | null, press?: string): Promise<{ turn: Turn; blocks: Any[] }> {
  const from = l.talk.threads.messages(t).length; if (press) { const m = l.talk.threads.messages(t).at(-1)!; const b = (m.blocks as Any[]).flatMap((x) => (x.t === 'do' ? x.buttons : [])).find((x: Any) => x.label.startsWith(press)); /* A button that says something is sent by the window as its words, marked as pressed. */ l.talk.send(t, b.do.text, null, true); } else l.talk.send(t, s, null); await l.talk.rest();
  const b = l.talk.threads.messages(t).slice(from + 1).flatMap((m) => m.blocks) as Any[]; const items = b.filter((x) => x.t === 'proposal').flatMap((x) => (project ? l.e.store.proposals(project).find((q) => q.id === x.id)?.items ?? [] : []));
  return { blocks: b, turn: { text: b.map((x) => x.text ?? '').join(' '), kinds: b.map((x) => x.t), ops: opsOf(items), titles: b.map((x) => x.title ?? '').filter(Boolean), buttons: b.flatMap((x) => (x.t === 'do' ? x.buttons.map((k: Any) => k.label) : [])) } };
}

describe('the ten sentences of the owner, word for word, without a model', () => {
  let out: Turn[] = []; let before = ''; let after = ''; let plan: string[] = [];
  beforeAll(async () => {
    const l = open(); let t = l.talk.create(null).id; let project: string | null = null;
    for (const [n, s] of TEN.entries()) { const r = await turn(l, t, s, project); out.push(r.turn); if (n === 1) { const d = r.blocks.find((x) => x.t === 'draft'); const made = l.talk.build(d.id, 'Desk gadget'); project = made.id; t = made.thread; plan = l.e.store.proposals(project).map((p) => p.title); before = JSON.stringify(l.e.store.project(project).doc); } }
    after = JSON.stringify(l.e.store.project(project!).doc);
  }, 120_000);
  it('1. what can I build: ideas, and nothing is created', () => { expect(out[0]!.kinds).toContain('ideas'); expect(out[0]!.text).toMatch(/nothing is created until you choose/); });
  it('2. "those components" are the parts of the message before, and a draft comes of it', () => { expect(out[1]!.kinds).toContain('draft'); expect(out[1]!.text).toMatch(/With what you said before, I read this as: "I have an ESP32, an OLED display and two buttons\. Design a small desk gadget/); expect(plan).toEqual(['Complete plan for Desk gadget']); });
  it('3. the wiring is shown as a table', () => { expect(out[2]!.kinds).toContain('table'); expect(out[2]!.text).toMatch(/\d+ connections on \d+ nets\. All of them are provisional/); });
  it('4. an enclosure with a removable lid is a mechanical proposal', () => { expect(out[3]!.ops).toContain('mech.do:lid.set'); expect(out[3]!.text).toMatch(/Nothing has been changed/); });
  it('5. "for it": a program from the wiring, as files to review', () => { expect([...new Set(out[4]!.ops)]).toEqual(['firmware.file']); expect(out[4]!.text).toMatch(/nothing has run on a board/); });
  it('6. smaller, with the condition answered', () => { expect(out[5]!.ops).toContain('enclosure.set'); expect(out[5]!.text).toMatch(/"without changing the display" \(kept\)/); });
  it('7. another display: what rests on the present one in every workbench, then what could take its place', () => { expect(out[6]!.text).toMatch(/Another display in place of DS1/); expect(out[6]!.text).toMatch(/Nothing was changed and nothing was prepared/); expect(out[6]!.titles).toEqual(expect.arrayContaining(['Connections', 'Pin mapping', 'Firmware', 'Bill of materials'])); expect(out[6]!.buttons.some((b) => b.startsWith('Use '))).toBe(true); expect(out[6]!.ops).toEqual([]); });
  it('8. the bill of materials with unknown prices as unknown, and the assembly as a proposal', () => { expect(out[7]!.text).toMatch(/with \d+ prices unknown/); expect([...new Set(out[7]!.ops)]).toEqual(['step.add']); });
  it('9. "engineering assumptions remain unverified" is answered from all workbenches', () => { expect(out[8]!.text).toMatch(/\d+ points in \d+ areas are not verified/); expect(out[8]!.titles).toEqual(expect.arrayContaining(['Electronics', 'Mechanics', 'Firmware'])); });
  it('10. the export is one file, and nothing is sent anywhere', () => { expect(out[9]!.text).toMatch(/one file/); expect(out[9]!.text).toMatch(/Nothing is sent anywhere/); });
  it('none of the ten changed the design', () => { expect(after).toBe(before); });
});

describe('firmware that is not set up yet', () => {
  it('a sentence offers one press, the press sets it up and brings the program as a proposal, and says whether a compiler is there', async () => {
    const l = open(); const p = l.e.store.createProject(example('temperature', l.e.store.parts()), { origin: 'test' }); const t = l.talk.create(p.id).id;
    const a = await turn(l, t, 'Generate firmware for it.', p.id); expect(a.turn.ops).toEqual([]); expect(a.turn.text).toMatch(/not set up yet\. For Espressif ESP32-DevKitC V4 it would be written with/); expect(a.turn.buttons[0]).toMatch(/^Set it up with .+ and write the program$/); expect(l.e.store.project(p.id).doc.firmware).toBeNull();
    const typed = await turn(l, t, 'Set up the firmware with pio-arduino and write the program', p.id); expect(typed.turn.text).toMatch(/needs a press and not a sentence/); expect(l.e.store.project(p.id).doc.firmware).toBeNull();
    const b = await turn(l, t, '', p.id, 'Set it up with'); expect(l.e.store.project(p.id).doc.firmware).not.toBeNull(); expect([...new Set(b.turn.ops)]).toEqual(['firmware.file']); expect(b.turn.text).toMatch(/It will not be compiled here|A compiler for this board is on this computer/); expect(b.turn.text).toMatch(/Nothing was put on a board/);
  }, 60_000);
});
