import { useMemo } from 'react';
import { EXAMPLE_IDS, EXAMPLES, pathOf, type PathStep } from '../../core/examples.ts';
import type { CheckReport } from '../../core/checks.ts';
import { lift } from '../../core/lift.ts';
import type { ProjectDoc } from '../../core/project.ts';
import type { Lookup } from '../../core/wiring.ts';
import { wiringTab, type ProjectView } from '../api.ts';
import { visit } from '../visit.ts';
import { A } from './kit.tsx';

const STATE = { there: 'On record', open: 'Open', 'not possible': 'Not possible' } as const;
/** The way of an example from the idea to the simulation. Each state is read from the project. */
export function Path({ v, doc, lookup, report }: { v: ProjectView; doc: ProjectDoc; lookup: Lookup; report: CheckReport }) {
  const steps = useMemo(() => { const e = v.evidence.find((x) => x.kind === 'simulation' && x.tool === 'ngspice'); return pathOf(doc, lookup, report, lift(doc, lookup), e ? { outcome: e.outcome, now: e.now } : null); }, [v.evidence, doc, lookup, report]);
  const ex = EXAMPLE_IDS.find((x) => v.project.name.includes(EXAMPLES[x].name)); const name = (s: PathStep) => (s.tab ? <button className="link" onClick={() => wiringTab.set(s.tab!)}>{s.name}</button> : s.part === 'table' ? <A to="/">{s.name}</A> : <A to={`/projects/${v.project.slug}`}>{s.name}</A>);
  return <section className="path" aria-label="From idea to simulation"><div className="row small"><p className="soft grow">This is a made-up example. Nobody built or measured it.</p>{ex && <button className="btn sm" onClick={() => visit(v.project, { then: 'ask', text: EXAMPLES[ex].try })}>Ask: {EXAMPLES[ex].try}</button>}</div><ol>{steps.map((s) => <li key={s.id} data-state={s.state}><strong>{name(s)}</strong><span className="dim small">{STATE[s.state]}</span><span className="small soft">{s.says}</span></li>)}</ol></section>;
}
