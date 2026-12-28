// Listens to one serial port that the owner picked. It never writes to it, never opens one by itself, and never touches a control line on purpose.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, constants, existsSync, openSync, read, readdirSync, realpathSync, statSync } from 'node:fs';
import { UserError } from './files.ts';

export const BAUDS = [9600, 19200, 38400, 57600, 74880, 115200, 230400, 460800, 921600] as const;
const PORT = process.platform === 'darwin' ? /^cu\.(?!Bluetooth|debug-console|wlan)[\w.+-]{1,80}$/ : /^(ttyUSB|ttyACM)\d{1,3}$/;
const MAX_LINES = 5000; const MAX_LINE = 2000; const MAX_BYTES = 2_000_000;
export interface SerialLine { n: number; at: string; text: string }
export interface SerialState { open: boolean; port: string | null; baud: number | null; since: string | null; total: number; dropped: number; bytes: number; ended: string | null; test: boolean }
export const RESET_WARNING = 'Opening a port can restart the board. Many boards reset when the computer raises the DTR line, and the operating system does that by itself. If a motor or heater is connected, disconnect it first.';

/** Terminal control codes are removed, so a device cannot restyle or fake what is shown. */
// eslint-disable-next-line no-control-regex
export const cleanLine = (s: string) => s.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '\ufffd').slice(0, MAX_LINE);

export class SerialMonitor {
  private s: { fd: number } | null = null; private lines: SerialLine[] = []; private rest = ''; private n = 0; private bytes = 0; private dropped = 0; private meta: { port: string; baud: number; since: string } | null = null; private ended: string | null = null; private busy = false; private decode = new TextDecoder();
  /** Each device name keeps one random id, so an id can never come to mean another device. */
  private ids = new Map<string, string>(); private dir: string; private test: boolean; onClose: (port: string, lines: number, reason: string) => void = () => {};
  /** Another folder is only used by tests, which put a virtual port there. The state says so. */
  /** The monitor of the running program, so that the bench can keep what it heard. It is only read from there. */
  static live: SerialMonitor | null = null;
  constructor(dir = '/dev') { this.dir = dir; this.test = dir !== '/dev'; if (!this.test) SerialMonitor.live = this; }
  /** What is known about the port that was heard last, with its lines. */
  heard(): { lines: SerialLine[]; port: string | null; baud: number | null; test: boolean } { return { lines: [...this.lines], port: this.meta?.port ?? null, baud: this.meta?.baud ?? null, test: this.test }; }
  ports(): { id: string; label: string; board: boolean }[] {
    if (process.platform === 'win32' || !existsSync(this.dir)) return [];
    return readdirSync(this.dir).filter((n) => PORT.test(n)).sort().map((id, i) => { const kind = /usbmodem|ttyACM/.test(id) ? 'USB modem' : /usbserial|wchusb|SLAB|ttyUSB/i.test(id) ? 'USB serial' : 'Other'; if (!this.ids.has(id)) this.ids.set(id, randomBytes(6).toString('hex')); return { id: this.ids.get(id)!, label: `${kind} port ${i + 1}`, board: kind !== 'Other', name: id }; }).map(({ name: _n, ...x }) => x);
  }
  private path(id: string) { const port = this.ports().find((x) => x.id === id); const n = port && [...this.ids].find(([, v]) => v === id)?.[0]; if (!n) throw new UserError('That port is gone. Look for ports again.', 404); return { file: `${this.dir}/${n}`, label: port.label }; }
  state(): SerialState { return { open: !!this.s, port: this.meta?.port ?? null, baud: this.meta?.baud ?? null, since: this.meta?.since ?? null, total: this.n, dropped: this.dropped, bytes: this.bytes, ended: this.ended, test: this.test }; }
  read(after = 0): { state: SerialState; lines: SerialLine[] } { return { state: this.state(), lines: this.lines.filter((l) => l.n > after).slice(-1000) }; }
  text() { return this.lines.map((l) => `${l.at}\t${l.text}`).join('\n') + (this.lines.length ? '\n' : ''); }
  async open(id: string, baud: number): Promise<SerialState> {
    if (process.platform === 'win32') throw new UserError('The serial monitor does not work on Windows yet'); if (!(BAUDS as readonly number[]).includes(baud)) throw new UserError('Choose one of the listed speeds');
    if (this.s || this.busy) throw new UserError('A port is already open. Close it first.', 409); this.busy = true; let fd = -1;
    try {
      const { file, label } = this.path(id); if (!statSync(realpathSync(file)).isCharacterDevice()) throw new UserError('That is not a serial port');
      // Read only at the level of the operating system: writing to this handle is impossible.
      try { fd = openSync(file, constants.O_RDONLY | constants.O_NOCTTY | constants.O_NONBLOCK); } catch (e) { throw new UserError((e as NodeJS.ErrnoException).code === 'EBUSY' ? 'Another program is using this port' : (e as NodeJS.ErrnoException).code === 'EACCES' ? 'Your user account may not open this port' : 'This port could not be opened'); }
      // stty gets our open handle. Started as a session of its own it would adopt the port as its terminal and hang it up on exit.
      const ok = await new Promise<boolean>((res) => { const c = spawn('/bin/stty', [String(baud), 'raw', '-echo', 'clocal', '-hupcl', 'cs8', '-parenb', '-cstopb'], { stdio: [fd, 'ignore', 'ignore'], shell: false }); const t = setTimeout(() => c.kill('SIGKILL'), 5000); c.on('error', () => { clearTimeout(t); res(false); }); c.on('close', (code) => { clearTimeout(t); res(code === 0); }); });
      if (!ok) throw new UserError('This port does not accept that speed');
      this.lines = []; this.rest = ''; this.n = 0; this.bytes = 0; this.dropped = 0; this.ended = null; this.decode = new TextDecoder(); this.meta = { port: label, baud, since: new Date().toISOString() };
      const s = { fd }; fd = -1; this.s = s; this.pump(s); return this.state();
    } finally { if (fd >= 0) closeSync(fd); this.busy = false; }
  }
  /** Non-blocking reads: an idle port answers "try again", a vanished one ends the session. */
  private pump(s: { fd: number }) {
    const buf = Buffer.alloc(16_384);
    const next = () => { if (this.s !== s) return void closeSync(s.fd); read(s.fd, buf, 0, buf.length, null, (e, n) => { if (this.s !== s) return void closeSync(s.fd); if (e && e.code !== 'EAGAIN') { this.close('The port disappeared.'); return void closeSync(s.fd); } if (!e && n === 0) { this.close('The port was closed by the device.'); return void closeSync(s.fd); } if (!e) this.take(Buffer.from(buf.subarray(0, n))); setTimeout(next, e ? 40 : 4); }); };
    next();
  }
  take(b: Buffer) {
    this.bytes += b.length; this.rest += this.decode.decode(b, { stream: true }); const parts = this.rest.split(/\r\n|\n|\r(?!$)/); this.rest = parts.pop() ?? '';
    if (this.rest.length > MAX_LINE) { parts.push(this.rest); this.rest = ''; }
    const at = new Date().toISOString(); for (const p of parts) this.lines.push({ n: ++this.n, at, text: cleanLine(p) });
    let size = this.lines.reduce((t, l) => t + l.text.length, 0); while (this.lines.length > MAX_LINES || size > MAX_BYTES) { size -= this.lines.shift()!.text.length; this.dropped++; }
  }
  close(reason = 'You closed it.') { const s = this.s; if (!s) return; this.s = null; if (this.rest) { this.lines.push({ n: ++this.n, at: new Date().toISOString(), text: cleanLine(this.rest) }); this.rest = ''; } this.ended = reason; this.onClose(this.meta!.port, this.n, reason); }
}
/** Sends text through the same path as bytes from a real port: the same decoding, line splitting and cleaning. No port exists and none is opened. The times are counted from `start`, so that the same text gives the same lines. */
export function throughMonitor(text: string[], start: number, periodMs: number): SerialLine[] { const m = new SerialMonitor('/nonexistent/alchemax-virtual'); const out: SerialLine[] = []; text.forEach((t, i) => { /* One line at a time, also when the text brings several in one piece, so that none falls out of the short memory of the monitor. */ for (const one of t.split(/\r\n|\n|\r/)) { if (!one.trim()) continue; m.take(Buffer.from(`${one}\r\n`)); } for (const l of m.read(out.length).lines) out.push({ ...l, at: new Date(start + i * periodMs).toISOString() }); }); return out; }
