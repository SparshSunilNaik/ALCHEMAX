// Which engineer stands for which tool. The engineers are pictures of kinds of work, so a call from any program is shown by the one whose work it is.
// A tool that starts a job has no words here: the job itself is shown, with its real start and its real end.
import type { EngineerId } from './events.ts';
import { providerOf } from './providers.ts';

/** What was done, in the past, because a call is only known after it has ended. */
export const TOOL_CREW: Record<string, [EngineerId, string | null]> = {
  project_list: ['scout', 'looked at the projects'], project_inspect: ['scout', 'read the project'], project_create: ['scout', null], invention_draft: ['scout', null], requirements_update: ['scout', 'suggested requirements'], component_search: ['scout', 'searched the library'], component_inspect: ['scout', 'read a part'], component_compare: ['scout', 'compared parts'], component_add_to_project: ['bolt', 'suggested a part'], datasheet_reference_add: ['scout', 'noted a link'],
  power_budget_calculate: ['volt', null], pin_conflicts_check: ['volt', 'checked the pins'], wiring_graph_inspect: ['flux', 'read the wiring'], wiring_connect: ['flux', 'suggested a wire'], validation_run: ['volt', null], validation_report: ['probe', 'read the evidence'], validation_explain: ['volt', 'read the rule check'], evidence_inspect: ['probe', 'opened a result'],
  firmware_project_create: ['chip', null], firmware_files: ['chip', 'looked at the firmware'], firmware_file_write: ['chip', 'wrote a firmware file'], firmware_build: ['chip', null], firmware_build_results: ['chip', 'read the build report'], schematic_generate: ['flux', null], schematic_check: ['flux', null], pcb_check: ['flux', null], enclosure_generate: ['bolt', 'suggested a case size'], enclosure_export: ['bolt', null],
  simulation_models: ['probe', 'looked at the models'], simulation_run: ['probe', null], circuit_simulate: ['probe', null], test_plan_generate: ['probe', 'suggested checks'], hardware_measurement_record: ['probe', null], artifact_inspect: ['flux', 'looked at the files'], proposal_create: ['scout', null], proposal_inspect: ['scout', 'read the proposals'], revision_compare: ['probe', 'compared revisions'], assembly_plan_inspect: ['bolt', 'read the assembly plan'], project_revision_create: ['probe', null],
  component_identify: ['scout', 'asked which part is meant'], research_search: ['scout', null], research_document_add: ['scout', null], research_inspect: ['scout', 'read the research'], evidence_submit: ['scout', null], replacement_inspect: ['volt', 'compared a replacement'], replacement_propose: ['scout', null], owned_inspect: ['scout', 'looked at your parts'], missing_parts_inspect: ['scout', 'compared with your parts'], project_next_steps: ['probe', 'looked at what is open'],
  circuit_inspect: ['flux', 'read the circuit'], power_rails_inspect: ['volt', 'followed the power'], interface_check: ['flux', 'compared two parts'], wiring_simulation_prepare: ['probe', 'prepared a simulation'], wiring_simulation_run: ['probe', null],
  task_open: ['scout', null], task_context: ['scout', 'read the task'], task_progress: ['scout', 'reported how it goes'], task_ask: ['scout', null], task_finish: ['scout', null],
};
/** The name of who asked. A name that a program gives itself is a claim, so it is only used when the owner made the task for that program. */
export const whoAsked = (provider: unknown): string => (typeof provider === 'string' && providerOf(provider)?.name) || 'an AI client';
export function newsOf(tool: string, ok: boolean, provider: unknown): [EngineerId, string][] {
  const x = Object.hasOwn(TOOL_CREW, tool) ? TOOL_CREW[tool]! : null; if (!x) return []; if (!ok) return [[x[0], `${whoAsked(provider)} was refused`]]; return x[1] ? [[x[0], `${whoAsked(provider)} ${x[1]}`]] : [];
}
