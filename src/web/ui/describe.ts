import { providerOf } from '../../core/providers.ts';
import { SESSION_STATES } from '../../core/session.ts';
import { ENGINEERS, type LabEvent } from '../../core/events.ts';
import type { ProjectCard } from '../api.ts';

/** One plain sentence per event. */
export function describe(e: LabEvent, projects: Pick<ProjectCard, 'id' | 'name'>[]): string { try { return sentence(e, projects); } catch { return 'This entry of the log is damaged and cannot be read.'; } }
function sentence(e: LabEvent, projects: Pick<ProjectCard, 'id' | 'name'>[]): string {
  const p = projects.find((x) => x.id === e.projectId)?.name.replace(/ —.*/, ''); const on = p ? ` in ${p}` : ''; const by = e.actor === 'mcp' ? ' (AI client)' : e.actor === 'model' ? ' (local model)' : '';
  switch (e.type) {
    case 'finding.state': return `${providerOf(e.payload.provider)?.name ?? 'An AI program'}: ${{ waiting: 'handed in a quote that nobody has checked', found: 'the quoted words are in the source', missing: 'the quoted words are not in the source', unreachable: 'the source of a quote did not open' }[e.payload.state]}${on}`;
    case 'task.queued': return `${ENGINEERS[e.payload.engineer].name} has a job waiting: ${e.payload.title}`;
    case 'task.running': return `${ENGINEERS[e.payload.engineer].name} started: ${e.payload.title}${by}`;
    case 'task.succeeded': return `${ENGINEERS[e.payload.engineer].name} finished: ${e.payload.title}. ${e.payload.summary}`;
    case 'task.failed': return `${ENGINEERS[e.payload.engineer].name} could not complete: ${e.payload.title}. ${e.payload.summary}`;
    case 'task.cancelled': return `Stopped: ${e.payload.title}`;
    case 'project.created': return `New project: ${e.payload.name}${by}`;
    case 'project.imported': return `Imported ${e.payload.name} with ${e.payload.files} files`;
    case 'project.updated': return `Changed ${e.payload.areas.join(', ')}${on}`;
    case 'project.stage': return `Moved from ${e.payload.from} to ${e.payload.to}${on}`;
    case 'project.archived': return `${e.payload.archived ? 'Archived' : 'Restored'}${p ? ` ${p}` : ' a project'}`;
    case 'project.trusted': return `${e.payload.trusted ? 'Trusted' : 'Stopped trusting'}${p ? ` ${p}` : ' a project'} to run builds`;
    case 'requirements.updated': return `Requirements${on}: ${e.payload.accepted} of ${e.payload.total} accepted${by}`;
    case 'component.added': return `Added ${e.payload.ref}, ${e.payload.name}${on}${by}`;
    case 'component.removed': return `Removed ${e.payload.ref}, ${e.payload.name}${on}${by}`;
    case 'wiring.changed': return `Wiring${on}: ${e.payload.added} added, ${e.payload.removed} removed${by}`;
    case 'calculation.completed': return `${e.payload.what} worked out${on}`;
    case 'calculation.failed': return `${e.payload.what} failed${on}: ${e.payload.reason}`;
    case 'firmware.files.changed': return `Firmware file saved${on}: ${e.payload.path}${by}`;
    case 'firmware.build.started': return `${e.payload.tool} started${on}`;
    case 'firmware.build.succeeded': return `${e.payload.tool} succeeded${on}`;
    case 'firmware.build.failed': return `${e.payload.tool} failed${on}: ${e.payload.reason}`;
    case 'pcb.check.completed': return `KiCad ${e.payload.check}${on}: ${e.payload.violations} findings`;
    case 'enclosure.exported': return `Enclosure model written${on}`;
    case 'simulation.completed': return `${e.payload.model} simulated${on}`;
    case 'artifact.generated': return `File stored${on}: ${e.payload.path.replace('artifacts/', '')}`;
    case 'diagnostic.recorded': return `Notebook${on}: ${e.payload.title}`;
    case 'measurement.recorded': return `Measured ${e.payload.name}${on}: ${e.payload.verdict === 'pass' ? 'as expected' : e.payload.verdict === 'fail' ? 'out of range' : e.payload.verdict === 'unclear' ? 'too close to tell' : 'recorded'}${by}`;
    case 'validation.warning': return `Electrical check${on}: ${e.payload.errors} errors, ${e.payload.warnings} warnings, ${e.payload.unknowns} unknown`;
    case 'revision.created': return `Revision ${e.payload.number} sealed${on}: ${e.payload.label}`;
    case 'revision.restored': return `Went back to revision ${e.payload.number}${on}`;
    case 'measurement.withdrawn': return `Reading struck out${on}: ${e.payload.name}. ${e.payload.reason}`;
    case 'design.clash': return `Confirmed incompatibility${on}: ${e.payload.titles.join('. ')}${e.payload.more ? `, and ${e.payload.more} more` : ''}`;
    case 'check.marked': return `Check${on} ${e.payload.state}: ${e.payload.text}`;
    case 'design.undone': return `${e.payload.redo ? 'Did again' : 'Undid'}${on}: ${e.payload.label}`;
    case 'bench.work': return e.payload.what === 'solid' ? `A solid was computed${on}` : e.payload.what === 'bom' ? `The bill of materials was written out${on}` : e.payload.what === 'program' ? `A program was written for review${on}` : `A telemetry session was recorded${on}${e.payload.synthetic ? ', with made-up data' : ''}`;
    case 'proposal.created': return `Proposal${on}: ${e.payload.title}, ${e.payload.items} item${e.payload.items === 1 ? '' : 's'}${by}`;
    case 'proposal.withdrawn': return `Taken back${on}: ${e.payload.title}${e.payload.replacedBy ? '. Another version waits instead' : ''}${by}`;
    case 'proposal.decided': return `Decided${on}: ${e.payload.title}. ${e.payload.accepted.length} accepted, ${e.payload.rejected.length} rejected`;
    case 'assembly.step': return `Assembly${on}: ${e.payload.title}, ${({ started: 'started', done: 'done', reopened: 'opened again', failed: 'went wrong', observation: 'observation', paused: 'paused', resumed: 'continued' })[e.payload.action]}`;
    case 'serial.opened': return `Listening on ${e.payload.port} at ${e.payload.baud} baud`;
    case 'serial.closed': return `Closed ${e.payload.port} after ${e.payload.lines} lines. ${e.payload.reason}`;
    case 'data.backed-up': return `Backed up ${e.payload.projects} ${e.payload.projects === 1 ? 'project' : 'projects'}`;
    case 'project.verified': return `Checked ${e.payload.files} stored files${on}: ${e.payload.damaged ? `${e.payload.damaged} damaged` : 'all intact'}`;
    case 'research.document': return `Read ${e.payload.title}: ${e.payload.facts} statements to review`;
    case 'part.saved': return `${e.payload.updated ? 'Updated' : 'Added'} ${e.payload.name} in the library${e.payload.missing ? `, ${e.payload.missing} values still unknown` : ''}`;
    case 'part.replaced': return `Replaced ${e.payload.ref}${on}: ${e.payload.to} instead of ${e.payload.from}. ${e.payload.kept} of ${e.payload.wires} wires kept`;
    case 'owned.changed': return `Your parts: ${e.payload.name} ${({ added: 'added', edited: 'edited', removed: 'removed', allocated: 'set aside for a project', released: 'free again', imported: 'imported' })[e.payload.action]}`;
    case 'mcp.call': return `${e.payload.client} used ${e.payload.tool}${e.payload.ok ? '' : `, refused: ${e.payload.detail ?? ''}`}`;
    case 'session.state': return `${providerOf(e.payload.provider)?.name ?? e.payload.provider}${on}: ${e.payload.left ? 'left before the task was finished' : SESSION_STATES[e.payload.state][1].toLowerCase()}`;
    case 'settings.changed': return `Setting ${e.payload.key} is now ${e.payload.value}`;
  }
}
