import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Basis } from '../../core/catalog.ts';
import { ENGINEERS, type EngineerId } from '../../core/events.ts';
import { TOPICS } from '../../core/learn.ts';
import { BASIS_INFO, LEVELS, type Level } from '../../core/project.ts';
import { appState, go, useBox } from '../api.ts';
import type { Mood } from '../crew/director.ts';
import { sprite, SPRITE_H, SPRITE_W } from '../crew/sprites.ts';

const SHAPES: Record<string, string> = {
  verified: 'M1 5h2v2h2v2h1V7h1V5h1V4h1V2h2v2h-1v2H9v2H8v2H7v1H4V9H2V7H1z', user: 'M4 0h3v1h1v3H7v1H4V4H3V1h1zM2 6h7v1h1v4H1V7h1z', calculated: 'M1 1h9v2H4v1h1v1h1v1H5v1H4v1h6v2H1V8h1V7h1V6h1V5H3V4H2V3H1z',
  assumption: 'M1 4h1V3h3v1h1v1h2V4h2v2H9v1H6V6H5V5H3v1H1z', ai: 'M5 0h1v3h1v1h3v1h1v1h-1v1H7v1H6v3H5V8H4V7H1V6H0V5h1V4h3V3h1z', unknown: 'M3 1h5v1h1v3H8v1H7v1H4V5h2V4h1V3H4v1H2V2h1zM4 8h3v3H4z',
  ok: 'M1 5h2v2h2v2h1V7h1V5h1V4h1V2h2v2h-1v2H9v2H8v2H7v1H4V9H2V7H1z', bad: 'M1 1h2v1h1v1h1v1h1V3h1V2h1V1h2v2H9v1H8v1H7v1h1v1h1v1h1v2H8V9H7V8H6V7H5v1H4v1H3v1H1V8h1V7h1V6h1V5H3V4H2V3H1z', warn: 'M5 0h1v2h1v2h1v2h1v2h1v3H1V8h1V6h1V4h1V2h1zM5 4v3h1V4zM5 8v1h1V8z', info: 'M4 0h3v3H4zM3 4h4v5h2v2H2V9h2V6H3z', wait: 'M1 0h9v2H9v2H8v1H7v1h1v1h1v2h1v2H1V9h1V7h1V6h1V5H3V4H2V2H1z', dash: 'M1 4h9v3H1z',
};
const Mark = ({ d }: { d: string }) => <svg viewBox="0 0 11 11" shapeRendering="crispEdges" aria-hidden="true"><path fill="currentColor" d={SHAPES[d]!} /></svg>;
/** Where a value comes from. On a part, "you" means that it rests on your word, and a value you took over from a maker's page says so. */
export const BasisTag = ({ b, short, part, approved }: { b: Basis; short?: boolean; part?: boolean; approved?: boolean }) => { const [label, says] = part && b === 'user' ? ['On your word', 'You entered or confirmed this. No document was read for it.'] : approved && b === 'verified' ? ['Maker says, approved by you', 'It stands on a page of the maker, and you took it over. Nobody measured it.'] : [BASIS_INFO[b].label, BASIS_INFO[b].says]; return <span className={`tag t-${b}`} title={says}><Mark d={b} />{short ? <span className="sr">{label}</span> : label}</span>; };
const STATUS: Record<string, [string, string]> = { pass: ['ok', 'Passed'], fail: ['bad', 'Failed'], info: ['info', 'Recorded'], error: ['bad', 'Error'], warning: ['warn', 'Warning'], unknown: ['unknown', 'Unknown'], succeeded: ['ok', 'Done'], failed: ['bad', 'Failed'], cancelled: ['dash', 'Cancelled'], running: ['wait', 'Working'], queued: ['wait', 'Waiting'], pending: ['dash', 'Pending'], skipped: ['dash', 'Skipped'], recorded: ['info', 'Recorded'] };
export const Status = ({ s, label }: { s: string; label?: string }) => { const [d, l] = STATUS[s] ?? ['dash', s]; return <span className={`tag t-${s}`}><Mark d={d} />{label === '' ? <span className="sr">{l}</span> : label ?? l}</span>; };
export const LevelTag = ({ l }: { l: Level }) => <span className="tag" title={LEVELS[l].says}><Mark d={l === 'measured' ? 'user' : l === 'simplified' || l === 'analytical' ? 'calculated' : 'info'} />{LEVELS[l].label}</span>;

/** Text box that stores its value when you leave it or press Enter. */
export function Field({ value, onSave, multi, bare, label, placeholder, type, list, max = 2000 }: { value: string; onSave: (v: string) => void; multi?: boolean; bare?: boolean; label: string; placeholder?: string; type?: string; list?: string; max?: number }) {
  const [v, set] = useState(value); const dirty = useRef(false); const cancel = useRef(false);
  useEffect(() => { if (!dirty.current) set(value); }, [value]);
  const done = () => { if (cancel.current) { cancel.current = false; set(value); } else if (dirty.current && v !== value) onSave(v); dirty.current = false; };
  const p = { value: v, 'aria-label': label, placeholder, maxLength: max, className: bare ? 'bare' : undefined, onChange: (e: { target: { value: string } }) => { dirty.current = true; set(e.target.value); }, onBlur: done };
  return multi ? <textarea {...p} rows={Math.min(8, Math.max(2, Math.ceil(v.length / 80)))} /> : <input {...p} type={type ?? 'text'} step="any" list={list} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancel.current = true; e.currentTarget.blur(); } }} />;
}
export const NumField = ({ value, onSave, label, bare }: { value: number | undefined; onSave: (v: number | undefined) => void; label: string; bare?: boolean }) => <Field type="number" label={label} bare={!!bare} value={value === undefined ? '' : String(value)} placeholder="unknown" onSave={(t) => { const n = Number(t); if (t.trim() === '') onSave(undefined); else if (Number.isFinite(n)) onSave(n); }} />;

export function Engineer({ id, mood = 'idle', size = 2 }: { id: EngineerId; mood?: Mood; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const g = c.getContext('2d')!; const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let f = 0;
    const draw = () => { g.clearRect(0, 0, SPRITE_W, SPRITE_H); g.drawImage(sprite(id, { mood, frame: still ? 0 : f, face: 1, blink: mood === 'idle' && f % 9 === 8 }), 0, 0); f++; };
    draw(); if (still) return; const t = setInterval(() => { if (!document.hidden) draw(); }, mood === 'work' || mood === 'success' ? 170 : 420); return () => clearInterval(t);
  }, [id, mood]);
  return <canvas ref={ref} className="px" width={SPRITE_W} height={SPRITE_H} style={{ width: SPRITE_W * size, height: SPRITE_H * size }} role="img" aria-label={`${ENGINEERS[id].name}, ${ENGINEERS[id].job}`} />;
}
export const moodOf = (id: EngineerId): Mood => { const s = appState.v?.engineers.find((e) => e.id === id)?.current; return s ? (s.status === 'running' ? 'work' : 'wait') : 'idle'; };

export function PageHead({ who, title, children, actions }: { who?: EngineerId; title: string; children?: ReactNode; actions?: ReactNode }) {
  useBox(appState);
  return <header className="head">{who && <Engineer id={who} mood={moodOf(who)} size={1.5} />}<div className="grow"><h1>{title}</h1>{children && <p>{children}</p>}</div><div className="row">{actions}{who && <A to="/" className="btn plain">Back to the table</A>}</div></header>;
}
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}><div className="stack"><div className="row"><h2 id={id} className="grow">{title}</h2><button className="btn plain sm" onClick={() => ref.current!.close()}>Close</button></div>{children}</div></dialog>;
}
/** Learning note at the reader's own level. Hidden for "advanced" unless it is asked for. */
export function Explain({ id }: { id: string }) {
  const s = useBox(appState); const t = TOPICS.find((x) => x.id === id); const level = s?.settings.level ?? 'beginner'; const [open, set] = useState(false);
  if (!t) return null;
  if (level === 'advanced' && !open) return <button className="btn plain sm" onClick={() => set(true)}>Notes: {t.title}</button>;
  return <aside className="explain"><h3>{t.title}</h3><p>{t[level]}</p>{t.verify && level !== 'advanced' && <p className="soft"><strong>Check it: </strong>{t.verify}</p>}{t.danger && <p style={{ color: 'var(--amber)' }}>{t.danger}</p>}</aside>;
}
export const Tabs = <T extends string>({ tabs, value, onChange, label }: { tabs: [T, string][]; value: T; onChange: (t: T) => void; label: string }) => (
  <div className="tabs" role="tablist" aria-label={label} onKeyDown={(e) => { const i = tabs.findIndex(([k]) => k === value); const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -9; if (n === -9) return; const next = tabs[(n + tabs.length) % tabs.length]!; onChange(next[0]); (e.currentTarget.children[(n + tabs.length) % tabs.length] as HTMLElement).focus(); }}>
    {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} tabIndex={k === value ? 0 : -1} onClick={() => onChange(k)}>{l}</button>)}
  </div>
);
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><p>{children}</p>{action}</div>;
export const A = ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => <a href={to} className={className} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(to); }}>{children}</a>;
export const Ext = ({ href, children }: { href: string; children: ReactNode }) => (/^https?:\/\//.test(href) ? <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> : <span>{children}</span>);
export const when = (iso: string) => { const d = new Date(iso); const s = (Date.now() - d.getTime()) / 1000; return s < 45 ? 'just now' : s < 3600 ? `${Math.max(1, Math.round(s / 60))} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
export const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
export const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
export const kb = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n > 1000 ? `${Math.round(n / 1000)} kB` : `${n} B`);
/** Remembers that work is in progress, so a button cannot be pressed twice. */
export function useBusy(): [boolean, <T>(f: () => Promise<T>) => Promise<T | undefined>] { const [b, set] = useState(false); const live = useRef(true); useEffect(() => { live.current = true; return () => { live.current = false; }; }, []); return [b, async (f) => { set(true); try { return await f(); } finally { if (live.current) set(false); } }]; }
/** A result from before a part was replaced. It stays true for the old design and says nothing about the new one. */
export const Older = ({ to, now, why }: { to: string | null; now?: 'same' | 'changed' | null; why?: string | null | undefined }) => (!to && now === 'changed' ? <span className="tag t-warning" title={`${why ?? 'The design changed and gives another result today.'} Do it again to record the new one.`}><Mark d="warn" />Out of date</span> : to ? <span className="tag t-warning" title={`Recorded before ${to} came into the design`}><Mark d="warn" />Before {to}</span> : null);
/** Says where the numbers in an instrument come from. Every instrument has one. */
export const Source = ({ kind, children }: { kind: 'Calculated' | 'Documented' | 'Simulated' | 'Measured' | 'Recorded' | 'Your design'; children: ReactNode }) => <p className="source small"><strong>{kind}.</strong> {children}</p>;
