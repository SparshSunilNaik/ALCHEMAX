import { useEffect, useMemo, useRef } from 'react';
import { whoAsked } from '../../core/crew.ts';
import { ENGINEERS, ENGINEER_IDS, type EngineerId, type LabEvent } from '../../core/events.ts';
import { TRAY, type Scene } from '../../core/scene.ts';
import { appState, onEvent } from '../api.ts';
import { place, standing, type View } from '../table/fit.ts';
import type { Cam } from '../table/iso.ts';
import { Director, type Actor, type Point, type Spot, type Stage } from './director.ts';
import { fanOf, homesOf, workSpots } from './places.ts';
import type { Pace } from '../table/layout.ts';
import { sprite, SPRITE_H, SPRITE_W } from './sprites.ts';

/** Jobs whose result is something to read. Their engineer carries a sheet of paper instead of a tool. */
const PAPER = new Set<string>(['component.research', 'proposal.make', 'model.propose', 'invention.draft', 'project.create', 'revision.create', 'look.power', 'look.rules', 'look.pins', 'look.wiring', 'look.sizes', 'look.fit', 'look.parts', 'change.review', 'change.wiring', 'change.electrical', 'change.mechanical', 'change.firmware', 'change.tests']);
const LABELS = 166; const FRAME = 1000 / 24; const STEP = 170;
/** What is written above an engineer, after the name. Empty when there is no job. */
export const caption = (a: Actor): string => (!a.job ? a.news : a.from ? 'on the way' : a.mood === 'wait' ? 'waiting to start' : a.mood === 'success' ? 'finished' : a.mood === 'fail' ? 'this failed' : a.mood === 'cancelled' ? 'stopped' : a.job.by ? `${a.job.title}, for ${whoAsked(a.job.by)}` : a.job.title);
/** Captions of engineers who stand close together are put one above the other. */
function spread(tags: { el: HTMLElement; x: number; y: number }[]): void {
  const put: { l: number; r: number; y: number }[] = []; for (const t of tags.sort((a, b) => b.y - a.y || a.x - b.x)) { const half = 8 + ((t.el.textContent?.length ?? 0) * 7.4) / 2; let up = 0; while (up < 130 && put.some((q) => t.x - half < q.r && t.x + half > q.l && Math.abs(t.y - up - q.y) < 24)) up += 25; put.push({ l: t.x - half, r: t.x + half, y: t.y - up }); const v = up ? `${up}px` : ''; if (t.el.style.marginBottom !== v) t.el.style.marginBottom = v; }
}
/** What the drawing of the invention knows about places. Null in views without a table. */
export interface Ground { scene: Scene; view: View; cam: Cam; t: number; wide: boolean }

/** The six engineers. They stand on parts, on the edge of the panel below, and at the instrument that shows their job. */
export function Crew({ box, ground, scene, project, quiet: focus, pace, part, picked, onPick, replay, onReplayEnd, epoch }: { box: { w: number; h: number }; ground: Ground | null; scene: Scene; project: string; quiet: boolean; pace: Pace; part: string | null; picked: EngineerId | null; onPick: (id: EngineerId) => void; replay: LabEvent[] | null; onReplayEnd: () => void; epoch: string }) {
  const quiet = focus || pace !== 'stroll'; const layer = useRef<HTMLDivElement>(null); const whos = useRef<Partial<Record<EngineerId, HTMLButtonElement>>>({}); const wake = useRef<() => void>(() => {}); const size = box.w < 640 || box.h < 360 ? 1 : box.w < 940 || box.h < 520 || quiet ? 1.5 : 2; const now = useRef({ box, ground, size }); now.current = { box, ground, size };
  const live = useMemo(() => { const s = appState.v!; const d = new Director({ seq: s.seq, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, quiet }); d.adopt(s.active); return d; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useRef(live); live.quiet = quiet; live.reduced = pace === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stage = useMemo<Stage>(() => {
    /** Diagrams are ordinary elements, so their places are read from the page. */
    const from = (sel: string, n: boolean): Point | null => { const host = layer.current?.parentElement; const el = host?.querySelector(sel); if (!host || !el) return null; const [h, r] = [host.getBoundingClientRect(), el.getBoundingClientRect()]; const p = { x: r.left - h.left + r.width * (n ? 0.88 : 0.62), y: r.top - h.top + 2 }; return r.width && p.x > 10 && p.x < h.width - 10 && p.y > 50 && p.y < h.height + 60 ? p : null; };
    /** The controls in the corner are not covered: whoever would stand in front of them stands on top of them. */
    const floor = (x: number, h: number): number => { const host = layer.current?.parentElement; const el = host?.querySelector('.foot'); if (!host || !el) return h; const [a, r] = [host.getBoundingClientRect(), el.getBoundingClientRect()]; return x < r.right - a.left + 26 && x > r.left - a.left - 26 ? r.top - a.top - 2 : h; };
    const at = (s: Spot): Point | null => {
      const { box: b, ground: g } = now.current; const [kind, id, second] = s.split(':') as [string, string, string?];
      if (kind === 'edge') { const span = Math.min(420, b.w * 0.5); const x = b.w - 34 - span + (Number(id) * span) / 5.4; return { x, y: floor(x, b.h) }; }
      if (kind === 'tool') { const host = layer.current?.parentElement; const el = document.querySelector(`[data-tool=${id}]`); if (!host || !el) return null; const [h, r] = [host.getBoundingClientRect(), el.getBoundingClientRect()]; const x = r.left - h.left + r.width / 2; return x > 14 && x < b.w - 14 ? { x, y: floor(x, b.h) } : null; }
      // Nobody stands on the names at the sides of the table.
      const clear = (q: Point): Point | null => (g?.wide && (q.x < LABELS + 28 || q.x > b.w - LABELS - 28) ? null : q);
      if (g) { if (id === TRAY) { const z = g.scene.tray; return z ? place(g.view, g.cam, { x: z.size.l * 0.68, y: 0, z: z.size.h }) : null; } const p = g.scene.parts.find((q) => q.id === id); if (!p) return null; const o = standing(p, second ? 1 : 0).at; return clear(place(g.view, g.cam, { x: o.x + p.apart.x * g.t, y: o.y + p.apart.y * g.t, z: o.z + p.apart.z * g.t })); }
      return from(`[data-spot="${CSS.escape(id)}"]`, !!second);
    };
    return { at, home: (id) => homesOf(id, scene), work: (_, j) => workSpots(j, scene, project), seat: (s) => s.startsWith('edge:') || s.startsWith('tool:') || s === `part:${TRAY}` || (s.startsWith('part:') && !!now.current.ground?.scene.parts.find((p) => p.id === s.split(':')[1])?.tilt) };
  }, [scene, project]);

  useEffect(() => { live.setStage(stage); shown.current.setStage(stage); wake.current(); }, [stage, epoch, live]);
  useEffect(() => { const p = part && scene.parts.find((x) => x.id === part); if (p && shown.current === live) { live.visit(fanOf(p.shape), p.id); wake.current(); } }, [part]); // eslint-disable-line react-hooks/exhaustive-deps
  // The same places can move when the table turns, opens or is resized. The engineers stay on them.
  useEffect(() => { wake.current(); }, [box.w, box.h, ground?.t, ground?.view.x, ground?.view.y, ground?.view.scale, quiet]);
  useEffect(() => onEvent((e) => { live.feed(e); wake.current(); }), [live]);
  // A replay runs in its own director, so it can never be confused with live work or change it.
  useEffect(() => {
    if (!replay) { shown.current = live; wake.current(); return; }
    const d = new Director({ seq: (replay[0]?.seq ?? 1) - 1, reduced: live.reduced }); d.setStage(stage); shown.current = d; const steps = replay.filter((e) => e.type.startsWith('task.')); let i = 0; let wait = 0;
    const t = setInterval(() => { if (i < steps.length) { d.feed(steps[i++]!); wake.current(); } else if (!d.actors.some((a) => a.job || a.queue.length) || ++wait > 60) { clearInterval(t); onReplayEnd(); } }, 900);
    return () => clearInterval(t);
  }, [replay]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0; let timer = 0; let last = performance.now(); let clock = 0;
    const draw = () => {
      const f = Math.floor(clock / STEP); const tags: { el: HTMLElement; x: number; y: number }[] = [];
      for (const a of shown.current.actors) {
        const el = whos.current[a.id]; if (!el) continue; const lively = a.from || a.job || (a.act !== 'none' && a.act !== 'sit'); const frame = shown.current.reduced || !lively ? 0 : f; const sitting = a.act === 'sit' && a.mood === 'idle'; const hop = a.from && !shown.current.reduced ? -Math.sin(a.k * Math.PI) * Math.min(16, Math.abs(a.y - a.from.y) * 0.12) : 0;
        const [x, y] = [Math.round(a.x - (SPRITE_W * now.current.size) / 2), Math.round(a.y - (SPRITE_H - (sitting ? 5 : 2)) * now.current.size + hop)]; el.style.transform = `translate(${x}px,${y}px)`; if (el.dataset.mood !== a.mood) el.dataset.mood = a.mood; const act = a.job ? 'none' : a.act; if (el.dataset.act !== act) el.dataset.act = act; if (el.dataset.spot !== a.spot) el.dataset.spot = a.spot; const real = a.job ? 'job' : a.news ? 'event' : 'pastime'; if (el.dataset.why !== real) el.dataset.why = real;
        const words = caption(a); const text = words && ` ${words}`; const tag = el.lastElementChild as HTMLElement; const says = tag.lastElementChild!; if (says.textContent !== text) { says.textContent = text; /* What can be read above them belongs to the name as well. */ el.setAttribute('aria-label', `${ENGINEERS[a.id].name}${text}, ${ENGINEERS[a.id].job}`); } tag.classList.toggle('on', !!a.job || !!a.news); /* The line at the top says what kind of picture this is, so nothing may cover it. */ const under = !!now.current.ground && y < 74; tag.classList.toggle('low', under); if (words && !under) tags.push({ el: tag, x: a.x, y }); else if (tag.style.marginBottom) tag.style.marginBottom = ''; 
        const pose = { mood: a.mood, frame, face: a.face, blink: !lively && Math.floor(clock / 4000) % 3 === 2, act: a.act, carry: a.job ? (PAPER.has(a.job.kind) ? 'paper' as const : 'tool' as const) : a.news ? 'paper' as const : undefined }; const k = `${pose.mood}${frame % 4}${pose.face}${pose.blink}${pose.act}${pose.carry}`; const c = el.firstElementChild as HTMLCanvasElement; if (c.dataset.k !== k) { c.dataset.k = k; const g = c.getContext('2d')!; g.clearRect(0, 0, SPRITE_W, SPRITE_H); g.drawImage(sprite(a.id, pose), 0, 0); }
      }
      spread(tags);
    };
    const loop = (t: number) => { raf = 0; if (document.hidden) return; const dt = Math.min(120, t - last); if (dt >= FRAME - 2) { last = t; clock += dt; shown.current.step(dt); draw(); } plan(); };
    // Frames are asked for only while something moves. At rest a single timer waits for the next idle moment.
    const plan = () => { clearTimeout(timer); if (raf) return; if (shown.current.moving) raf = requestAnimationFrame(loop); else { const r = shown.current.rest; if (r < Infinity) timer = window.setTimeout(() => { shown.current.step(r); last = performance.now(); draw(); plan(); }, r + 20); } };
    wake.current = () => { if (!raf) last = performance.now(); shown.current.step(0); draw(); plan(); };
    wake.current(); const vis = () => { if (!document.hidden) { raf = 0; wake.current(); } }; document.addEventListener('visibilitychange', vis);
    const host = layer.current!.parentElement!; const scroll = () => { shown.current.step(0); draw(); }; host.addEventListener('scroll', scroll, true);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); document.removeEventListener('visibilitychange', vis); host.removeEventListener('scroll', scroll, true); wake.current = () => {}; };
  }, [size]);
  return <div ref={layer} className="crew" role="group" aria-label="Engineers" data-replay={replay ? '1' : undefined}>{ENGINEER_IDS.map((id) => <button key={id} ref={(el) => { if (el) whos.current[id] = el; }} className="who" data-engineer={id} data-mood="idle" aria-label={`${ENGINEERS[id].name}, ${ENGINEERS[id].job}`} aria-pressed={picked === id} onClick={() => onPick(id)} style={{ width: SPRITE_W * size, height: SPRITE_H * size }}><canvas className="px" width={SPRITE_W} height={SPRITE_H} style={{ width: SPRITE_W * size, height: SPRITE_H * size }} aria-hidden="true" /><span aria-hidden="true"><b className="pix" style={{ color: ENGINEERS[id].color }}>{ENGINEERS[id].name}</b><i /></span></button>)}</div>;
}
