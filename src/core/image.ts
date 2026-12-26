// Reads finished firmware files byte by byte. A build tool saying "done" is not evidence; a file with the right structure is.
export interface Board { id: string; name: string; chip: 'RP2040' | 'RP2350'; flash: number; ram: number; family: number }
/** Boards ALCHEMAX can build a complete image for, by catalogue part. */
export const PICO_BOARDS: Record<string, Board> = {
  'raspberry-pi-pico': { id: 'pico', name: 'Raspberry Pi Pico', chip: 'RP2040', flash: 2 * 1024 * 1024, ram: 264 * 1024, family: 0xe48bff56 },
  'raspberry-pi-pico-w': { id: 'pico_w', name: 'Raspberry Pi Pico W', chip: 'RP2040', flash: 2 * 1024 * 1024, ram: 264 * 1024, family: 0xe48bff56 },
  'raspberry-pi-pico-2': { id: 'pico2', name: 'Raspberry Pi Pico 2', chip: 'RP2350', flash: 4 * 1024 * 1024, ram: 520 * 1024, family: 0xe48bff59 },
};
const FLASH = 0x10000000; const RAM = 0x20000000; const ABSOLUTE = 0xe48bff57;
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

export interface Elf { entry: number; flashBytes: number; ramBytes: number; flashEnd: number; problems: string[] }
/** Sizes and addresses from the program headers of a 32-bit ARM executable. */
export function readElf(b: Uint8Array): Elf {
  const bad = (m: string): Elf => ({ entry: 0, flashBytes: 0, ramBytes: 0, flashEnd: 0, problems: [m] }); const v = view(b);
  if (b.length < 52 || v.getUint32(0) !== 0x7f454c46) return bad('The linked file is not an ELF file'); if (b[4] !== 1 || b[5] !== 1) return bad('The linked file is not 32-bit little-endian');
  const problems: string[] = []; if (v.getUint16(16, true) !== 2) problems.push('The linked file is an object, not an executable'); if (v.getUint16(18, true) !== 40) problems.push('The linked file is not for ARM');
  const entry = v.getUint32(24, true); const off = v.getUint32(28, true); const size = v.getUint16(42, true); const n = v.getUint16(44, true); let flashBytes = 0; let ramBytes = 0; let flashEnd = 0;
  if (!n || off + n * size > b.length) return bad('The linked file has no readable program headers');
  for (let i = 0; i < n; i++) { const p = off + i * size; if (v.getUint32(p, true) !== 1) continue; const phys = v.getUint32(p + 12, true); const virt = v.getUint32(p + 8, true); const inFile = v.getUint32(p + 16, true); const inMem = v.getUint32(p + 20, true); if (inFile && phys >= FLASH && phys < RAM) { flashBytes += inFile; flashEnd = Math.max(flashEnd, phys + inFile); } if (virt >= RAM && virt < 0x30000000) ramBytes += inMem; }
  if (!flashBytes) problems.push('Nothing in the linked file would go into flash'); if (entry < FLASH || entry >= RAM) problems.push('The entry point is not in flash');
  return { entry, flashBytes, ramBytes, flashEnd, problems };
}

export interface Uf2 { blocks: number; families: number[]; start: number; data: Uint8Array; problems: string[] }
/** Checks every block of a UF2 file and joins what would be written to flash. */
export function readUf2(b: Uint8Array): Uf2 {
  const problems: string[] = []; const v = view(b); const families = new Set<number>(); const parts = new Map<number, Uint8Array>(); if (!b.length || b.length % 512) return { blocks: 0, families: [], start: 0, data: new Uint8Array(), problems: ['The UF2 file does not consist of whole blocks'] };
  const n = b.length / 512; let count = 0; let next = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 512; if (v.getUint32(o, true) !== 0x0a324655 || v.getUint32(o + 4, true) !== 0x9e5d5157 || v.getUint32(o + 508, true) !== 0x0ab16f30) { problems.push(`Block ${i} of the UF2 file has the wrong markers`); break; }
    const flags = v.getUint32(o + 8, true); const at = v.getUint32(o + 12, true); const len = v.getUint32(o + 16, true); const no = v.getUint32(o + 20, true); const total = v.getUint32(o + 24, true); const fam = flags & 0x2000 ? v.getUint32(o + 28, true) : 0; families.add(fam);
    if (len !== 256) { problems.push(`Block ${i} does not carry 256 bytes`); break; } if (no === 0) { count = total; next = 0; } if (no !== next || total !== count) { problems.push(`Block ${i} is out of order`); break; } next++;
    // Pico 2 images start with one block outside the program. It works around a published chip erratum (RP2350-E10).
    if (fam === ABSOLUTE) continue; if (parts.has(at)) problems.push(`Address 0x${at.toString(16)} is written twice`); parts.set(at, b.subarray(o + 32, o + 288));
  }
  if (next !== count && !problems.length) problems.push('The UF2 file ends early');
  const at = [...parts.keys()].sort((x, y) => x - y); const start = at[0] ?? 0; const data = new Uint8Array(at.length ? at.at(-1)! + 256 - start : 0); for (const a of at) data.set(parts.get(a)!, a - start); return { blocks: n, families: [...families], start, data, problems };
}
/** The checksum the RP2040 boot ROM demands over the first 252 bytes of flash. */
export function bootCrc(b: Uint8Array): number { let c = 0xffffffff; for (const x of b) { c ^= x << 24; for (let i = 0; i < 8; i++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1; } return c >>> 0; }

export interface ImageReport { ok: boolean; problems: string[]; board: string; chip: string; flashBytes: number; flashLimit: number; ramBytes: number; ramLimit: number; entry: string; stack: string; reset: string; uf2Blocks: number; family: string }
const hex = (n: number) => `0x${(n >>> 0).toString(16).padStart(8, '0')}`;
/** Everything that can be said about an image without a board: target, size, start addresses, checksum, and that all files agree. */
export function inspectImage(board: Board, f: { elf: Uint8Array; bin: Uint8Array; uf2: Uint8Array }): ImageReport {
  const e = readElf(f.elf); const u = readUf2(f.uf2); const problems = [...e.problems, ...u.problems]; const want = u.families.filter((x) => x !== ABSOLUTE);
  if (want.length !== 1 || want[0] !== board.family) problems.push(`The UF2 file is not marked for ${board.chip}`); if (u.start !== FLASH) problems.push('The image does not start at the beginning of flash');
  if (e.flashEnd - FLASH > board.flash) problems.push(`The program needs more flash than ${board.name} has`); if (e.ramBytes > board.ram) problems.push(`The program needs more memory than ${board.name} has`);
  if (!f.bin.length || f.bin.length > u.data.length || f.bin.some((x, i) => x !== u.data[i])) problems.push('The BIN and UF2 files do not contain the same program');
  const v = view(f.bin); const table = board.chip === 'RP2040' ? 256 : 0; const enough = f.bin.length >= table + 8; const stack = enough ? v.getUint32(table, true) : 0; const reset = enough ? v.getUint32(table + 4, true) : 0;
  if (stack <= RAM || stack > RAM + board.ram || stack % 4) problems.push('The first stack address is not in memory'); if (reset < FLASH || reset >= FLASH + f.bin.length || !(reset & 1)) problems.push('The start address is not Thumb code in flash');
  if (board.chip === 'RP2040') { if (f.bin.length < 256 || bootCrc(f.bin.subarray(0, 252)) !== v.getUint32(252, true)) problems.push('The boot stage has a wrong checksum, so the chip would refuse it'); }
  // The RP2350 looks for a marked block in the first 4 KB instead.
  else { let seen = false; for (let i = 0; i + 4 <= Math.min(4096, f.bin.length); i += 4) if (v.getUint32(i, true) === 0xffffded3) { seen = true; break; } if (!seen) problems.push('The image has no start block, so the chip would refuse it'); }
  return { ok: !problems.length, problems, board: board.name, chip: board.chip, flashBytes: f.bin.length, flashLimit: board.flash, ramBytes: e.ramBytes, ramLimit: board.ram, entry: hex(e.entry), stack: hex(stack), reset: hex(reset), uf2Blocks: u.blocks, family: hex(want[0] ?? 0) };
}
