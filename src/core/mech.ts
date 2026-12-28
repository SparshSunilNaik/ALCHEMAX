// Placeholder of the mechanical area. It is replaced by the real module.
import { z } from 'zod';
import type { ProjectDoc } from './project.ts';

export const Mechanical = z.object({ notes: z.array(z.string().max(500)).max(50).default([]) }).strict();
export type Mechanical = z.infer<typeof Mechanical>;
export const emptyMechanical = (): Mechanical => ({ notes: [] });
/** One operation on this area. It is carried by a proposal and applied only when the owner accepts it. */
export const MechOp = z.discriminatedUnion('do', [z.object({ do: z.literal('note'), text: z.string().min(1).max(500) }).strict()]);
export type MechOp = z.infer<typeof MechOp>;
/** Applies it to a copy of the design. Throws an Error with a sentence for the owner when it cannot be done. */
export function applyMech(d: ProjectDoc, o: MechOp, _basis: 'ai' | 'calculated' | 'user', _id: string): void { d.mechanical.notes.push(o.text); }
/** One line that says what the operation would do. */
export const titleMech = (o: MechOp, _doc?: ProjectDoc): string => o.text;
/** The records it was worked out from. When one of them changes before the owner decides, the item is out of date. */
export const touchesMech = (_o: MechOp, doc: ProjectDoc): Record<string, unknown> => ({ 'the mechanical notes': doc.mechanical.notes.length });
/** The entries of this area by name, for the record of what an accepted item left behind. */
export const entriesMech = (doc: ProjectDoc): [string, object][] => [['notes', { n: doc.mechanical.notes.length }]];
/** The entry an operation speaks of, and the fields it sets there. */
export const onMech = (_o: MechOp, _doc: ProjectDoc): string | null => null;
export const setsMech = (_o: MechOp): string[] => [];
