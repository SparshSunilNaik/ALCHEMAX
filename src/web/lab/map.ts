// Geometry of the facility in virtual pixels. One virtual pixel is one art pixel.
import type { RoomId } from '../../core/events.ts';

export const W = 730; export const H = 336;
export const ROOM_W = 164; export const ROOM_H = 108; const WALL = 6; const LEFT = 12; export const LIFT_W = 32;
export const FLOOR_Y = [178, 296] as const; // y of the walking line on the upper and lower storey
export const LIFT_X = LEFT + 2 * (ROOM_W + WALL) + LIFT_W / 2 - 3;

export interface Room { id: RoomId; col: number; storey: 0 | 1; x: number; y: number; stations: number[] }
const col = (c: number) => (c < 2 ? LEFT + c * (ROOM_W + WALL) : LEFT + c * (ROOM_W + WALL) + LIFT_W);
const room = (id: RoomId, c: number, storey: 0 | 1, stations: number[]): Room => ({ id, col: c, storey, x: col(c), y: FLOOR_Y[storey] - ROOM_H + 8, stations });
/** Station offsets are where an engineer stands to use the equipment. */
export const LAYOUT: Record<RoomId, Room> = {
  archive: room('archive', 0, 0, [96, 44, 128]),
  intelligence: room('intelligence', 1, 0, [84, 40, 126]),
  simulation: room('simulation', 2, 0, [70, 118, 34]),
  vault: room('vault', 3, 0, [80, 38, 124]),
  electronics: room('electronics', 0, 1, [62, 116, 30]),
  embedded: room('embedded', 1, 1, [74, 122, 32]),
  fabrication: room('fabrication', 2, 1, [92, 40, 132]),
  robotics: room('robotics', 3, 1, [60, 112, 136]),
};
export const roomAt = (x: number, storey: number) => Object.values(LAYOUT).find((r) => r.storey === storey && x >= r.x && x <= r.x + ROOM_W);
