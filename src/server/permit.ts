// What a session may do. A tool that is not in this list does not exist for a session, so a new tool is closed until somebody has thought about it.
import type { Counted, Scope, SessionRow } from '../core/session.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';

type Rule = { scope: keyof Scope | null; /** How it is tied to the project of the session. */ project: 'must' | 'force' | 'none'; costs?: Partial<Record<Counted, number>>; /** It rests on the design as the provider has read it. */ fresh?: boolean };
const LOOK: Rule = { scope: null, project: 'must' }; const LIBRARY: Rule = { scope: null, project: 'none' }; const PROPOSES: Rule = { scope: 'propose', project: 'must', costs: { proposals: 1 }, fresh: true };
export const RULES: Record<string, Rule> = {
  project_inspect: LOOK, pin_conflicts_check: LOOK, wiring_graph_inspect: LOOK, validation_report: LOOK, validation_explain: LOOK, evidence_inspect: LIBRARY, firmware_files: LOOK, firmware_build_results: LOOK, artifact_inspect: LOOK, proposal_inspect: LOOK, revision_compare: LOOK, assembly_plan_inspect: LOOK, circuit_inspect: LOOK, power_rails_inspect: LOOK, interface_check: LOOK, wiring_simulation_prepare: LOOK, project_next_steps: LOOK, replacement_inspect: LOOK, project_list: LIBRARY,
  component_search: LIBRARY, component_inspect: LIBRARY, component_compare: LIBRARY, component_identify: LIBRARY, simulation_models: LIBRARY,
  power_budget_calculate: { scope: 'calculate', project: 'must', costs: { artifacts: 1 } }, validation_run: { scope: 'calculate', project: 'must', costs: { artifacts: 1 } }, simulation_run: { scope: 'calculate', project: 'force', costs: { artifacts: 1 } }, circuit_simulate: { scope: 'calculate', project: 'force', costs: { artifacts: 1 } }, wiring_simulation_run: { scope: 'calculate', project: 'must', costs: { artifacts: 1 } },
  proposal_create: { scope: 'propose', project: 'must', costs: { proposals: 1 }, fresh: true }, replacement_propose: { scope: 'propose', project: 'must', costs: { proposals: 1 }, fresh: true },
  owned_inspect: { scope: 'owned', project: 'none' }, missing_parts_inspect: { scope: 'owned', project: 'must' },
  // The workbenches. Looking is always allowed inside the project of the task. Proposing needs the owner's word for proposals and the design as it was read, and computing solids needs the word for calculations.
  mechanical_inspect: LOOK, mechanical_check: LOOK, mechanical_drawing: LOOK, lab_inspect: LOOK, lab_sessions: LOOK, lab_compare: LOOK, firmware_plan: LOOK, firmware_diagnostics: LOOK, fabrication_inspect: LOOK, assembly_order: LOOK, bom_inspect: { scope: 'owned', project: 'must' }, export_inspect: LOOK, invention_readiness: LOOK, invention_identity: { scope: 'owned', project: 'must' }, invention_impact: LOOK, invention_unverified: LOOK, invention_findings: LOOK, engineering_manifest: LIBRARY,
  mechanical_propose: PROPOSES, lab_plan_propose: PROPOSES, firmware_propose: PROPOSES, fabrication_propose: PROPOSES, assembly_propose: PROPOSES, invention_plan_propose: PROPOSES, mechanical_solids: { scope: 'calculate', project: 'must', costs: { artifacts: 1 } },
  // Proposals that wait. Taking back or replacing one is tied to the task that made it, which the store looks at.
  proposal_list: LOOK, proposal_preview: LOOK, proposal_submit: PROPOSES, proposal_revise: PROPOSES, proposal_withdraw: { scope: 'propose', project: 'must' }, /* The tool that it runs is looked at as well. */ design_read: LOOK,
  research_search: { scope: 'research', project: 'none', costs: { research: 1 } }, research_document_add: { scope: 'research', project: 'none', costs: { research: 1 } }, research_inspect: { scope: 'research', project: 'none' }, evidence_submit: { scope: 'research', project: 'must', costs: { research: 1 } },
};
/** Said when a tool exists for other clients but not in a session. */
const INSTEAD: Record<string, string> = { requirements_update: 'proposal_create', component_add_to_project: 'proposal_create', wiring_connect: 'proposal_create', enclosure_generate: 'proposal_create', test_plan_generate: 'proposal_create', datasheet_reference_add: 'proposal_create', firmware_file_write: 'proposal_create' };
export const allowed = (scope: Scope): string[] => Object.entries(RULES).filter(([, r]) => !r.scope || scope[r.scope]).map(([n]) => n);

/** Decides about one call and says what it takes from the budget. Throws when it is not allowed. */
export function permit(e: Engine, x: SessionRow, tool: string, args: Record<string, unknown>): { args: Record<string, unknown>; costs: Partial<Record<Counted, number>> } {
  const r = Object.hasOwn(RULES, tool) ? RULES[tool]! : null; if (!r) throw new UserError(`This session may not use ${tool.slice(0, 60)}.${INSTEAD[tool] ? ` Changes go through ${INSTEAD[tool]}, and the owner decides about them.` : ''}`, 403);
  if (r.scope && !x.scope[r.scope]) throw new UserError(`The owner has not allowed this for the session: ${{ propose: 'proposing changes', calculate: 'calculations', owned: 'looking at owned parts', research: 'research' }[r.scope]}.`, 403);
  /* A tool behind another one needs the same permission as if it were called by itself. */ if (tool === 'design_read') { const inner = String(args.tool); if (inner === 'design_read') throw new UserError('That cannot be done.', 403); permit(e, x, inner, { ...(args.input as Record<string, unknown> | undefined), project: args.project }); }
  let a = args; const p = e.store.project(x.projectId); const same = (v: unknown) => v === p.id || v === p.slug;
  if (r.project === 'must' && !same(a.project)) throw new UserError('This session belongs to one project and may not touch another one.', 403); if (r.project === 'force' && a.project !== undefined && !same(a.project)) throw new UserError('This session belongs to one project and may not touch another one.', 403); if (r.project !== 'none') a = { ...a, project: p.id };
  if (tool === 'evidence_inspect') { const v = typeof a.id === 'string' ? e.store.db.get<{ project_id: string | null }>('SELECT project_id FROM evidence WHERE id=?', a.id) : undefined; if (v?.project_id !== p.id) throw new UserError('That evidence does not belong to this project.', 403); }
  // Research has no project. A session sees what it has started itself.
  if (tool === 'research_inspect' || (tool === 'research_document_add' && a.dossier !== undefined)) { const id = tool === 'research_inspect' ? a.id : a.dossier; if (typeof id !== 'string' || !e.sessions.owns(x.id, id) || !e.store.dossier(id).doc.by) throw new UserError('This session can only look at research that it has started itself. Give its id.', 403); }
  if (r.fresh && x.seenVersion !== p.version) throw new UserError(x.seenVersion === null ? 'Read the project first, with task_context or project_inspect.' : `The design has changed since you read it (version ${x.seenVersion}, now ${p.version}). Read it again before you propose anything.`, 409);
  return { args: a, costs: { calls: 1, ...r.costs } };
}
