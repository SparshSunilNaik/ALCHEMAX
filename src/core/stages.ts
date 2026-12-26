// The road from an idea to something that leaves the bench. Every stage starts open, and only the owner can close one.
import { isController } from './catalog.ts';
import type { Milestone, ProjectDoc } from './project.ts';
import type { Lookup } from './wiring.ts';

export function stagesFor(doc: Pick<ProjectDoc, 'parts' | 'rails'>, lookup: Lookup): Milestone[] {
  const live = doc.parts.filter((p) => p.status !== 'rejected'); const brains = live.filter((p) => isController(lookup(p.componentId))); const aux = brains.length > 1 ? brains.find((p) => lookup(p.componentId)?.family !== 'raspberry-pi') ?? brains[1] : undefined; const main = brains.find((p) => p.ref !== aux?.ref);
  const s = (id: string, title: string, goal: string, criteria: string[]): Milestone => ({ id: `stage-${id}`, title, goal, criteria, status: 'open', basis: 'assumption' });
  return [
    s('a', 'A. Requirements', 'Know what it has to do, and what it does not.', ['Each requirement is accepted or rejected by you', 'One concept is selected, with the reason written down', 'The open questions that would change a purchase are answered']),
    s('b', 'B. Bench prototype', `${main ? `${main.ref} runs` : 'The main electronics run'} on the open bench, from an approved supply.`, ['It starts ten times in a row', 'The supply voltage is measured, idle and under load', 'The current is measured, idle and under load']),
    ...(aux ? [s('c', 'C. Auxiliary controller', `${aux.ref} does its job alone, then together with ${main?.ref ?? 'the rest'}.`, ['Its logic tests pass on this computer', 'It behaves for an hour on its own', 'Unplugging it does not disturb the rest'])] : []),
    s('d', 'D. Mechanical prototype', 'The parts fit where the drawing says they fit.', ['Every outline that matters was measured with callipers', 'A small test piece settled the fit gap', 'Everything is mounted on an open tray, and each part can still be reached']),
    s('e', 'E. Integrated prototype', 'All subsystems work together in the enclosure.', ['Every check in the checklist has passed or was skipped for a written reason', 'Temperatures under load were measured with the lid closed', 'The design is sealed as a revision']),
    s('f', 'F. Extended validation', 'It keeps working when nobody is watching closely.', ['It ran for a full day of real use', 'Faults were written down and explained', 'Someone else has looked at the electrical design']),
    s('g', 'G. Future portability', 'Decide whether it should ever leave the bench. This is a decision, not a build step.', ['Measured power use says how much energy it would need', 'Only finished, protected battery modules are considered, never a pack built by hand', 'A qualified person reviews the power design before anything is bought']),
  ];
}
