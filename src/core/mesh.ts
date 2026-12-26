// Measures a printable mesh, so that a file from another program can be compared with our own numbers.
export interface MeshReport { triangles: number; sizeMm: [number, number, number]; volumeMm3: number; openEdges: number; problems: string[] }
export function inspectStl(b: Uint8Array): MeshReport {
  const none = (m: string): MeshReport => ({ triangles: 0, sizeMm: [0, 0, 0], volumeMm3: 0, openEdges: 0, problems: [m] }); if (b.length < 84) return none('The model file is empty or cut off');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); const n = v.getUint32(80, true); if (!n) return none('The model has no surface'); if (b.length !== 84 + n * 50) return none('The model file is not a complete binary STL');
  const lo = [Infinity, Infinity, Infinity]; const hi = [-Infinity, -Infinity, -Infinity]; const edges = new Map<string, number>(); let vol = 0;
  for (let i = 0; i < n; i++) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((a) => v.getFloat32(84 + i * 50 + 12 + k * 12 + a * 4, true))); if (p.flat().some((x) => !Number.isFinite(x))) return none('The model contains a point that is not a number');
    for (const q of p) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, q[a]!); hi[a] = Math.max(hi[a]!, q[a]!); }
    const [a, c, d] = p as [number[], number[], number[]]; vol += (a[0]! * (c[1]! * d[2]! - c[2]! * d[1]!) - a[1]! * (c[0]! * d[2]! - c[2]! * d[0]!) + a[2]! * (c[0]! * d[1]! - c[1]! * d[0]!)) / 6;
    // In a closed surface every edge is walked once in each direction.
    const name = p.map((q) => q.map((x) => (Math.round(x * 1e4) || 0).toString(36)).join()); for (let k = 0; k < 3; k++) { const [s, t] = [name[k]!, name[(k + 1) % 3]!]; if (s === t) continue; const up = s < t; const key = up ? `${s}|${t}` : `${t}|${s}`; edges.set(key, (edges.get(key) ?? 0) + (up ? 1 : -1)); }
  }
  let openEdges = 0; for (const x of edges.values()) if (x) openEdges++;
  return { triangles: n, sizeMm: [0, 1, 2].map((a) => Math.round((hi[a]! - lo[a]!) * 1000) / 1000) as [number, number, number], volumeMm3: Math.round(vol * 100) / 100, openEdges, problems: openEdges ? [`${openEdges} edges of the surface are open`] : vol <= 0 ? ['The surface encloses no volume'] : [] };
}
