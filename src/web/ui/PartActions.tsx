import { useState } from 'react';
import { isController, type CatalogPart } from '../../core/catalog.ts';
import type { ProjectPart } from '../../core/project.ts';
import { go, setCurrent } from '../api.ts';
import { visit, type Where } from '../visit.ts';

/** What can be done with a part of the project. The same names in the same order wherever a part is selected. */
export function PartActions({ project, part, spec, onCircuit = false }: { project: Where; part: ProjectPart; spec: CatalogPart | undefined; /** On the circuit page, where the way leads to the table instead of to the circuit. */ onCircuit?: boolean }) {
  const [open, set] = useState(false); const ref = part.ref; const to = (path: string) => { setCurrent(project.id); go(path); }; const swap = `/components/replace/${encodeURIComponent(ref)}`;
  const first: [string, () => void][] = spec ? [['Specifications', () => visit(project, { part: ref, tool: 'datasheet' })], ['Pins', () => visit(project, { part: ref, tool: 'pins' })], ['Power', () => visit(project, { part: ref, tool: 'power' })], ['Replace', () => to(swap)]] : [['Choose the exact part', () => to(swap)], ['Power', () => visit(project, { part: ref, tool: 'power' })]];
  const more: [string, () => void][] = [onCircuit ? ['Show it on the table', () => visit(project, { part: ref })] : ['Connections', () => visit(project, { part: ref }, '/electronics')], ...(spec ? [['Compare alternatives', () => visit(project, { part: ref, tool: 'parts' })], ['Documents and sources', () => to(`/components/${spec.id}`)]] as [string, () => void][] : []), ...(isController(spec) ? [['Firmware', () => to('/firmware')]] as [string, () => void][] : []), ['Record a measurement', () => visit(project, { part: ref, tool: 'readings', then: 'measure' })], ['Add a note', () => visit(project, { part: ref, then: 'note' })], ['Ask a question', () => visit(project, { part: ref, then: 'ask' })]];
  return <div className="row acts" role="group" aria-label={`Actions for ${ref}`}>{first.map(([n, f]) => <button key={n} className="btn sm" onClick={f}>{n}</button>)}
    <div className="menu" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); set(false); } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) set(false); }}><button className="btn sm" aria-expanded={open} onClick={() => set(!open)}>More</button>{open && <div className="pop picks" ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>{more.map(([n, f]) => <button key={n} onClick={() => { set(false); f(); }}>{n}</button>)}</div>}</div></div>;
}
