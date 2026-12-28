// Placeholder of the fab area. It is replaced by the real module.
import { z } from 'zod';
import type { ProjectDoc } from './project.ts';

export const Fab = z.object({ notes: z.array(z.string().max(500)).max(50).default([]) }).strict();
export type Fab = z.infer<typeof Fab>;
export const emptyFab = (): Fab => ({ notes: [] });
/** One operation on this area. It is carried by a proposal and applied only when the owner accepts it. */
export const FabOp = z.discriminatedUnion('do', [z.object({ do: z.literal('note'), text: z.string().min(1).max(500) }).strict()]);
export type FabOp = z.infer<typeof FabOp>;
/** Applies it to a copy of the design. Throws an Error with a sentence for the owner when it cannot be done. */
export function applyFab(d: ProjectDoc, o: FabOp, _basis: 'ai' | 'calculated' | 'user', _id: string): void { d.fab.notes.push(o.text); }
/** One line that says what the operation would do. */
export const titleFab = (o: FabOp, _doc?: ProjectDoc): string => o.text;
/** The records it was worked out from. When one of them changes before the owner decides, the item is out of date. */
export const touchesFab = (_o: FabOp, doc: ProjectDoc): Record<string, unknown> => ({ 'the fab notes': doc.fab.notes.length });
/** The entries of this area by name, for the record of what an accepted item left behind. */
export const entriesFab = (doc: ProjectDoc): [string, object][] => [['notes', { n: doc.fab.notes.length }]];
/** The entry an operation speaks of, and the fields it sets there. */
export const onFab = (_o: FabOp, _doc: ProjectDoc): string | null => null;
export const setsFab = (_o: FabOp): string[] => [];
