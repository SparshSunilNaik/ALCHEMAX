import type { ToolId } from './layout.ts';
/** The instruments under the table, in the order they stand there. */
export const TOOLS: [Exclude<ToolId, 'ask' | 'proposals'>, string][] = [['power', 'Power'], ['volts', 'Voltages'], ['rules', 'Rules'], ['pins', 'Pinout'], ['datasheet', 'Datasheet'], ['parts', 'Catalogue'], ['size', 'Dimensions'], ['scope', 'Scope'], ['waves', 'Simulations'], ['compiler', 'Compiler'], ['serial', 'Serial'], ['build', 'Assembly'], ['readings', 'Readings'], ['notes', 'Notes'], ['compare', 'Compare'], ['activity', 'Activity']];
