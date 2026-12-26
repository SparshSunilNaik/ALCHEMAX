import { useMemo } from 'react';
import { emptyDoc } from '../../core/project.ts';
import { buildScene, type ScenePart } from '../../core/scene.ts';
import { catalog, useBox } from '../api.ts';
import { PartArt } from '../table/Art.tsx';
import { partCorners } from '../table/fit.ts';
import { camera, project } from '../table/iso.ts';

/** One part, drawn the way the Invention Table draws it. A dashed outline means that nobody knows its size. */
export function PartPic({ id, width = 150 }: { id: string | null; width?: number }) {
  const cat = useBox(catalog); const cam = useMemo(() => camera(38), []); const p = useMemo<ScenePart | null>(() => {
    const spec = cat?.parts.find((x) => x.id === id); if (!spec) return null; const d = emptyDoc('x'); d.parts = [{ ref: 'X1', name: spec.name, role: '', componentId: spec.id, qty: 1, currentBasis: 'unknown', costBasis: 'unknown', basis: 'user', status: 'accepted', x: 0, y: 0 }]; return buildScene(d, (i) => cat?.parts.find((x) => x.id === i)).parts.map((x) => ({ ...x, id: '' }))[0] ?? null;
  }, [cat, id]);
  if (!p) return <span className="part-pic" style={{ width }} />; const q = partCorners(p, 0).map((c) => project(cam, c)); const [x, y, X, Y] = [Math.min(...q.map((c) => c.x)), Math.min(...q.map((c) => c.y)), Math.max(...q.map((c) => c.x)), Math.max(...q.map((c) => c.y))]; const m = Math.max(X - x, Y - y) * 0.04;
  return <svg className="part-pic" width={width} height={width * 0.7} viewBox={`${x - m} ${y - m} ${X - x + 2 * m} ${Y - y + 2 * m}`} aria-hidden="true"><PartArt p={p} cam={cam} /></svg>;
}
