import type { Place } from '../core/readiness.ts';
import { Box, go, setCurrent } from './api.ts';

/** How much the pages show at once. Both levels work on the same data, and neither hides a finding. */
export type Detail = 'guided' | 'advanced';
export const DETAILS: [Detail, string, string][] = [['guided', 'Guided', 'The instruments and sections most projects need. Every error, warning and unknown stays visible.'], ['advanced', 'Advanced', 'All instruments, sections and figures.']];
const KEY = 'alchemax.detail';
export const detail = new Box<Detail>((() => { try { return localStorage.getItem(KEY) === 'advanced' ? 'advanced' : 'guided'; } catch { return 'guided'; } })());
export const setDetail = (d: Detail) => { try { localStorage.setItem(KEY, d); } catch { /* private mode */ } detail.set(d); };

/** Something to do as soon as the page that can do it is open: pick a part, open an instrument, start a form. */
export interface Visit { part?: string; /** A connection, by its id. */ wire?: string; tool?: string; view?: string; then?: 'measure' | 'note' | 'ask' | 'talk'; /** A question that was already typed. */ text?: string }
export const visiting = new Box<Visit | null>(null);
export interface Where { id: string; slug: string }
export function visit(p: Where, v: Visit, to: '/' | '/electronics' = '/') { setCurrent(p.id); visiting.set(v); go(to); }
/** Opens the place where a next step can be done. */
export function follow(p: Where, at: Place) {
  if (at.tab !== undefined) { setCurrent(p.id); go(`/projects/${p.slug}${at.tab ? `/${at.tab}` : ''}`); return; }
  const part = at.part ? { part: at.part } : {}; if (at.tool) return visit(p, { ...part, tool: at.tool }); if (at.to === '/electronics') return visit(p, part, '/electronics'); setCurrent(p.id); go(at.to ?? '/');
}
