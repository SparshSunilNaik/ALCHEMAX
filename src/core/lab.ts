// Placeholder of the lab area. It is replaced by the real module.
import { z } from 'zod';
import type { ProjectDoc } from './project.ts';

export const Lab = z.object({ notes: z.array(z.string().max(500)).max(50).default([]) }).strict();
export type Lab = z.infer<typeof Lab>;
export const emptyLab = (): Lab => ({ notes: [] });
/** One operation on this area. It is carried by a proposal and applied only when the owner accepts it. */
export const LabOp = z.discriminatedUnion('do', [z.object({ do: z.literal('note'), text: z.string().min(1).max(500) }).strict()]);
export type LabOp = z.infer<typeof LabOp>;
/** Applies it to a copy of the design. Throws an Error with a sentence for the owner when it cannot be done. */
export function applyLab(d: ProjectDoc, o: LabOp, _basis: 'ai' | 'calculated' | 'user', _id: string): void { d.lab.notes.push(o.text); }
/** One line that says what the operation would do. */
export const titleLab = (o: LabOp, _doc?: ProjectDoc): string => o.text;
/** The records it was worked out from. When one of them changes before the owner decides, the item is out of date. */
export const touchesLab = (_o: LabOp, doc: ProjectDoc): Record<string, unknown> => ({ 'the lab notes': doc.lab.notes.length });
/** The entries of this area by name, for the record of what an accepted item left behind. */
export const entriesLab = (doc: ProjectDoc): [string, object][] => [['notes', { n: doc.lab.notes.length }]];
/** The entry an operation speaks of, and the fields it sets there. */
export const onLab = (_o: LabOp, _doc: ProjectDoc): string | null => null;
export const setsLab = (_o: LabOp): string[] => [];
