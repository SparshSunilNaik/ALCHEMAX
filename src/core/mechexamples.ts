// Two made-up mechanical designs. Every size in them is invented for the example: nothing was measured, and no real product is described.
import { emptyDoc, type ProjectDoc } from './project.ts';
import { applyMech, type Body, type MechOp } from './mech.ts';

const run = (d: ProjectDoc, ops: MechOp[]) => { ops.forEach((o, i) => applyMech(d, o, 'user', `x${i}`)); return d; };
const body = (d: ProjectDoc, id: string) => d.mechanical.bodies.find((b) => b.id === id) as Body;
/** A small box for a controller board and a display. Fictional. */
export function sensorBox(): ProjectDoc {
  const d = emptyDoc('Example: sensor box (fictional)', 'A made-up enclosure for a controller board and a small display. Nobody built or measured it.');
  run(d, [{ do: 'limit.set', maxL: 120, minClear: 2 }, { do: 'body.add', id: 'board', name: 'Controller board', size: { l: 60, w: 40, h: 14 }, basis: 'user', at: { x: 4, y: 6, z: 0 } }, { do: 'body.add', id: 'display', name: 'Small display', size: { l: 30, w: 4, h: 16 }, basis: 'assumption' }, { do: 'case.start', l: 90, w: 56, h: 30 }]);
  Object.assign(body(d, 'board'), { holes: [{ x: 3, y: 3 }, { x: 57, y: 3 }, { x: 3, y: 37 }, { x: 57, y: 37 }], holeD: 2.2, holesBasis: 'user', order: 1, connectors: [{ id: 'usb', name: 'USB port', face: 'left', along: 20, up: 4, w: 9, h: 4, clear: 4, basis: 'user' }] }); body(d, 'display').order = 2;
  return run(d, [{ do: 'mount.add', id: 'board', standoff: 5, postD: 6 }, { do: 'opening.for', id: 'board', connector: 'usb', margin: 1 }, { do: 'body.face', id: 'display', side: 'front' }, { do: 'vents.set', sides: ['back'], count: 6, slotW: 2, slotH: 14, pitch: 5 }, { do: 'style.set', style: 'removable-lid' }]);
}
/** A flat portable housing in the style of a cyberdeck, with a screwed lid, round corners and slots on both sides. Fictional, and not the owner's Cyberdeck. */
export function portableDeck(): ProjectDoc {
  const d = emptyDoc('Example: portable deck housing (fictional)', 'A made-up portable housing for a single-board computer, a display and a keyboard module. Nobody built or measured it.');
  run(d, [{ do: 'limit.set', maxL: 250, maxH: 60 }, { do: 'style.set', style: 'cyberdeck' }, { do: 'body.add', id: 'sbc', name: 'Single-board computer', size: { l: 85, w: 56, h: 17 }, basis: 'assumption', at: { x: 12, y: 80, z: 0 } }, { do: 'body.add', id: 'keys', name: 'Keyboard module', size: { l: 180, w: 60, h: 12 }, basis: 'assumption', at: { x: 25, y: 10, z: 0 } }, { do: 'body.add', id: 'screen', name: 'Display panel', size: { l: 120, w: 70, h: 8 }, basis: 'assumption', at: { x: 105, y: 78, z: 0 } }, { do: 'case.start', l: 232, w: 156, h: 34 }]);
  Object.assign(body(d, 'sbc'), { holes: [{ x: 3.5, y: 3.5 }, { x: 61.5, y: 3.5 }, { x: 3.5, y: 52.5 }, { x: 61.5, y: 52.5 }], holeD: 2.5, holesBasis: 'assumption', connectors: [{ id: 'power', name: 'Power input', face: 'back', along: 11, up: 3, w: 9, h: 3.5, clear: 6, basis: 'assumption' }] });
  return run(d, [{ do: 'lid.set', kind: 'screws' }, { do: 'corner.set', r: 3 }, { do: 'mount.add', id: 'sbc', standoff: 4, postD: 6 }, { do: 'body.move', id: 'sbc', to: { y: 156 - 56 } }, { do: 'mount.remove', id: 'sbc' }, { do: 'mount.add', id: 'sbc', standoff: 4, postD: 6 }, { do: 'opening.for', id: 'sbc', connector: 'power', margin: 1 }, { do: 'vents.set', sides: ['left', 'right'], count: 8, slotW: 2, slotH: 16, pitch: 5 }]);
}
