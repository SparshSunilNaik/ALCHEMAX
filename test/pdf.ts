/** A small PDF made from words at places, so that a test can draw the tables it needs. Units are points, and y counts from the top. */
export type Word = [x: number, y: number, text: string, size?: number, /** Operators in front of the text, such as a colour, and in front of the whole block, such as a frame. */ paint?: string, frame?: string];
export function pdf(pages: Word[][], title = 'Test sheet'): Buffer {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`); const objs: string[] = []; const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  pages.forEach((words, i) => { const s = words.map(([x, y, t, size = 9, paint, frame]) => { const it = `BT ${paint ? `${paint} ` : ''}/F1 ${size} Tf 1 0 0 1 ${x} ${800 - y} Tm (${esc(t)}) Tj ET`; return paint || frame ? `q ${frame ?? ''} ${it} Q` : it; }).join('\n'); objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 820] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${Buffer.byteLength(s, 'latin1')} >>\nstream\n${s}\nendstream`); });
  objs.push(`<< /Title (${esc(title)}) >>`); let out = '%PDF-1.4\n'; const at: number[] = []; objs.forEach((o, i) => { at.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const start = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${start}\n%%EOF`; return Buffer.from(out, 'latin1');
}
/** Rows of cells at fixed columns. An empty cell stays empty. */
export const grid = (y: number, cols: number[], rows: string[][], step = 16): Word[] => rows.flatMap((r, i) => r.flatMap((t, k) => (t ? [[cols[k]!, y + i * step, t] as Word] : [])));
/** An invented level shifter: two packages, a column group, an absolute maximum next to a recommended range, and a line that contradicts another. */
export const SHEET = (): Buffer => pdf([
  [[50, 40, 'QX77 two-channel level shifter'], [50, 70, 'Pin Functions'], ...grid(90, [50, 120, 190, 260, 330], [['NAME', 'SOIC', 'DFN', 'TYPE', 'DESCRIPTION'], ['GND', '4', '2', 'G', 'Ground'], ['VCC', '8', '6', 'P', 'Supply voltage'], ['A1', '1', '3', 'I/O', 'Input or output of channel 1'], ['OE', '5', '4', 'I', 'Output enable, active high'], ['NC', '2, 3', '-', '', 'No internal connection'], ['XQ', '6', '5', '', '']])],
  [[50, 40, 'Absolute Maximum Ratings'], ...grid(60, [50, 130, 330, 390, 450], [['Symbol', 'Parameter', 'MIN', 'MAX', 'UNIT'], ['VCC', 'Supply voltage', '-0.5', '6.5', 'V'], ['VI', 'Input voltage', '-0.5', '6.5', 'V']]), [50, 160, 'Recommended Operating Conditions'], ...grid(180, [50, 130, 330, 390, 450], [['Symbol', 'Parameter', 'MIN', 'MAX', 'UNIT'], ['VCC', 'Supply voltage', '1.65', '5.5', 'V'], ['VIH', 'High-level input voltage', '2', '', 'V']])],
  [[50, 40, 'Recommended Operating Conditions'], ...grid(60, [50, 130, 330, 390, 450], [['Symbol', 'Parameter', 'MIN', 'MAX', 'UNIT'], ['VCC', 'Supply voltage', '1.65', '3.6', 'V']])],
], 'QX77 level shifter');
