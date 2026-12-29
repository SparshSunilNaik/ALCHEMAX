// Read-only device listing. Nothing here opens a port. Serial numbers are dropped before anything is returned.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { platform } from 'node:os';
import { join } from 'node:path';
import { run } from './runner.ts';

export interface UsbDevice { name: string; vendor: string; vendorId: string; productId: string; likely: string | null }
export interface DeviceScan { ports: { path: string; hint: string }[]; usb: UsbDevice[]; note: string }
const KNOWN: Record<string, string> = { '303a': 'Espressif board with native USB', '2e8a': 'Raspberry Pi RP2040 or RP2350 board', '2341': 'Arduino board', '2a03': 'Arduino board', '10c4': 'Silicon Labs USB-serial bridge, common on ESP32 boards', '1a86': 'WCH USB-serial bridge, common on low-cost boards', '0403': 'FTDI USB-serial bridge', '239a': 'Adafruit board' };
const hx = (n: number) => n.toString(16).padStart(4, '0');

export function parseIoreg(text: string): UsbDevice[] {
  const out: UsbDevice[] = [];
  for (const block of text.split(/\+-o /).slice(1)) {
    const num = (k: string) => { const m = new RegExp(`"${k}" = (\\d+)`).exec(block); return m ? Number(m[1]) : null; }; const str = (k: string) => new RegExp(`"${k}" = "([^"]{0,80})"`).exec(block)?.[1] ?? '';
    const v = num('idVendor'); const p = num('idProduct'); if (v === null || p === null) continue;
    out.push({ name: str('USB Product Name') || str('kUSBProductString') || 'Unnamed device', vendor: str('USB Vendor Name') || str('kUSBVendorString'), vendorId: hx(v), productId: hx(p), likely: KNOWN[hx(v)] ?? null });
  }
  return out;
}
export async function scanDevices(signal?: AbortSignal): Promise<DeviceScan> {
  const os = platform(); let ports: DeviceScan['ports'] = []; let usb: UsbDevice[] = []; let note = '';
  if (os === 'darwin' || os === 'linux') {
    const re = os === 'darwin' ? /^cu\.(?!Bluetooth|debug-console|wlan)/ : /^(ttyUSB|ttyACM)\d+$/;
    // Names may embed a serial number, so only the kind of port is shown.
    ports = (existsSync('/dev') ? readdirSync('/dev') : []).filter((n) => re.test(n)).map((n, i) => { const kind = /usbmodem/.test(n) ? 'USB modem' : /usbserial|wchusb|SLAB/i.test(n) ? 'USB serial' : /ttyACM/.test(n) ? 'USB modem' : /ttyUSB/.test(n) ? 'USB serial' : 'Serial'; return { path: `${kind} port ${i + 1}`, hint: kind === 'Serial' ? 'Not recognised as a development board port' : 'Often a development board' }; });
  }
  if (os === 'darwin') { const r = await run('/usr/sbin/ioreg', ['-p', 'IOUSB', '-l', '-w0'], { cwd: '/', timeoutMs: 10_000, maxOutput: 4_000_000, signal }); usb = r.ended === 'exit' ? parseIoreg(r.stdout) : []; }
  else if (os === 'linux' && existsSync('/sys/bus/usb/devices')) { const rd = (d: string, f: string) => { try { return readFileSync(join('/sys/bus/usb/devices', d, f), 'utf8').trim(); } catch { return ''; } }; usb = readdirSync('/sys/bus/usb/devices').filter((d) => rd(d, 'idVendor')).map((d) => ({ name: rd(d, 'product') || 'Unnamed device', vendor: rd(d, 'manufacturer'), vendorId: rd(d, 'idVendor'), productId: rd(d, 'idProduct'), likely: KNOWN[rd(d, 'idVendor')] ?? null })); }
  else note = 'Listing devices is not supported on this system yet.';
  return { ports, usb: usb.filter((u) => !/hub|root/i.test(u.name)), note };
}

/** What is usually true of a kind of device, for the bench. It is a hint from the maker's number, and nothing was asked of the device. */
export interface DeviceKind { what: string; speeds: number[]; /** Whether opening its port usually restarts it. */ restarts: 'usually' | 'sometimes' | 'unknown'; can: string }
const KINDS: Record<string, DeviceKind> = {
  '303a': { what: 'Espressif board with native USB', speeds: [115200], restarts: 'sometimes', can: 'Prints its log over USB. Listening is enough to read it.' },
  '2e8a': { what: 'Raspberry Pi RP2040 or RP2350 board', speeds: [115200], restarts: 'unknown', can: 'Prints over USB when its firmware turns that on.' },
  '2341': { what: 'Arduino board', speeds: [9600, 115200], restarts: 'usually', can: 'Prints what the sketch sends. Most of them restart when the port is opened.' }, '2a03': { what: 'Arduino board', speeds: [9600, 115200], restarts: 'usually', can: 'Prints what the sketch sends. Most of them restart when the port is opened.' },
  '10c4': { what: 'Silicon Labs USB-serial bridge, common on ESP32 boards', speeds: [115200, 74880], restarts: 'usually', can: 'Carries the serial output of the board behind it.' }, '1a86': { what: 'WCH USB-serial bridge, common on low-cost boards', speeds: [115200, 9600], restarts: 'usually', can: 'Carries the serial output of the board behind it.' },
  '0403': { what: 'FTDI USB-serial bridge', speeds: [115200, 9600], restarts: 'sometimes', can: 'Carries the serial output of whatever is wired to it.' }, '239a': { what: 'Adafruit board', speeds: [115200], restarts: 'sometimes', can: 'Prints over USB when its firmware turns that on.' },
};
/** A hint for one device, or null when its maker is not in the list. Unknown stays unknown. */
export const kindOf = (u: Pick<UsbDevice, 'vendorId'>): DeviceKind | null => KINDS[u.vendorId.toLowerCase()] ?? null;

