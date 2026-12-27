import { ProposalItem } from '../core/proposal.ts';
import { Box, useBox } from './api.ts';
/** What was drawn and not proposed yet, by project. It outlives the page and a reload of the tab, so that a look at a part does not cost the drawing. Only a proposal changes the design. */
const all = new Map<string, Box<ProposalItem[]>>(); const name = (id: string) => `alchemax.drawing.${id}`;
/** Whatever does not have the form of a drawing any more is left out, for example after an update. */
const read = (id: string): ProposalItem[] => { try { const r = ProposalItem.array().max(120).safeParse(JSON.parse(sessionStorage.getItem(name(id)) ?? '[]')); return r.success ? r.data : []; } catch { return []; } };
const keep = (id: string, l: ProposalItem[]) => { try { if (l.length) sessionStorage.setItem(name(id), JSON.stringify(l)); else sessionStorage.removeItem(name(id)); } catch { /* private mode */ } };
const boxOf = (id: string) => { let b = all.get(id); if (!b) all.set(id, (b = new Box<ProposalItem[]>(read(id)))); return b; };
export function useDraft(id: string): [ProposalItem[], (f: (l: ProposalItem[]) => ProposalItem[]) => void] { const b = boxOf(id); return [useBox(b), (f) => { const l = f(b.v); keep(id, l); b.set(l); }]; }
