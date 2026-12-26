// What is settled in a project, what is open, and what to do next. Worked out from the records of the project, never from a feeling.
// There is no percentage on purpose: ten easy boxes and one missing supply current do not add up to a number.
import { openLoads, type RailBudget } from './budget.ts';
import type { Finding } from './checks.ts';
import { exactVariant } from './identity.ts';
import type { Need } from './owned.ts';
import type { ProjectDoc } from './project.ts';
import type { Lookup } from './wiring.ts';

export type State = 'done' | 'open' | 'blocked' | 'empty';
export const STATES: Record<State, string> = { done: 'Settled', open: 'Open', blocked: 'In the way', empty: 'Not started' };
/** "tab" is a page of the project, "tool" an instrument on the table, "to" any other place. */
export interface Place { tab?: string; tool?: string; to?: string; part?: string }
export interface Area { id: string; title: string; state: State; says: string; at: Place }
export interface Next { id: string; title: string; why: string; at: Place; /** Safety and contradictions first. */ weight: number }
export interface Facts { doc: ProjectDoc; findings: Finding[]; rails: RailBudget[]; evidence: { kind: string; outcome: string; older: string | null; now: 'same' | 'changed' | null }[]; waiting: number; needs: Need[]; /** Empty when nothing is on the list of owned parts. */ owns: boolean; lookup: Lookup }
export interface Readiness { areas: Area[]; next: Next[]; /** What stands between this design and a soldering iron. */ blockers: string[] }

const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const list = (x: string[], max = 4) => (x.length > max ? `${x.slice(0, max).join(', ')} and ${x.length - max} more` : x.join(', '));
export function readiness(f: Facts): Readiness {
  const d = f.doc; const areas: Area[] = []; const next: Next[] = []; const blockers: string[] = []; const parts = d.parts.filter((p) => p.status !== 'rejected');
  const area = (id: string, title: string, state: State, says: string, at: Place) => { areas.push({ id, title, state, says, at }); }; const todo = (id: string, weight: number, title: string, why: string, at: Place) => { next.push({ id, title, why, at, weight }); };
  const err = f.findings.filter((x) => x.severity === 'error'); const warn = f.findings.filter((x) => x.severity === 'warning'); const latest = (k: string | RegExp) => f.evidence.find((e) => (typeof k === 'string' ? e.kind === k : k.test(e.kind))); const good = (e: Facts['evidence'][number] | undefined) => !!e && !e.older && e.now !== 'changed';

  if (f.waiting) todo('proposals', 85, `Decide on ${n(f.waiting, 'proposal')}`, 'Somebody or something suggested changes. Nothing happens to the design until you decide.', { tab: 'proposals' });
  for (const x of err.slice(0, 2)) todo(`error:${x.id}`, 100, `Fix: ${x.title}`, x.action || x.explain, { tool: 'rules', ...(x.refs[0] ? { part: x.refs[0] } : {}) });

  const reqs = d.requirements.filter((r) => r.status !== 'rejected'); const undecided = reqs.filter((r) => r.status === 'proposed');
  area('needs', 'Requirements', !reqs.length ? 'empty' : undecided.length ? 'open' : 'done', !reqs.length ? 'Nothing is written down yet.' : undecided.length ? `${undecided.length} of ${reqs.length} are not decided.` : `${reqs.length} accepted.`, { tab: 'requirements' });
  if (!reqs.length) todo('needs', 80, 'Write down what it has to do', 'Everything later is measured against this.', { tab: 'requirements' }); else if (undecided.length) todo('needs', parts.length > 2 ? 45 : 62, `Decide on ${n(undecided.length, 'requirement')}`, 'A proposed requirement does not count until you accept it.', { tab: 'requirements' });

  const vague = parts.filter((p) => !p.componentId); const bare = parts.filter((p) => p.componentId && !f.lookup(p.componentId)?.pins.length && !['mechanical', 'display', 'usb', 'power', 'fan'].includes(f.lookup(p.componentId)?.family ?? ''));
  area('parts', 'Parts', !parts.length ? 'empty' : vague.length ? 'blocked' : 'done', !parts.length ? 'No part is chosen.' : vague.length ? `The exact part is open for ${list(vague.map((p) => p.ref))}.` : `${parts.length} exact parts${bare.length ? `, pins unknown for ${list(bare.map((p) => p.ref))}` : ''}.`, { tab: 'parts' });
  if (!parts.length) todo('parts', 78, 'Choose the main board', 'The board decides about voltages, pins and software.', { to: '/components' });
  for (const p of vague.slice(0, 2)) { const v = exactVariant(p.name); todo(`exact:${p.ref}`, 76, v ? `Read the documents of ${v.name}` : `Settle which exact part ${p.ref} is`, v ? 'Your library does not know its pins and power needs yet.' : `"${p.name}" fits several parts, and they differ in pins and power.`, { to: `/components/replace/${p.ref}`, part: p.ref }); }
  if (vague.length) blockers.push(`${list(vague.map((p) => p.ref))}: no exact part`);

  const powered = f.rails.filter((r) => r.loads.length); const noFigure = [...new Set(f.rails.flatMap((r) => r.unknown))]; const over = f.rails.filter((r) => r.error || (r.headroom !== null && r.headroom < 0)); const noLimit = powered.filter((r) => r.capacity === null); const noPeak = [...new Set(f.rails.flatMap(openLoads))]; const fed = new Set([...d.rails.map((r) => r.partRef), ...d.connections.filter((c) => c.signal === 'power').flatMap((c) => [c.from.ref, c.to.ref]), ...d.links.filter((l) => l.kind === 'power').flatMap((l) => [l.from, l.to]).map((id) => d.blocks.find((b) => b.id === id)?.partRef)]); const unfed = d.rails.length ? parts.filter((p) => !p.railId && !fed.has(p.ref) && f.lookup(p.componentId)?.ratings.supplyV && f.lookup(p.componentId)?.family !== 'power').map((p) => p.ref) : [];
  area('power', 'Power', !d.rails.length ? 'empty' : over.length ? 'blocked' : noPeak.length || noLimit.length || unfed.length ? 'open' : !powered.length ? 'empty' : 'done', !d.rails.length ? 'No supply is planned.' : over.length ? `${list(over.map((r) => r.rail.name))} is overloaded.` : noFigure.length ? `No current is known for ${list(noFigure)}.` : noLimit.length ? `The limit of ${list(noLimit.map((r) => r.rail.name))} is unknown.` : noPeak.length ? `The peak current of ${list(noPeak)} is unknown.` : unfed.length ? `Nothing is chosen that feeds ${list(unfed)}.` : !powered.length ? 'Nothing is on a rail yet.' : 'By the known figures, every rail stays within its limit.', { tool: 'power' });
  if (parts.length && !d.rails.length) todo('rail', 72, 'Plan the supply', 'Without a supply rail no budget can be worked out.', { tab: 'parts' });
  if (noFigure.length) todo('current', 58, `Find or measure the current of ${list(noFigure, 3)}`, 'The power budget is too low by an unknown amount until then.', { tool: 'power', part: noFigure[0]! });
  if (over.length) blockers.push(`${list(over.map((r) => r.rail.name))}: overloaded`);
  if (unfed.length) todo('feed', 57, `Choose what feeds ${list(unfed, 3)}`, 'A part without a supply is missing from the power budget.', { part: unfed[0]! });

  const wired = new Set([...d.connections.flatMap((c) => [c.from.ref, c.to.ref]), ...d.blocks.filter((b) => b.partRef && d.links.some((l) => l.from === b.id || l.to === b.id)).map((b) => b.partRef!)]); const loose = parts.filter((p) => !wired.has(p.ref));
  area('wires', 'Connections', !parts.length || (!d.connections.length && !d.links.length) ? 'empty' : err.length ? 'blocked' : loose.length || warn.length || !d.connections.length ? 'open' : 'done', !d.connections.length && !d.links.length ? 'Nothing is connected.' : err.length ? `${n(err.length, 'rule')} broken.` : loose.length ? `Not connected: ${list(loose.map((p) => p.ref))}.` : warn.length ? `${n(warn.length, 'warning')} to look at.` : !d.connections.length ? 'Drawn as blocks only. No pin is connected yet.' : 'No rule is broken.', err.length || warn.length ? { tool: 'rules' } : { to: '/electronics' });
  if (parts.length > 1 && loose.length) todo('wires', 56, `Plan the connections of ${list(loose.map((p) => p.ref), 3)}`, 'A part that is not connected is not checked either.', { to: '/electronics', part: loose[0]!.ref });
  for (const x of warn.slice(0, 1)) todo(`warning:${x.id}`, 60, `Look at: ${x.title}`, x.action || x.explain, { tool: 'rules', ...(x.refs[0] ? { part: x.refs[0] } : {}) });
  if (err.length) blockers.push(`${n(err.length, 'broken design rule')}`);

  const open = d.unknowns.filter((u) => u.status !== 'rejected' && u.basis === 'unknown'); area('questions', 'Open questions', open.length ? 'open' : 'done', open.length ? `${n(open.length, 'question')} without an answer.` : 'None is written down.', { tab: 'requirements' });
  if (open.length) todo('question', 50, open[0]!.text.replace(/\.$/, '').slice(0, 140), open.length > 1 ? `The first of ${open.length} open questions.` : 'The last open question.', { tab: 'requirements' });

  const check = latest('validation'); const stale = f.evidence.some((e) => (e.kind === 'validation' || e.kind === 'power-budget') && e.now === 'changed'); if (parts.length > 1) { if (!check) todo('validate', 48, 'Record a check of the design', 'It keeps what the rules say today, so that later changes can be compared with it.', { tool: 'rules' }); else if (stale || check.older) todo('validate', 64, 'Check the design again', 'It changed since the last recorded check, and the rules find something else today. The new check shows what.', { tool: 'rules' }); }

  if (d.firmware) { const b = latest(/^firmware/); const ok = good(b) && b!.outcome === 'pass'; area('firmware', 'Firmware', !b ? 'empty' : ok ? 'done' : 'open', !b ? 'Never built or tested.' : ok ? 'The last build or test passed.' : b.older ? `Last tested before ${b.older}.` : 'The last build or test failed.', { to: '/firmware' }); if (!b && d.connections.length) todo('firmware', 34, 'Set up and test the firmware', 'The pin numbers come from your connections, and its logic can be tested without a board.', { to: '/firmware' }); else if (b && !ok) todo('firmware', 54, 'Look at the last firmware result', b.older ? 'It was made for another board.' : 'It failed.', { to: '/firmware' }); }
  const box = latest('enclosure'); area('size', 'Enclosure', !d.enclosure ? 'empty' : box && good(box) ? 'done' : 'open', !d.enclosure ? 'Not designed.' : !box ? 'Designed, but no model was made.' : good(box) ? 'A model was made.' : 'The model was made for an earlier design.', { to: '/fabrication' }); if (!d.enclosure && parts.length > 1 && !vague.length) todo('box', 28, 'Design the enclosure', 'Sizes of the parts are known.', { to: '/fabrication' });

  const lack = f.needs.filter((x) => ['missing', 'some', 'other'].includes(x.state)); if (f.owns && f.needs.length) { area('shelf', 'Parts at home', lack.length ? 'open' : 'done', lack.length ? `${lack.length} of ${f.needs.length} are not on your list.` : 'You have every part.', { to: '/components/owned/project' }); if (lack.length && !vague.length && !err.length) todo('shelf', 26, `Find or buy ${n(lack.length, 'part')}`, `Not on your list: ${list(lack.map((x) => x.ref))}.`, { to: '/components/owned/project' }); }

  const done = d.steps.filter((s) => s.done).length; const step = d.steps.find((s) => !s.done && (s.needs ?? []).every((id) => d.steps.find((x) => x.id === id)?.done)); area('build', 'Assembly', !d.steps.length ? 'empty' : done === d.steps.length ? 'done' : done ? 'open' : 'empty', !d.steps.length ? 'No step is written.' : `${done} of ${d.steps.length} steps done.`, { tool: 'build' });
  if (done && step) todo('step', err.length ? 40 : 90, `Go on building: ${step.title}`, `${done} of ${d.steps.length} steps are done.`, { tool: 'build' }); else if (step && !err.length && !vague.length && !over.length) todo('step', 24, 'Start the assembly', `The first step is: ${step.title}.`, { tool: 'build' });
  const meas = d.checks.filter((c) => c.status === 'pending' && c.method === 'measurement'); const red = d.checks.filter((c) => c.status === 'fail'); area('proof', 'Checks on the real thing', !d.checks.length ? 'empty' : red.length ? 'blocked' : d.checks.some((c) => c.status === 'pending') ? 'open' : 'done', !d.checks.length ? 'No check is planned.' : red.length ? `${n(red.length, 'check')} failed.` : `${d.checks.filter((c) => c.status === 'pass').length} of ${d.checks.length} passed.`, { tab: 'checks' });
  if (red.length) { todo('failed', 95, `A check failed: ${red[0]!.text}`.slice(0, 180), 'Find the cause before you go on.', { tab: 'checks' }); blockers.push(`${n(red.length, 'failed check')}`); } if (done && meas.length) todo('measure', 46, `Measure: ${meas[0]!.text}`.slice(0, 180), meas[0]!.expected ? `Expected: ${meas[0]!.expected}` : 'Only a measurement can settle this.', { tool: 'readings' });
  return { areas, next: next.sort((a, b) => b.weight - a.weight), blockers };
}
