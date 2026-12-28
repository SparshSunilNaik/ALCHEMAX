// Writes a KiCad 8 schematic from the connection graph. Every pin becomes a labelled stub, so nets match the graph exactly.
import type { ProjectDoc } from './project.ts';
import { buildNets, key, pinsOf, type Lookup } from './wiring.ts';

const q = (s: string) => `"${s.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replace(/[\u0000-\u001f\u007f]+/g, ' ')}"`;
const mm = (n: number) => String(Number(n.toFixed(2)));
/** Stable UUID from text, so regenerating an unchanged design gives an identical file. */
export function stableUuid(text: string): string {
  let h = [0x811c9dc5, 0x01000193, 0xdeadbeef, 0x9e3779b9];
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h = h.map((x, k) => Math.imul(x ^ (c + k * 131), 0x01000193 + k * 2) >>> 0); }
  const s = h.map((x) => x.toString(16).padStart(8, '0')).join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-a${s.slice(17, 20)}-${s.slice(20, 32)}`;
}

export function kicadSchematic(doc: ProjectDoc, lookup: Lookup): string {
  const nets = buildNets(doc, lookup); const netAt = new Map<string, string>();
  for (const n of nets) for (const p of n.pins) netAt.set(key(p), n.name);
  const root = stableUuid(`root:${doc.name}`);
  const libs: string[] = []; const body: string[] = [];
  let col = 0, y = 40, tall = 0;
  for (const part of doc.parts) {
    const spec = lookup(part.componentId);
    // Pins from the documentation, plus any connected pin the documentation does not list.
    const names = [...new Set([...pinsOf(part, lookup).pins.map((p) => p.name), ...[...netAt.keys()].filter((k) => k.startsWith(`${part.ref}.`)).map((k) => k.slice(part.ref.length + 1))])];
    if (!names.length) names.push('1');
    const info = new Map(pinsOf(part, lookup).pins.map((p) => [p.name, p]));
    const type = (n: string) => { const p = info.get(n); return !p ? 'unspecified' : p.role === 'power-in' ? 'power_in' : p.role === 'power-out' ? 'power_out' : p.role === 'ground' ? 'power_in' : p.role === 'passive' ? 'passive' : p.role === 'nc' ? 'no_connect' : p.dir === 'in' ? 'input' : p.dir === 'out' ? 'output' : 'bidirectional'; };
    const half = Math.ceil(names.length / 2); const H = (half + 1) * 2.54; const W = 25.4; const lib = `ALCHEMAX:${part.ref}`;
    const at = (i: number) => { const left = i < half; return { left, px: left ? -(W / 2 + 5.08) : W / 2 + 5.08, py: H / 2 - ((left ? i : i - half) + 1) * 2.54 }; };
    const prop = (n: string, v: string, px: number, py: number, hide = false) => `(property ${q(n)} ${q(v)} (at ${mm(px)} ${mm(py)} 0) (effects (font (size 1.27 1.27))${hide ? ' (hide yes)' : ''}))`;
    libs.push(`(symbol ${q(lib)} (pin_names (offset 1.016)) (exclude_from_sim no) (in_bom yes) (on_board yes)
      ${prop('Reference', part.ref.replace(/\d+$/, ''), 0, H / 2 + 1.27)} ${prop('Value', part.name, 0, -H / 2 - 1.27)} ${prop('Footprint', '', 0, 0, true)} ${prop('Datasheet', spec?.datasheetUrl ?? '', 0, 0, true)} ${prop('Description', spec?.summary ?? '', 0, 0, true)}
      (symbol ${q(`${part.ref}_0_1`)} (rectangle (start ${mm(-W / 2)} ${mm(H / 2)}) (end ${mm(W / 2)} ${mm(-H / 2)}) (stroke (width 0.254) (type default)) (fill (type background))))
      (symbol ${q(`${part.ref}_1_1`)} ${names.map((n, i) => { const a = at(i); return `(pin ${type(n)} line (at ${mm(a.px)} ${mm(a.py)} ${a.left ? 0 : 180}) (length 5.08) (name ${q(n)} (effects (font (size 1.27 1.27)))) (number ${q(String(i + 1))} (effects (font (size 1.27 1.27)))))`; }).join('\n        ')}))`);
    const x = 63.5 + col * 88.9; const cy = Math.ceil((y + H / 2) / 2.54) * 2.54;
    body.push(`(symbol (lib_id ${q(lib)}) (at ${mm(x)} ${mm(cy)} 0) (unit 1) (exclude_from_sim no) (in_bom yes) (on_board yes) (dnp no) (uuid ${q(stableUuid(`sym:${part.ref}`))})
      ${prop('Reference', part.ref, x, cy - H / 2 - 1.27)} ${prop('Value', part.name, x, cy + H / 2 + 1.27)} ${prop('Footprint', '', x, cy, true)} ${prop('Datasheet', spec?.datasheetUrl ?? '', x, cy, true)} ${prop('Description', '', x, cy, true)}
      ${names.map((_, i) => `(pin ${q(String(i + 1))} (uuid ${q(stableUuid(`pin:${part.ref}:${i}`))}))`).join(' ')}
      (instances (project ${q(fileName(doc.name))} (path ${q(`/${root}`)} (reference ${q(part.ref)}) (unit 1)))))`);
    names.forEach((n, i) => {
      const a = at(i); const X = x + a.px; const Y = cy - a.py; const net = netAt.get(`${part.ref}.${n}`);
      if (net) body.push(`(global_label ${q(net)} (shape bidirectional) (at ${mm(X)} ${mm(Y)} ${a.left ? 180 : 0}) (effects (font (size 1.27 1.27)) (justify ${a.left ? 'right' : 'left'})) (uuid ${q(stableUuid(`lab:${part.ref}:${n}`))}))`);
      else if (info.get(n)?.role !== 'nc') body.push(`(no_connect (at ${mm(X)} ${mm(Y)}) (uuid ${q(stableUuid(`nc:${part.ref}:${n}`))}))`);
    });
    tall = Math.max(tall, H); col++;
    if (col === 4) { col = 0; y += tall + 20; tall = 0; }
  }
  return `(kicad_sch (version 20231120) (generator "alchemax") (generator_version "0.9")
  (uuid ${q(root)}) (paper "A2")
  (title_block (title ${q(doc.name)}) (comment 1 "Generated from the ALCHEMAX connection graph. Not reviewed."))
  (lib_symbols
    ${libs.join('\n    ')})
  ${body.join('\n  ')}
  (sheet_instances (path "/" (page "1"))))
`;
}
export const fileName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'project';

/** Legacy-compatible netlist, readable by KiCad's netlist importer. */
export function kicadNetlist(doc: ProjectDoc, lookup: Lookup): string {
  const comps = doc.parts.map((p) => `(comp (ref ${q(p.ref)}) (value ${q(p.name)}))`).join('\n    ');
  const nets = buildNets(doc, lookup).map((n, i) => `(net (code ${q(String(i + 1))}) (name ${q(n.name)})\n      ${n.pins.map((p) => `(node (ref ${q(p.ref)}) (pin ${q(p.pin)}))`).join(' ')})`).join('\n    ');
  return `(export (version "E")\n  (design (source ${q(doc.name)}) (tool "ALCHEMAX"))\n  (components\n    ${comps})\n  (nets\n    ${nets}))\n`;
}

/** Minimal s-expression reader, used to check structure and to read board files the user imports. */
export type Sexp = string | Sexp[];
export function parseSexp(text: string, maxDepth = 64): Sexp {
  let i = 0; const n = text.length;
  const ws = () => { while (i < n && /\s/.test(text[i]!)) i++; };
  const read = (d: number): Sexp => {
    if (d > maxDepth) throw new Error('nested too deeply');
    ws();
    if (i >= n) throw new Error('unexpected end of file');
    if (text[i] === '(') { i++; const out: Sexp[] = []; for (;;) { ws(); if (i >= n) throw new Error('missing )'); if (text[i] === ')') { i++; return out; } out.push(read(d + 1)); } }
    if (text[i] === ')') throw new Error('unexpected )');
    if (text[i] === '"') { i++; let s = ''; while (i < n && text[i] !== '"') { if (text[i] === '\\') i++; s += text[i++] ?? ''; } if (i >= n) throw new Error('unterminated string'); i++; return s; }
    const st = i; while (i < n && !/[\s()"]/.test(text[i]!)) i++; return text.slice(st, i);
  };
  const r = read(0); ws();
  if (i < n) throw new Error('extra text after the end');
  return r;
}
