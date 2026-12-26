import { useEffect, useRef, useState } from 'react';

interface Mesh { data: Float32Array; n: number; min: number[]; max: number[] }
/** Reads the very STL file that was exported, so the preview cannot differ from what you would print. */
export function parseStl(b: ArrayBuffer): Mesh {
  const v = new DataView(b); const n = b.byteLength >= 84 ? v.getUint32(80, true) : 0; if (!n || b.byteLength !== 84 + n * 50) throw new Error('This is not a readable STL file'); const data = new Float32Array(n * 18); const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) { const o = 84 + i * 50; const nx = [0, 4, 8].map((k) => v.getFloat32(o + k, true)); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const x = v.getFloat32(o + 12 + j * 12 + k * 4, true); data[i * 18 + j * 6 + k] = x; data[i * 18 + j * 6 + 3 + k] = nx[k]!; if (x < min[k]!) min[k] = x; if (x > max[k]!) max[k] = x; } }
  return { data, n: n * 3, min, max };
}
const VS = 'attribute vec3 p;attribute vec3 n;uniform mat4 m;uniform mat3 r;uniform vec3 o;varying vec3 c;void main(){gl_Position=m*vec4(p+o,1.);c=r*n;}';
const FS = 'precision mediump float;varying vec3 c;uniform vec3 k;void main(){vec3 n=normalize(c);float a=.34+.52*max(0.,dot(n,normalize(vec3(-.35,.75,.7))))+.2*max(0.,dot(n,normalize(vec3(.8,-.1,.35))));gl_FragColor=vec4(k*a,1.);}';
/** The lid is exported the way it prints, upside down. This turns it over around the y axis for the assembled view. */
const flip = (m: Mesh): Mesh => { const data = m.data.map((x, i) => (i % 3 === 1 ? x : -x)); return { data, n: m.n, min: [-m.max[0]!, m.min[1]!, -m.max[2]!], max: [-m.min[0]!, m.max[1]!, -m.min[2]!] }; };
export function Model({ base, lid, lidT }: { base: string; lid: string; lidT: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const [msg, setMsg] = useState<string | null>('Loading the model...'); const [gap, setGap] = useState(true); const view = useRef({ a: -0.65, e: 0.55, z: 1.35 }); const draw = useRef<() => void>(() => {}); const split = useRef(gap); split.current = gap;
  useEffect(() => {
    let on = true; let gl: WebGLRenderingContext | null = null; setMsg('Loading the model...');
    Promise.all([base, lid].map((id) => fetch(`/api/artifacts/${id}`).then(async (r) => { if (!r.ok) throw new Error('A newer model exists. Build it again to see it.'); return parseStl(await r.arrayBuffer()); }))).then(([b, raw]) => {
      if (!on || !b || !raw) return; const l = flip(raw); const c = ref.current!; gl = c.getContext('webgl', { antialias: true }); if (!gl) throw new Error('This browser cannot show 3D. The exported files are fine.'); const G = gl;
      const pr = G.createProgram()!; for (const [t, s] of [[G.VERTEX_SHADER, VS], [G.FRAGMENT_SHADER, FS]] as const) { const h = G.createShader(t)!; G.shaderSource(h, s); G.compileShader(h); G.attachShader(pr, h); } G.linkProgram(pr); G.useProgram(pr); G.enable(G.DEPTH_TEST); G.clearColor(0.055, 0.067, 0.098, 1);
      const buf = [b, l].map((m) => { const x = G.createBuffer()!; G.bindBuffer(G.ARRAY_BUFFER, x); G.bufferData(G.ARRAY_BUFFER, m.data, G.STATIC_DRAW); return x; }); const P = G.getAttribLocation(pr, 'p'); const N = G.getAttribLocation(pr, 'n'); G.enableVertexAttribArray(P); G.enableVertexAttribArray(N); const U = (s: string) => G.getUniformLocation(pr, s);
      const mid = [0, 1].map((k) => (b.min[k]! + b.max[k]!) / 2); const H = b.max[2]! - b.min[2]!; const R = Math.hypot(b.max[0]! - b.min[0]!, b.max[1]! - b.min[1]!, H) / 2;
      draw.current = () => {
        const dpr = Math.min(2, devicePixelRatio); const w = Math.round(c.clientWidth * dpr); const h = Math.round(c.clientHeight * dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } G.viewport(0, 0, w, h); G.clear(G.COLOR_BUFFER_BIT | G.DEPTH_BUFFER_BIT);
        const { a, e, z } = view.current; const ca = Math.cos(a); const sa = Math.sin(a); const ce = Math.cos(e); const se = Math.sin(e); 
        const X = [ca, sa, 0]; const Y = [-sa * se, ca * se, ce]; const Z = [sa * ce, -ca * ce, se]; const lift = split.current ? H * 0.55 : 0; const s = z / (R * (split.current ? 1.35 : 1.12)); const kx = w > h ? (s * h) / w : s; const ky = w > h ? s : (s * w) / h; const d = 0.2 / R;
        G.uniformMatrix4fv(U('m'), false, [X[0]! * kx, Y[0]! * ky, -Z[0]! * d, 0, X[1]! * kx, Y[1]! * ky, -Z[1]! * d, 0, X[2]! * kx, Y[2]! * ky, -Z[2]! * d, 0, 0, 0, 0, 1]); G.uniformMatrix3fv(U('r'), false, [X[0]!, Y[0]!, Z[0]!, X[1]!, Y[1]!, Z[1]!, X[2]!, Y[2]!, Z[2]!]);
        [b, l].forEach((m, i) => { const lidMid = [0, 1].map((k) => (l.min[k]! + l.max[k]!) / 2); const o = i ? [-lidMid[0]!, -lidMid[1]!, H / 2 + lidT + lift / 2] : [-mid[0]!, -mid[1]!, -b.min[2]! - H / 2 - lift / 2]; G.uniform3fv(U('o'), o); G.uniform3fv(U('k'), i ? [0.55, 0.84, 0.9] : [0.96, 0.62, 0.42]); G.bindBuffer(G.ARRAY_BUFFER, buf[i]!); G.vertexAttribPointer(P, 3, G.FLOAT, false, 24, 0); G.vertexAttribPointer(N, 3, G.FLOAT, false, 24, 12); G.drawArrays(G.TRIANGLES, 0, m.n); });
      };
      draw.current(); setMsg(null);
    }).catch((e: Error) => { if (on) setMsg(e.message); });
    const o = new ResizeObserver(() => draw.current()); o.observe(ref.current!); return () => { on = false; draw.current = () => {}; o.disconnect(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); };
  }, [base, lid, lidT]);
  useEffect(() => { draw.current(); }, [gap]);
  const turn = (da: number, de: number, dz = 1) => { const v = view.current; v.a += da; v.e = Math.max(-1.5, Math.min(1.5, v.e + de)); v.z = Math.max(0.5, Math.min(5, v.z * dz)); draw.current(); };
  return <figure><div style={{ position: 'relative' }}><canvas key={base + lid} ref={ref} tabIndex={0} role="img" aria-label="3D preview of the exported base and lid. Arrow keys turn it, plus and minus zoom." style={{ width: '100%', height: 420, display: 'block', touchAction: 'pan-y', cursor: 'grab', background: '#0e1119' }} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={(e) => { if (e.buttons) turn(e.movementX * 0.01, e.movementY * 0.01); }} onKeyDown={(e) => { const k: Record<string, [number, number, number?]> = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12], '+': [0, 0, 1.15], '=': [0, 0, 1.15], '-': [0, 0, 0.87] }; const m = k[e.key]; if (m) { e.preventDefault(); turn(...(m as [number, number, number])); } }} />{msg && <p className="soft" role="status" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{msg}</p>}</div><figcaption className="row small" style={{ padding: '9px 14px' }}><span className="grow soft">Drag to turn. Orange is the base, blue is the lid.</span><button className="btn sm" aria-label="Zoom in" onClick={() => turn(0, 0, 1.2)}>Closer</button><button className="btn sm" aria-label="Zoom out" onClick={() => turn(0, 0, 0.83)}>Further</button><button className="btn sm" aria-pressed={gap} onClick={() => setGap(!gap)}>{gap ? 'Close the lid' : 'Lift the lid'}</button></figcaption></figure>;
}
