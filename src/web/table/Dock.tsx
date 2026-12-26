import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { LabEvent } from '../../core/events.ts';
import type { Scene } from '../../core/scene.ts';
import { api, appState, events, fail, job, useBox } from '../api.ts';
import { describe } from '../ui/describe.ts';
import { clock, Empty } from '../ui/kit.tsx';
import { AskBar, AskPanel, context, useAsk } from './Ask.tsx';
import type { Pick, Seen } from './Inspector.tsx';
import { Catalogue, Compiler, Datasheet, Notes, Pinout, Power, Rules, Scope, Serial, Size, Volts, Waves } from './Instruments.tsx';
import type { ToolId } from './layout.ts';

export interface ToolProps { s: Seen; scene: Scene; part: string | null; onEvidence: (id: string) => void; onReplay: (e: LabEvent[]) => void; replaying: boolean; pick: (p: Pick | null) => void }
const TOOLS: [Exclude<ToolId, 'ask'>, string, (p: ToolProps) => ReactNode][] = [
  ['power', 'Power', (p) => <Power {...p} />], ['volts', 'Voltages', (p) => <Volts {...p} />], ['rules', 'Rules', (p) => <Rules {...p} />], ['pins', 'Pinout', (p) => <Pinout {...p} />], ['datasheet', 'Datasheet', (p) => <Datasheet {...p} />], ['parts', 'Catalogue', (p) => <Catalogue {...p} />], ['size', 'Dimensions', (p) => <Size {...p} />],
  ['scope', 'Scope', (p) => <Scope {...p} />], ['waves', 'Simulations', (p) => <Waves {...p} />], ['compiler', 'Compiler', (p) => <Compiler {...p} />], ['serial', 'Serial', (p) => <Serial {...p} />], ['notes', 'Notebook', (p) => <Notes {...p} />], ['activity', 'Activity', (p) => <Activity {...p} />],
];

/** The instruments under the table. Closed, only their names and the question line show. */
export function Dock({ tool, height, onTool, ...p }: ToolProps & { tool: ToolId | null; height: number; onTool: (t: ToolId | null) => void }) {
  const open = TOOLS.find(([k]) => k === tool); const ask = useAsk(p); const name = tool === 'ask' ? 'Answers' : open?.[1];
  return <section className="dock" aria-label="Instruments"><div className="dockbar"><div className="shelf" role="group" aria-label="Choose an instrument">{TOOLS.map(([k, n]) => <button key={k} data-tool={k} aria-pressed={tool === k} onClick={() => onTool(tool === k ? null : k)}>{n}</button>)}</div>
    <AskBar state={ask} about={context(p)} project="this project" onSent={() => onTool('ask')} /><button className="btn sm answers" data-tool="ask" aria-pressed={tool === 'ask'} onClick={() => onTool(tool === 'ask' ? null : 'ask')}>Answers</button></div>
    {name && <div className="gear" style={{ height, '--gear': `${height}px` } as CSSProperties} role="region" aria-label={name} tabIndex={0}>{tool === 'ask' ? <AskPanel {...p} state={ask} /> : open![2](p)}</div>}</section>;
}
function Activity({ onReplay, replaying }: ToolProps) {
  const s = useBox(appState)!; const feed = useBox(events); const [old, setOld] = useState<LabEvent[]>([]); useEffect(() => { api<{ events: LabEvent[] }>('/events').then((r) => setOld(r.events)).catch(fail); }, []);
  const all = [...feed, ...old.filter((o) => !feed.some((f) => f.seq === o.seq))].filter((e) => e.type !== 'task.queued' && e.type !== 'project.updated').slice(0, 40); const jobs = all.some((e) => e.type.startsWith('task.'));
  const replay = async () => { try { const r = await api<{ events: LabEvent[] }>('/events'); const t = r.events.filter((e) => e.type.startsWith('task.')).slice(0, 18).reverse(); if (t.length) onReplay(t); } catch (e) { fail(e); } };
  return <div className="cols gearing"><div>{all.length ? <ol className="feed">{all.map((e) => <li key={e.seq}><time dateTime={e.at} title={new Date(e.at).toLocaleString()}>{clock(e.at)}</time><span>{describe(e, s.projects)}</span></li>)}</ol> : <Empty>Nothing has been recorded yet. Run a check or a simulation and it will show up here.</Empty>}</div>
    <div className="stack tight"><p className="small soft">Engineers go to work only when a job is recorded, and celebrate only after it has succeeded. Sitting, waving and strolling are pastimes.</p><div className="row"><button className="btn sm" onClick={replay} disabled={replaying || !jobs}>Replay the last jobs</button><button className="btn sm" onClick={() => void job('/demo', { pass: true })}>Demo: success</button><button className="btn sm" onClick={() => void job('/demo', { pass: false })}>Demo: failure</button></div></div></div>;
}
