// Firmware that follows the wiring: what each controller pin is for, small programs written from that, and what in the source no longer fits the design.
import { mark } from './basis.ts';
import { isController, type CatalogPart, type PinFn } from './catalog.ts';
import { pinDefines, pinsHeader, pinsPy, seatOf, type PinDefine } from './firmware.ts';
import type { Framework, ProjectDoc, ProjectPart } from './project.ts';
import type { ProposalItem } from './proposal.ts';
import { buildNets, type Lookup, type NetPin } from './wiring.ts';

export const FW_ROLES = { led: 'Light', button: 'Button', pwm: 'PWM output', 'i2c-sda': 'I2C data', 'i2c-scl': 'I2C clock', 'spi-sck': 'SPI clock', 'spi-mosi': 'SPI data out', 'spi-miso': 'SPI data in', 'spi-cs': 'SPI select', 'uart-tx': 'Serial send', 'uart-rx': 'Serial receive', analog: 'Analog input', other: 'Signal without a known job' } as const;
export type FwRole = keyof typeof FW_ROLES;
/** What a board pin has to be able to do for each job. */
const NEEDS: Record<FwRole, PinFn | null> = { led: 'gpio', button: 'gpio', pwm: 'pwm', 'i2c-sda': 'i2c-sda', 'i2c-scl': 'i2c-scl', 'spi-sck': 'spi-sck', 'spi-mosi': 'spi-mosi', 'spi-miso': 'spi-miso', 'spi-cs': 'gpio', 'uart-tx': 'uart-tx', 'uart-rx': 'uart-rx', analog: 'adc', other: null };
export interface FwUse {
  /** The name in pins.h. */ name: string; /** The label on the board. */ pin: string; /** Its number in code, or null when the label has none. */ gpio: string | null; role: FwRole;
  /** The part at the other end, when there is exactly one kind of it. */ ref: string | null; device: string; /** The I2C address, when one is chosen or only one is documented. */ address: number | null;
  /** Whether the documented functions of the pin include this job. Null when nothing is documented for the pin. */ can: boolean | null; caution: string | null;
}
export type FwTarget = 'pico' | 'esp32' | 'arduino' | 'linux';
export const FW_TARGETS: Record<FwTarget, { name: string; families: string[]; /** The frameworks that have a generator here. */ generators: Framework[]; tools: string[] }> = {
  pico: { name: 'Raspberry Pi Pico and RP2040', families: ['rp2-board'], generators: ['pico-sdk', 'micropython', 'pio-arduino'], tools: ['pico-sdk'] },
  esp32: { name: 'ESP32', families: ['esp32-board'], generators: ['pio-arduino', 'arduino', 'micropython'], tools: ['platformio', 'arduino-cli', 'esp-idf'] },
  arduino: { name: 'Arduino-compatible boards', families: ['arduino-board'], generators: ['pio-arduino', 'arduino'], tools: ['platformio', 'arduino-cli'] },
  linux: { name: 'Raspberry Pi with Linux', families: ['raspberry-pi'], generators: [], tools: [] },
};
/** The frameworks that this file can write a program for. */
export const GENERATED: Framework[] = ['pico-sdk', 'pio-arduino', 'arduino', 'micropython'];

export interface FwBoard { part: ProjectPart; spec: CatalogPart; target: FwTarget | null }
/** The controller that the firmware runs on. The same choice as for the pin file: a microcontroller before a Raspberry Pi. */
export function fwBoard(doc: ProjectDoc, lookup: Lookup): FwBoard | null {
  const part = seatOf(doc, lookup); if (!part) return null;
  const spec = lookup(part.componentId)!; return { part, spec, target: (Object.keys(FW_TARGETS) as FwTarget[]).find((t) => FW_TARGETS[t].families.includes(spec.family)) ?? null };
}
const has = (p: NetPin, re: RegExp, ...fns: PinFn[]) => fns.some((f) => p.info?.fns.includes(f)) || re.test(p.pin);
/** What every wired signal pin of the controller is for, read from the wiring and the records of the parts. Nothing is guessed: a pin whose job cannot be read is "other". */
export function fwUses(doc: ProjectDoc, lookup: Lookup): FwUse[] {
  const b = fwBoard(doc, lookup); if (!b) return []; const defs = pinDefines(doc, lookup); const nets = buildNets(doc, lookup); const out: FwUse[] = []; let n = 0;
  /* A light or a button often sits behind a resistor. One passive part is looked through, and no more. */
  const behind = (p: NetPin): NetPin[] => (p.spec?.family === 'passive' || (!p.spec && p.part.ohms !== undefined) ? nets.filter((x) => x.pins.some((q) => q.ref === p.ref && q.pin !== p.pin)).flatMap((x) => x.pins.filter((q) => q.ref !== p.ref && q.ref !== b.part.ref)) : []);
  for (const net of nets) {
    if (net.kind !== 'signal') continue;
    for (const p of net.pins) {
      if (p.ref !== b.part.ref) continue; const d = defs[n++]; if (!d) continue;
      const others = net.pins.filter((q) => q.ref !== b.part.ref); const far = [...others, ...others.flatMap(behind)]; const sig = new Set(net.connections.map((c) => c.signal)); const fam = (f: string) => far.find((q) => q.spec?.family === f);
      let role: FwRole = 'other'; let dev: NetPin | undefined;
      if (sig.has('i2c')) { dev = others.find((q) => q.spec?.interfaces.includes('i2c')) ?? others[0]; role = others.some((q) => has(q, /^(?:sda|data|sdi)$/i, 'i2c-sda')) ? 'i2c-sda' : others.some((q) => has(q, /^(?:scl|sck|clk)$/i, 'i2c-scl')) ? 'i2c-scl' : 'other'; }
      else if (sig.has('spi')) { dev = others.find((q) => q.spec?.interfaces.includes('spi')) ?? others[0]; role = others.some((q) => has(q, /^(?:sck|sclk|clk)$/i, 'spi-sck')) ? 'spi-sck' : others.some((q) => has(q, /^(?:cs|ss|ce|csn)$/i, 'spi-cs')) ? 'spi-cs' : others.some((q) => has(q, /^(?:mosi|sdi|din|data|copi)$/i, 'spi-mosi')) ? 'spi-mosi' : others.some((q) => has(q, /^(?:miso|sdo|dout|cipo)$/i, 'spi-miso')) ? 'spi-miso' : 'other'; }
      /* What the other side receives is what the controller sends. */
      else if (sig.has('uart')) { dev = others[0]; role = others.some((q) => has(q, /^rxd?$/i, 'uart-rx')) ? 'uart-tx' : others.some((q) => has(q, /^txd?$/i, 'uart-tx')) ? 'uart-rx' : 'other'; }
      else if (sig.has('pwm')) { dev = far.find((q) => q.spec?.family !== 'passive') ?? others[0]; role = 'pwm'; }
      else if (sig.has('analog')) { dev = others[0]; role = 'analog'; }
      else if ((dev = fam('led'))) role = 'led'; else if ((dev = fam('button') ?? fam('encoder'))) role = 'button';
      const need = NEEDS[role]; const fns = p.info?.fns ?? []; const addr = role.startsWith('i2c') && dev ? dev.part.i2cAddress ?? (dev.spec?.i2cAddresses.length === 1 ? dev.spec.i2cAddresses[0]! : null) : null;
      out.push({ name: d.name, pin: d.pin, gpio: d.gpio, role, ref: dev?.ref ?? null, device: dev ? dev.spec?.name ?? dev.part.name : '', address: addr, /* A board that documents this function on no pin at all says nothing about where it can be. */ can: need === null || !fns.length || !b.spec.pins.some((x) => x.fns.includes(need)) ? null : fns.includes(need) && !(role !== 'button' && role !== 'analog' && role !== 'uart-rx' && role !== 'spi-miso' && p.info?.dir === 'in'), caution: p.info?.reserved ? `${p.pin} is used by the board itself.` : p.info?.strap ? `${p.pin} decides how the board starts. ${p.info.caution ?? ''}`.trim() : p.info?.caution ?? null });
    }
  }
  return out;
}
/** A fingerprint of everything a generated program was written from. When it changes, the program describes an older design. */
export const fwMark = (doc: ProjectDoc, lookup: Lookup): string => mark([fwBoard(doc, lookup)?.spec.id ?? null, fwUses(doc, lookup).map((u) => [u.name, u.gpio, u.role, u.ref, u.address])]);

// ---- Where the RP2040 puts its buses. The function table of the chip repeats every four and eight pins. ----
const num = (u: FwUse | undefined) => (u?.gpio && /^\d+$/.test(u.gpio) ? Number(u.gpio) : null);
export const picoBus = { i2c: (g: number) => (g >> 1) & 1, spi: (g: number) => (g >> 3) & 1, uart: (g: number) => ((g + 4) >> 3) & 1 };

export const FW_EXAMPLES = { led: 'Blink a light', button: 'Read a button', pwm: 'Fade with PWM', i2c: 'Ask an I2C part whether it answers, and read from it', spi: 'Exchange one byte over SPI', uart: 'Send a line of telemetry every second', log: 'Print readings as a table with the time', display: 'Draw on a display' } as const;
export type FwExample = keyof typeof FW_EXAMPLES;
export interface FwProgram { framework: Framework; files: Record<string, string>; /** What was written and what was left out, with the reason. */ says: string[]; /** The examples that are in the program. */ made: FwExample[] }
const cName = (s: string) => s.replace(/[^\w ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'part';

/** Writes one small program for what the wiring really holds. `want` narrows it down. What is asked for and not wired is said and left out. */
export function fwGenerate(doc: ProjectDoc, lookup: Lookup, framework: Framework, want: FwExample[] = []): FwProgram | { no: string } {
  const b = fwBoard(doc, lookup); if (!b) return { no: 'This design has no controller with documented pins. Add the exact board first.' };
  if (!GENERATED.includes(framework)) return { no: `There is no generator for ${framework}. Programs are written for the Pico SDK, Arduino and MicroPython.` };
  if (framework === 'pico-sdk' && b.target !== 'pico') return { no: `${b.spec.name} is no RP2040 or RP2350 board, so the Pico SDK cannot build for it.` };
  const uses = fwUses(doc, lookup); const ok = (u: FwUse) => u.gpio !== null && /^\d+$/.test(u.gpio) && u.can !== false; const of = (...r: FwRole[]) => uses.filter((u) => r.includes(u.role) && ok(u)); const all = !want.length; const on = (k: FwExample) => all || want.includes(k);
  const says: string[] = []; const made: FwExample[] = []; const skip = (k: FwExample, why: string) => { if (want.includes(k)) says.push(why); };
  for (const u of uses) { if (u.gpio === null || !/^\d+$/.test(u.gpio)) says.push(`${u.pin} has no number that code can use, so ${u.name} is left out. Set it by hand.`); else if (u.can === false) says.push(`${u.pin} cannot do "${FW_ROLES[u.role]}" according to its documented functions, so it is left out.`); }
  const leds = on('led') ? of('led') : []; const btns = on('button') ? of('button') : []; const pwms = on('pwm') ? of('pwm') : []; const adcs = on('log') ? of('analog') : [];
  const sda = of('i2c-sda')[0]; const scl = of('i2c-scl')[0]; const i2cDevs = [...new Map(uses.filter((u) => u.role.startsWith('i2c') && u.ref).map((u) => [u.ref!, u])).values()]; let i2c = (on('i2c') || on('log') || on('display')) && !!sda && !!scl;
  const sck = of('spi-sck')[0]; const mosi = of('spi-mosi')[0]; const miso = of('spi-miso')[0]; const cs = of('spi-cs')[0]; let spi = (on('spi') || on('display')) && !!sck && (!!mosi || !!miso);
  const tx = of('uart-tx')[0]; let uart = on('uart') && !!tx;
  if (!leds.length) skip('led', 'No light is wired to the controller, so nothing blinks.'); if (!btns.length) skip('button', 'No button is wired to the controller.'); if (!pwms.length) skip('pwm', 'No wire is marked as PWM.');
  if (!(sda && scl)) { skip('i2c', 'The controller has no complete I2C bus in the wiring: it needs a data and a clock line.'); } if (!(sck && (mosi || miso))) skip('spi', 'The controller has no SPI bus in the wiring: it needs a clock and a data line.');
  if (want.includes('display')) says.push('Drawing needs the driver of the exact display. This program only shows that the display answers on its bus. Add the library of its maker for text and pictures.');
  if (want.includes('log') && !adcs.length && !i2c) says.push('Nothing that can be read is wired: no analog input and no I2C part.');
  const pico = framework === 'pico-sdk';
  if (pico && i2c && picoBus.i2c(num(sda)!) !== picoBus.i2c(num(scl)!)) { says.push(`${sda!.pin} and ${scl!.pin} belong to two different I2C units of the chip, so no bus is set up. Move one of them.`); i2c = false; }
  if (pico && spi && [mosi, miso].some((x) => x && picoBus.spi(num(x)!) !== picoBus.spi(num(sck)!))) { says.push('The SPI pins belong to two different SPI units of the chip, so no bus is set up.'); spi = false; }
  /* Without a wired serial line the Pico prints on its standard pins, and the others on USB. */
  if (!tx) skip('uart', pico ? 'No serial line is wired. The program prints on the standard serial pins GP0 and GP1 of the Pico.' : 'No serial line is wired. The program prints on the USB serial port.'); if (pico && uart && num(tx)! % 4 !== 0) uart = false;
  const addrs = i2cDevs.map((u) => ({ u, a: u.address })); for (const x of addrs) if (i2c && x.a === null) says.push(`${x.u.device} has more than one possible I2C address and none is chosen, so the program does not talk to it. Set the address of ${x.u.ref}.`);
  const known = addrs.filter((x): x is { u: FwUse; a: number } => x.a !== null); const hex = (a: number) => `0x${a.toString(16).padStart(2, '0').toUpperCase()}`;
  if (leds.length) made.push('led'); if (btns.length) made.push('button'); if (pwms.length) made.push('pwm'); if (i2c) made.push('i2c'); if (spi) made.push('spi'); if (uart || on('uart')) made.push('uart'); if ((adcs.length || i2c) && on('log')) made.push('log');
  const head = (c: string) => [`${c} Generated by ALCHEMAX from the wiring of this design. wiring ${fwMark(doc, lookup)}`, `${c} It was written for ${cName(b.spec.name)}. Nobody has run it on a board.`, `${c} A button is read as pressed when its pin is low, so it has to connect the pin to ground.`];
  const files: Record<string, string> = {};
  if (pico) {
    const L: string[] = [...head('//'), '#include <stdio.h>', '#include "pico/stdlib.h"', ...(i2c ? ['#include "hardware/i2c.h"'] : []), ...(spi ? ['#include "hardware/spi.h"'] : []), ...(pwms.length ? ['#include "hardware/pwm.h"'] : []), ...(adcs.length ? ['#include "hardware/adc.h"'] : []), ...(uart ? ['#include "hardware/uart.h"'] : []), '#include "pins.h"', ''];
    const I = i2c ? `i2c${picoBus.i2c(num(sda)!)}` : ''; const S = spi ? `spi${picoBus.spi(num(sck)!)}` : ''; const U = uart ? `uart${picoBus.uart(num(tx)!)}` : '';
    L.push('int main() {', '  stdio_init_all();');
    for (const u of leds) L.push(`  gpio_init(${u.name});`, `  gpio_set_dir(${u.name}, GPIO_OUT);`);
    for (const u of btns) L.push(`  gpio_init(${u.name});`, `  gpio_set_dir(${u.name}, GPIO_IN);`, `  gpio_pull_up(${u.name});`);
    for (const u of pwms) L.push(`  gpio_set_function(${u.name}, GPIO_FUNC_PWM);`, `  pwm_set_wrap(pwm_gpio_to_slice_num(${u.name}), 255);`, `  pwm_set_enabled(pwm_gpio_to_slice_num(${u.name}), true);`);
    if (i2c) L.push('  // 100 kHz. The bus needs pull-up resistors on both lines.', `  i2c_init(${I}, 100 * 1000);`, `  gpio_set_function(${sda!.name}, GPIO_FUNC_I2C);`, `  gpio_set_function(${scl!.name}, GPIO_FUNC_I2C);`);
    if (spi) { L.push(`  spi_init(${S}, 1000 * 1000);`, `  gpio_set_function(${sck!.name}, GPIO_FUNC_SPI);`); for (const x of [mosi, miso]) if (x) L.push(`  gpio_set_function(${x.name}, GPIO_FUNC_SPI);`); if (cs) L.push(`  gpio_init(${cs.name});`, `  gpio_set_dir(${cs.name}, GPIO_OUT);`, `  gpio_put(${cs.name}, 1);`); }
    if (adcs.length) { L.push('  adc_init();'); for (const u of adcs) L.push(`  adc_gpio_init(${u.name});`); }
    if (uart) L.push(`  uart_init(${U}, 115200);`, `  gpio_set_function(${tx!.name}, GPIO_FUNC_UART);`);
    L.push('  uint32_t n = 0;', '  while (true) {', '    unsigned long ms = (unsigned long)to_ms_since_boot(get_absolute_time());');
    for (const u of leds) L.push(`    gpio_put(${u.name}, n % 2);`);
    for (const u of btns) L.push(`    printf("%lu,button,${cName(u.device)},%s\\n", ms, gpio_get(${u.name}) ? "released" : "pressed");`);
    for (const u of pwms) L.push(`    pwm_set_gpio_level(${u.name}, (uint16_t)((n * 16) % 256));`);
    if (i2c) for (const { u, a } of known) L.push('    {', '      uint8_t b = 0;', `      int r = i2c_read_blocking(${I}, ${hex(a)}, &b, 1, false);`, `      printf("%lu,i2c,${cName(u.device)} at ${hex(a)},%s\\n", ms, r < 0 ? "no answer" : "answers");`, '    }');
    if (spi) L.push('    {', '      uint8_t out = 0xA5;', '      uint8_t in = 0;', ...(cs ? [`      gpio_put(${cs.name}, 0);`] : []), `      spi_write_read_blocking(${S}, &out, &in, 1);`, ...(cs ? [`      gpio_put(${cs.name}, 1);`] : []), '      printf("%lu,spi,sent 0xA5,got 0x%02X\\n", ms, in);', '    }');
    for (const u of adcs) L.push(`    adc_select_input(${u.name} - 26);`, `    printf("%lu,adc,${cName(u.device || u.pin)},%u\\n", ms, (unsigned)adc_read());`);
    if (uart) L.push('    {', '      char line[48];', '      snprintf(line, sizeof line, "t=%lu ms n=%lu\\r\\n", ms, (unsigned long)n);', `      uart_puts(${U}, line);`, '    }'); else L.push('    printf("%lu,alive,%lu\\n", ms, (unsigned long)n);');
    L.push('    sleep_ms(1000);', '    n++;', '  }', '}', ''); files['src/main.cpp'] = L.join('\n'); files['src/pins.h'] = pinsHeader(doc, lookup);
  } else if (framework === 'micropython') {
    const L: string[] = [...head('#'), `from machine import Pin${pwms.length ? ', PWM' : ''}${adcs.length ? ', ADC' : ''}${i2c ? ', SoftI2C' : ''}${spi ? ', SoftSPI' : ''}${uart ? ', UART' : ''}`, 'import time', 'import pins', ''];
    for (const u of leds) L.push(`led_${u.name.toLowerCase()} = Pin(pins.${u.name}, Pin.OUT)`); for (const u of btns) L.push(`btn_${u.name.toLowerCase()} = Pin(pins.${u.name}, Pin.IN, Pin.PULL_UP)`); for (const u of pwms) L.push(`pwm_${u.name.toLowerCase()} = PWM(Pin(pins.${u.name}))`, `pwm_${u.name.toLowerCase()}.freq(1000)`); for (const u of adcs) L.push(`adc_${u.name.toLowerCase()} = ADC(Pin(pins.${u.name}))`);
    if (i2c) L.push('# 100 kHz. The bus needs pull-up resistors on both lines.', `i2c = SoftI2C(scl=Pin(pins.${scl!.name}), sda=Pin(pins.${sda!.name}), freq=100000)`);
    if (spi) L.push(`spi = SoftSPI(baudrate=1000000, sck=Pin(pins.${sck!.name}), mosi=Pin(pins.${(mosi ?? miso)!.name}), miso=Pin(pins.${(miso ?? mosi)!.name}))`, ...(cs ? [`cs = Pin(pins.${cs.name}, Pin.OUT, value=1)`] : []));
    if (uart) L.push(`uart = UART(1, baudrate=115200, tx=Pin(pins.${tx!.name}))`);
    L.push('n = 0', 'while True:', '    ms = time.ticks_ms()');
    for (const u of leds) L.push(`    led_${u.name.toLowerCase()}.value(n % 2)`); for (const u of btns) L.push(`    print(ms, "button", "${cName(u.device)}", "released" if btn_${u.name.toLowerCase()}.value() else "pressed", sep=",")`);
    for (const u of pwms) L.push(`    pwm_${u.name.toLowerCase()}.duty_u16(((n * 16) % 256) * 257)`); for (const u of adcs) L.push(`    print(ms, "adc", "${cName(u.device || u.pin)}", adc_${u.name.toLowerCase()}.read_u16(), sep=",")`);
    if (i2c) for (const { u, a } of known) L.push(`    print(ms, "i2c", "${cName(u.device)} at ${hex(a)}", "answers" if ${a} in i2c.scan() else "no answer", sep=",")`);
    if (spi) L.push('    got = bytearray(1)', ...(cs ? ['    cs.value(0)'] : []), '    spi.write_readinto(b"\\xa5", got)', ...(cs ? ['    cs.value(1)'] : []), '    print(ms, "spi", "sent 0xA5", "got", hex(got[0]), sep=",")');
    L.push(uart ? '    uart.write("t=%d ms n=%d\\r\\n" % (ms, n))' : '    print(ms, "alive", n, sep=",")', '    time.sleep(1)', '    n += 1', ''); files['main.py'] = L.join('\n'); files['pins.py'] = pinsPy(doc, lookup);
  } else {
    const L: string[] = [...head('//'), ...(framework === 'arduino' ? [] : ['#include <Arduino.h>']), ...(i2c ? ['#include <Wire.h>'] : []), ...(spi ? ['#include <SPI.h>'] : []), '#include "pins.h"', '', 'static uint32_t n = 0;', '', 'void setup() {', '  Serial.begin(115200);'];
    for (const u of leds) L.push(`  pinMode(${u.name}, OUTPUT);`); for (const u of btns) L.push(`  pinMode(${u.name}, INPUT_PULLUP);`); for (const u of pwms) L.push(`  pinMode(${u.name}, OUTPUT);`);
    if (i2c) L.push('  // The bus needs pull-up resistors on both lines.', '#if defined(ESP32) || defined(ARDUINO_ARCH_RP2040)', ...(b.target === 'esp32' ? [`  Wire.begin(${sda!.name}, ${scl!.name});`] : [`  Wire.setSDA(${sda!.name});`, `  Wire.setSCL(${scl!.name});`, '  Wire.begin();']), '#else', '  // This board has its I2C lines on fixed pins. Check that the wiring uses them.', '  Wire.begin();', '#endif');
    if (spi) L.push('  // The SPI lines of this board are fixed by its core. Check that the wiring uses them.', '  SPI.begin();', ...(cs ? [`  pinMode(${cs.name}, OUTPUT);`, `  digitalWrite(${cs.name}, HIGH);`] : []));
    if (uart) L.push('#if defined(ESP32)', `  Serial1.begin(115200, SERIAL_8N1, -1, ${tx!.name});`, '#endif');
    L.push('}', '', 'void loop() {', '  unsigned long ms = millis();');
    for (const u of leds) L.push(`  digitalWrite(${u.name}, n % 2 ? HIGH : LOW);`); for (const u of btns) L.push(`  Serial.print(ms); Serial.print(",button,${cName(u.device)},"); Serial.println(digitalRead(${u.name}) == LOW ? "pressed" : "released");`);
    for (const u of pwms) L.push(`  analogWrite(${u.name}, (int)((n * 16) % 256));`); for (const u of adcs) L.push(`  Serial.print(ms); Serial.print(",adc,${cName(u.device || u.pin)},"); Serial.println(analogRead(${u.name}));`);
    if (i2c) for (const { u, a } of known) L.push(`  Wire.beginTransmission(${hex(a)});`, `  Serial.print(ms); Serial.print(",i2c,${cName(u.device)} at ${hex(a)},"); Serial.println(Wire.endTransmission() == 0 ? "answers" : "no answer");`);
    if (spi) L.push('  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));', ...(cs ? [`  digitalWrite(${cs.name}, LOW);`] : []), '  uint8_t got = SPI.transfer(0xA5);', ...(cs ? [`  digitalWrite(${cs.name}, HIGH);`] : []), '  SPI.endTransaction();', '  Serial.print(ms); Serial.print(",spi,sent 0xA5,got "); Serial.println(got, HEX);');
    if (uart) L.push('#if defined(ESP32)', '  Serial1.print("t="); Serial1.print(ms); Serial1.print(" ms n="); Serial1.println(n);', '#endif');
    L.push('  Serial.print(ms); Serial.print(",alive,"); Serial.println(n);', '  delay(1000);', '  n++;', '}', ''); const dir = framework === 'arduino' ? 'firmware' : 'src'; files[framework === 'arduino' ? 'firmware/firmware.ino' : 'src/main.cpp'] = L.join('\n'); files[`${dir}/pins.h`] = pinsHeader(doc, lookup);
  }
  if (!made.length || (made.length === 1 && made[0] === 'uart' && !uart)) says.unshift('Nothing that a program could drive is wired to the controller yet. The program only reports that it runs.');
  if (i2c && known.length) says.push('For I2C the program asks whether each part answers at its address. What its bytes mean is in the data sheet of the part, and reading them needs its driver.');
  return { framework, files, says, made };
}
/** The program as items of a proposal. Each file is replaced only when it still has the text that the server saw: it fills in the checksum. */
export function fwItems(g: FwProgram): ProposalItem[] { return Object.entries(g.files).map(([path, text], i) => ({ id: `fw-${i + 1}`, op: { op: 'firmware.file' as const, path, text, replaces: null }, why: /pins\.(h|py)$/.test(path) ? 'The pin numbers, as they are in the wiring now.' : `A program for what is wired: ${g.made.map((m) => FW_EXAMPLES[m].toLowerCase()).join(', ') || 'a sign of life'}.` })); }

// ---- What no longer fits ----
/** Characters of source that one comparison reads. */ export const FW_READ = 2_000_000;
export interface FwFinding { rule: string; level: 'error' | 'warning' | 'unknown'; text: string; file?: string; line?: number }
/** Comments say nothing about what the program does. They are blanked, and the line numbers stay. */
/** Comments are blanked in one pass over the text. A pattern that looks for the end from every beginning took seconds on a file full of beginnings. An open block comment without an end runs to the end of the file, as a compiler reads it. */
const blank = (t: string): string => {
  /* One pass, sign by sign, as a compiler reads it: a string or a character can hold the two signs that begin a comment, and a line comment can hold the beginning of a block comment. Neither begins one. Line breaks stay, so line numbers stay. */
  const out: string[] = []; let i = 0; let from = 0; const n = t.length; const spaces = (a: number, b: number) => { out.push(t.slice(from, a), t.slice(a, b).replace(/[^\n]/g, ' ')); from = b; };
  while (i < n) { const c = t.charCodeAt(i);
    /* 1'000 is a number: the sign between two digits begins no character. */ if (c === 39 && i > 0 && /[0-9a-fA-F]/.test(t[i - 1]!) && /[0-9a-fA-F]/.test(t[i + 1] ?? '')) { i++; continue; }
    /* R"x( … )x": a raw string ends only at its own closing mark, whatever stands in it. */ if (c === 34 && /(?:^|[^A-Za-z0-9_])(?:u8|u|U|L)?R$/.test(t.slice(Math.max(0, i - 4), i))) { const open = t.indexOf('(', i); if (open > 0 && open - i <= 17 && !/[\s\\)"]/.test(t.slice(i + 1, open))) { const close = t.indexOf(`)${t.slice(i + 1, open)}"`, open); i = close < 0 ? n : close + (open - i) + 1; continue; } }
    if (c === 34 || c === 39) { /* " or ': to its end on this line, with \ taking the next sign along. A line that ends with \ goes on in the next one, also when the line break is two signs. */ let k = i + 1; while (k < n) { const d = t.charCodeAt(k); if (d === 92) { k += t.charCodeAt(k + 1) === 13 && t.charCodeAt(k + 2) === 10 ? 3 : 2; continue; } if (d === c || d === 10) break; k++; } i = Math.min(n, k + 1); continue; }
    if (c === 47 && t.charCodeAt(i + 1) === 47) { let k = t.indexOf('\n', i); if (k < 0) k = n; spaces(i, k); i = k; continue; }
    if (c === 47 && t.charCodeAt(i + 1) === 42) { const b = t.indexOf('*/', i + 2); const end = b < 0 ? n : b + 2; spaces(i, end); i = end; continue; }
    i++; }
  out.push(t.slice(from)); return out.join('');
};
/** The same for Python: a # inside a string begins no comment, and a string in three quotes can run over lines. */
const blankPy = (t: string): string => { const out: string[] = []; let i = 0; let from = 0; const n = t.length;
  while (i < n) { const c = t[i]!; if (c === '"' || c === "'") { const three = t.startsWith(c.repeat(3), i); const mark = three ? c.repeat(3) : c; let k = i + mark.length; while (k < n) { if (t[k] === '\\') { k += 2; continue; } if (t.startsWith(mark, k) || (!three && t[k] === '\n')) break; k++; } i = Math.min(n, k + mark.length); continue; } if (c === '#') { let k = t.indexOf('\n', i); if (k < 0) k = n; out.push(t.slice(from, i), ' '.repeat(k - i)); from = k; i = k; continue; } i++; }
  out.push(t.slice(from)); return out.join(''); };
const code = (path: string, t: string) => (/\.py$/i.test(path) ? blankPy(t) : blank(t));
/** Line numbers from one pass over the text. Counting the lines again for every finding made a long file take minutes. */ const lines = (t: string) => { const at: number[] = [0]; for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) at.push(i + 1); return (i: number) => { let a = 0; let b = at.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (at[m]! <= i) a = m; else b = m - 1; } return a + 1; }; }; /** Findings that one file may add. The rest is counted. */ const PER_FILE = 40; const SRC = /\.(c|cc|cpp|cxx|h|hpp|ino|py)$/i; const PINFILE = /(^|\/)pins\.(h|py)$/;
const CALLS = /\b(gpio_init|gpio_set_dir|gpio_put|gpio_get|gpio_pull_up|gpio_set_function|adc_gpio_init|pinMode|digitalWrite|digitalRead|analogRead|analogWrite|Pin)\s*\(\s*(\d{1,3})\s*[,)]/g;
const BUSES: { id: 'i2c' | 'spi' | 'uart'; name: string; re: RegExp; roles: FwRole[] }[] = [
  { id: 'i2c', name: 'I2C', re: /#include\s*[<"](?:Wire\.h|hardware\/i2c\.h)[>"]|\b(?:Soft)?I2C\s*\(|\bi2c_init\s*\(/, roles: ['i2c-sda', 'i2c-scl'] },
  { id: 'spi', name: 'SPI', re: /#include\s*[<"](?:SPI\.h|hardware\/spi\.h)[>"]|\b(?:Soft)?SPI\s*\(|\bspi_init\s*\(/, roles: ['spi-sck', 'spi-mosi', 'spi-miso'] },
  { id: 'uart', name: 'a serial line besides USB', re: /\bSerial[12]\.begin\s*\(|\buart_init\s*\(|\bUART\s*\(/, roles: ['uart-tx', 'uart-rx'] },
];
const JOB_WORDS: Partial<Record<FwRole, string[]>> = { led: ['LED', 'LIGHT', 'LAMP'], button: ['BUTTON', 'BTN', 'KEY', 'SW', 'SWITCH', 'KNOB', 'ENC', 'ENCODER'], pwm: ['PWM'], 'i2c-sda': ['SDA'], 'i2c-scl': ['SCL'], 'spi-sck': ['SCK', 'SCLK'], 'spi-mosi': ['MOSI', 'COPI'], 'spi-miso': ['MISO', 'CIPO'], 'spi-cs': ['CS', 'SS', 'NSS'], 'uart-tx': ['TX', 'TXD'], 'uart-rx': ['RX', 'RXD'], analog: ['ADC', 'ANALOG'] };
const pieces = (s: string): string[] => s.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
/** Names in a pin file that stand for a pin of the wiring under another name. A number that agrees proves little: a pin that was taken out can have left its number to another part. So the name has to say the same as the wiring does about the job or the part, it may name no other job, no other pin may fit it better, and one number may have one name only. Whatever is in doubt is no other name, and it is reported as out of date. */
function otherNames(there: Map<string, string>, defs: PinDefine[], uses: FwUse[], doc: ProjectDoc): Map<string, PinDefine> {
  const out = new Map<string, PinDefine>(); const job = (r: FwRole) => new Set(JOB_WORDS[r] ?? []);
  const fit = (words: string[], d: PinDefine): number => { const u = uses.find((x) => x.name === d.name); const part = u?.ref ? doc.parts.find((p) => p.ref === u.ref) : undefined; const jobs = job(u?.role ?? 'other'); const body = doc.mechanical.bodies.filter((x) => !!u?.ref && x.ref === u.ref).map((x) => x.name).join(' '); const known = new Set([...pieces(`${part?.name ?? ''} ${body} ${part?.role ?? ''}`).filter((w) => w.length > 2), ...pieces(u?.ref ?? ''), ...(/^N\d+$/.test(d.net) ? [] : pieces(d.net))]); const named = words.filter((w) => jobs.has(w)).length;
    /* It names another job than the wire has. */ if (!named && words.some((w) => Object.values(JOB_WORDS).some((l) => l.includes(w)))) return 0;
    /* "Button A" is not button B, and key 1 is not key 2. A letter or number that nothing in the design confirms leaves the name in doubt. In a role only the one behind the word for the thing counts, because "a" is also a word. */ const mark = (l: Iterable<string>) => [...l].filter((w) => /^(?:[A-Z]|\d{1,2})$/.test(w)); const [a, b] = [mark(words), [...mark(pieces(`${part?.name ?? ''} ${body} ${/^N\d+$/.test(d.net) ? '' : d.net}`)), ...[...(part?.role ?? '').matchAll(/\b(?:button|key|switch|knob|encoder|led|light|lamp|display|sensor|motor|servo|relay|channel)\s+([a-z]|\d{1,2})\b/gi)].map((m) => m[1]!.toUpperCase()), ...(/\d+$/.exec(u?.ref ?? '') ?? [])]]; if (a.length && !a.some((x) => b.includes(x))) return 0;
    return (named ? 1 : 0) + words.filter((w) => known.has(w) && !jobs.has(w)).length; };
  for (const [name, v] of there) { if (defs.some((d) => d.name === name) || [...there.values()].filter((x) => x === v).length > 1) continue; const at = defs.filter((d) => d.gpio === v); if (at.length !== 1 || there.has(at[0]!.name)) continue; const words = pieces(name.replace(/^PIN_/, '')); const own = fit(words, at[0]!); if (own > 0 && !defs.some((d) => d !== at[0] && fit(words, d) > own)) out.set(name, at[0]!); }
  return out;
}
/** Where each used pin of the board is after a change, told by what hangs on the other end of its wires. A net without a name is numbered by a running count, so after any change the same name can be another net, and a name proves nothing here. */
function whereTo(before: ProjectDoc, after: ProjectDoc, lookup: Lookup): Map<string, { pin: string; gpio: string | null; ref: string | null; now: { pin: string; gpio: string | null } | null; /** Parts that left a line they shared, and where they are. */ apart: { ref: string; pin: string }[] }> {
  const board = [fwBoard(before, lookup)?.part.ref, fwBoard(after, lookup)?.part.ref]; const ends = (d: ProjectDoc, ref: string | undefined) => { const m = new Map<string, string[]>(); for (const n of buildNets(d, lookup)) for (const x of n.pins) if (x.ref === ref) m.set(x.pin, n.pins.filter((y) => y.ref !== ref).map((y) => `${y.ref} ${y.pin}`)); return m; }; const [ea, eb] = [ends(before, board[0]), ends(after, board[1])]; const [a, b] = [pinDefines(before, lookup), pinDefines(after, lookup)]; const [ua, ub] = [fwUses(before, lookup), fwUses(after, lookup)];
  return new Map(a.map((d) => { const u = ua.find((x) => x.name === d.name); const mine = ea.get(d.pin) ?? []; let l = b.filter((x) => (eb.get(x.pin) ?? []).some((y) => mine.includes(y)));
    /* Another model of the same part has other pins. Then its job tells, when it has that job once before and once after. */ if (!l.length && u?.ref) { const like = (o: FwUse[]) => o.filter((x) => x.ref === u.ref && x.role === u.role); const now = like(ub); if (like(ua).length === 1 && now.length === 1 && before.parts.find((x) => x.ref === u.ref)?.componentId !== after.parts.find((x) => x.ref === u.ref)?.componentId) l = b.filter((x) => x.name === now[0]!.name); }
    /* A wire that left a pin which another part shares: the pin that stays is still the same one. */ if (l.length > 1) { const same = l.filter((x) => x.pin === d.pin); if (same.length === 1) l = same; } const now = l.length === 1 ? { pin: l[0]!.pin, gpio: l[0]!.gpio } : null; const apart = mine.flatMap((y) => { const on = b.find((x) => (eb.get(x.pin) ?? []).includes(y)); return on && on.pin !== now?.pin ? [{ ref: y.split(' ')[0]!, pin: on.pin }] : []; }); return [d.name, { pin: d.pin, gpio: d.gpio, ref: u?.ref ?? null, now, apart }]; }));
}
/** Words that say how long, how often or how much. Such a name stands for a value and for no pin. */ const AMOUNT = /^(?:MS|US|SEC|SECS|SECONDS?|DEBOUNCE|DELAY|TIME|TIMEOUT|COUNT|COUNTS|NUM|NUMBER|MAX|MIN|INTERVAL|PERIOD|FREQ|FREQUENCY|HZ|KHZ|RATE|SPEED|THRESHOLD|SIZE|WIDTH|HEIGHT|ADDR|ADDRESS|VALUE|STEPS?|RESOLUTION|BITS?|DUTY)$/;
export interface FwFollow { text: string; moved: { name: string; was: string; now: string; ref: string | null }[]; /** Names whose pin nobody can tell for certain. */ open: string[]; /** Pins that moved or went, and for which no name was found. */ unmet: { ref: string | null; was: string; now: string | null }[] }
/** Lets the numbers in a pin file follow the wires, and touches nothing else in it but the old label of the pin in the remark behind it. A program that somebody wrote keeps its own names, and every other line stays as it is. A name whose pin cannot be told for certain is reported and left alone. */
export function fwFollow(before: ProjectDoc, after: ProjectDoc, path: string, text: string, lookup: Lookup): FwFollow {
  const defs = pinDefines(before, lookup); const uses = fwUses(before, lookup); const to = whereTo(before, after, lookup); const seen = code(path, text); /* One name, one whole number, and nothing behind it. "19.5" and "19 + 1" are no pin, and what stands in a remark is no code. */ const LINE = /^([ \t]*(?:#define[ \t]+|(?:(?:static|inline|constexpr|const)[ \t]+)*(?:u?int(?:\d+_t)?|byte|gpio_num_t|auto)[ \t]+(?:const[ \t]+)?)?)(PIN_\w+)([ \t]*=?[ \t]*\(?[ \t]*(?:GPIO_NUM_)?)(A?\d+)([uU]?[ \t]*\)?[ \t]*;?[ \t]*)$/gm;
  const all = [...seen.matchAll(LINE)]; const there = new Map(all.map((m) => [m[2]!, m[4]!])); const alias = otherNames(there, defs, uses, before); const moved: FwFollow['moved'] = []; const open: string[] = []; const met = new Set<string>(); let next = text; const often = new Map<string, number>(); for (const m of seen.matchAll(/(?:#define[ \t]+|[ \t]|^)(PIN_\w+)[ \t]*(?:=[ \t]*|[ \t]\(?)(?:GPIO_NUM_)?A?\d/gm)) often.set(m[1]!, (often.get(m[1]!) ?? 0) + 1);
  for (const m of [...all].reverse()) {
    const [, head, name, gap, n] = m as unknown as [string, string, string, string, string]; const d = defs.find((x) => x.name === name) ?? (name.split('_').some((w) => AMOUNT.test(w)) ? undefined : alias.get(name)); const w = d && to.get(d.name);
    /* A name that stands there twice, such as for two boards, is not decided here. */ const twice = (often.get(name) ?? 0) > 1; if (!d || !w || d.gpio !== n || !w.now?.gpio || twice) { if (!open.includes(name)) open.push(name); continue; }
    met.add(d.name); if (w.now.gpio === n) continue; const at = m.index! + head.length + name.length + gap.length; const end = next.indexOf('\n', at); const stop = end < 0 ? next.length : end; const rest = next.slice(at + n.length, stop); /* Only the label right behind the sign of the remark, as the generator writes it. What somebody says there in their own words stays. */ const label = new RegExp(`^([^/#]*(?://|/\\*|#)[ \\t]*)${w.pin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[ \\t]*(?:,|$|\\*/))`); next = `${next.slice(0, at)}${w.now.gpio}${/\D/.test(w.pin) ? rest.replace(label, (_, s: string) => `${s}${w.now!.pin}`) : rest}${next.slice(stop)}`; moved.unshift({ name, was: n, now: w.now.gpio, ref: w.ref });
  }
  return { text: next, moved, open: open.reverse(), unmet: [...to].flatMap(([k, w]) => [...w.apart.map((x) => ({ ref: x.ref, was: w.pin, now: x.pin })), ...(!met.has(k) && w.now?.gpio !== w.gpio && !(w.now === null && w.apart.length) ? [{ ref: w.ref, was: w.pin, now: w.now?.pin ?? null }] : [])]) };
}
/** Lines of somebody's program that hold one of these numbers by themselves. A number can mean something else, so they are shown and not changed. */
export function fwNumbers(path: string, text: string, numbers: string[]): { line: number; text: string }[] { const re = new RegExp(`(?<![\\w.])(?:${numbers.map((x) => x.replace(/\W/g, '')).join('|') || '(?!)'})(?![\\w.])`); const raw = text.split('\n'); return code(path, text).split('\n').flatMap((l, i) => (re.test(l) ? [{ line: i + 1, text: raw[i]!.trim().slice(0, 100) }] : [])); }
interface SourceText { path: string; text: string }
/** Folders that hold programs of their own: tests, libraries and examples. */ export const FW_ASIDE = /(?:^|\/)(?:tests?|lib|libs|libraries|examples?|\.\w+)\//i;
/** What one file asks for. "Sure" is false for what stands under a condition that nobody here works out. What is switched off is left out. One pass over the lines, so that no file can hold the program up. */
const asked = new WeakMap<SourceText, { name: string; sure: boolean }[]>();
function asksFor(f: SourceText): { name: string; sure: boolean }[] {
  const had = asked.get(f); if (had) return had; const out: { name: string; sure: boolean }[] = []; asked.set(f, out);
  if (/\.py$/i.test(f.path)) {
    for (const l of f.text.split('\n')) { const s = l.replace(/#.*$/, ''); const sure = !/^\s/.test(s); const put = (x: string) => { const n = x.trim().split(/\s/)[0]!.replace(/^\.+/, ''); if (/^[\w.]+$/.test(n)) out.push({ name: `${n.replaceAll('.', '/')}.py`, sure }); }; const a = /^\s*import\s+(.+)$/.exec(s); if (a) a[1]!.split(',').forEach(put); const b = /^\s*from\s+([\w.]+)\s+import\s+(.+)$/.exec(s); if (b) { put(b[1]!); for (const x of b[2]!.replace(/[()]/g, '').split(',')) if (x.trim()) put(`${b[1]}.${x.trim()}`); } }
    return out;
  }
  /* A text between quotes can hold what looks like a remark, so both are read in one go. */ const lines = f.text.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])'/g, (m) => (m[0] === '"' || m[0] === "'" ? m : m.replace(/[^\n]+/g, ' '))).split('\n').filter((l) => /^\s*#/.test(l)).map((l) => /^\s*#\s*(\w+)(.*)$/.exec(l)).filter((m) => m !== null).map((m) => [m[0], m[1]!, m[2]!.trim()] as const);
  type Way = 'on' | 'maybe' | 'off'; const stack: { now: Way; /** What the other branch is. */ rest: Way }[] = [];
  lines.forEach((m, n) => {
    const [word, what] = [m[1], m[2]]; const next = lines[n + 1]; /* The guard of a header is no condition. */ const guard = word === 'ifndef' ? what : word === 'if' ? /^!\s*defined\s*\(?\s*(\w+)\s*\)?$/.exec(what)?.[1] : undefined; const top = stack.at(-1);
    if (guard && next?.[1] === 'define' && next[2].split(/\s/)[0] === guard) stack.push({ now: 'on', rest: 'maybe' }); else if (word === 'if') stack.push(what === '0' ? { now: 'off', rest: 'on' } : what === '1' ? { now: 'on', rest: 'off' } : { now: 'maybe', rest: 'maybe' }); else if (word === 'ifndef' || word === 'ifdef') stack.push({ now: 'maybe', rest: 'maybe' });
    else if (word === 'else') { if (top) top.now = top.rest; } else if (word === 'elif') { if (top) { top.now = top.rest === 'off' ? 'off' : 'maybe'; if (top.rest === 'on') top.rest = 'maybe'; } } else if (word === 'endif') stack.pop();
    else if (word === 'include') { const q = /^["<]([^">]+)[">]/.exec(what)?.[1]; if (q && !stack.some((x) => x.now === 'off')) out.push({ name: q.replaceAll('\\', '/'), sure: !stack.some((x) => x.now === 'maybe') }); }
  });
  return out;
}
/** The files that one file takes in, directly and through others. A name is looked up from the folder of the file that asks for it, and then everywhere. "Sure" holds only what one single file can be meant by, and "maybe" what a condition or two files of the same name leave open. */
export function fwReach(files: SourceText[], from: string): { sure: Set<string>; maybe: Set<string> } {
  const by = new Map(files.map((f) => [f.path, f])); const named = new Map<string, string[]>(); for (const f of files) { const b = f.path.split('/').at(-1)!; const l = named.get(b); if (l) l.push(f.path); else named.set(b, [f.path]); } const flat = (p: string) => { const out: string[] = []; for (const q of p.split('/')) if (q === '..') out.pop(); else if (q && q !== '.') out.push(q); return out.join('/'); };
  const sure = new Set<string>(); const maybe = new Set<string>(); const found = (path: string, name: string) => { const near = flat(`${path.split('/').slice(0, -1).join('/')}/${name}`); if (by.has(near)) return [near]; const n = flat(name); const l = (named.get(n.split('/').at(-1)!) ?? []).filter((p) => p === n || p.endsWith(`/${n}`)); /* The usual folders of a program come before those of tests and libraries. */ const usual = [`include/${n}`, `src/${n}`].find((p) => l.includes(p)); if (usual) return [usual]; const own = l.filter((p) => !FW_ASIDE.test(p)); return own.length === 1 && !FW_ASIDE.test(path) ? own : l; };
  const later: string[] = []; const walk = (queue: string[], certain: boolean) => { const seen = certain ? sure : maybe; for (const path of queue) { const f = by.get(path); if (f) for (const a of asksFor(f)) { const l = found(path, a.name); const yes = certain && a.sure && l.length === 1; for (const p of l) { if (p === from || sure.has(p)) continue; if (yes) { sure.add(p); queue.push(p); } else if (certain) later.push(p); else if (!seen.has(p)) { maybe.add(p); queue.push(p); } } } } };
  walk([from], true); const open = [...new Set(later)].filter((p) => !sure.has(p)); for (const p of open) maybe.add(p); walk(open, false); return { sure, maybe };
}
/** The code of a file without remarks. */ export const fwCode = (path: string, text: string): string => code(path, text);
/** Compares the source files with the design as it is now. It reads text and runs nothing. */
export function fwFindings(doc: ProjectDoc, given: { path: string; text: string; /** Why this file could not be read for the comparison. */ skipped?: string }[], lookup: Lookup): FwFinding[] {
  const files = given.filter((f) => !f.skipped); const left = given.filter((f) => f.skipped);
  const out: FwFinding[] = []; const b = fwBoard(doc, lookup); const uses = fwUses(doc, lookup); const defs = pinDefines(doc, lookup); /* The comparison reads at most this much, so that no file can hold the program up. What is left out is said. */ let room = FW_READ; /* The pin file comes first, and a file that is too large only leaves itself out. What was not compared counts as out of date, because nobody knows that it is not. */ const all = files.filter((f) => SRC.test(f.path)).sort((x, y) => Number(PINFILE.test(y.path)) - Number(PINFILE.test(x.path))); const src = all.filter((f) => (f.text.length <= room ? ((room -= f.text.length), true) : false)); /* A file that was too large, could not be read or came after the limit of files was not compared either. Nobody knows that it fits the wiring, so it counts as out of date. */ if (left.length) out.push({ rule: 'fw.stale', level: 'unknown', text: `${left.length} source ${left.length === 1 ? 'file was' : 'files were'} not compared with the wiring: ${left.slice(0, 4).map((f) => `${f.path} (${f.skipped})`).join(', ')}${left.length > 4 ? ` and ${left.length - 4} more` : ''}. So nothing here says that the sources fit the wiring as it is now.` });
  if (src.length < all.length) out.push({ rule: 'fw.stale', level: 'unknown', text: `${all.length - src.length} source ${all.length - src.length === 1 ? 'file was' : 'files were'} not compared with the wiring, because together they are larger than ${FW_READ / 1e6} MB: ${all.filter((f) => !src.includes(f)).slice(0, 4).map((f) => f.path).join(', ')}. So nothing here says that the sources fit the wiring as it is now.` });
  if (!b) { if (src.length) out.push({ rule: 'fw.board', level: 'unknown', text: 'The design has no controller with documented pins, so nothing in the source can be compared with it.' }); return out; }
  if (doc.firmware?.board && doc.firmware.board !== b.spec.id) out.push({ rule: 'fw.board', level: 'warning', text: `The firmware was set up for "${lookup(doc.firmware.board)?.name ?? doc.firmware.board}", and the design now has ${b.spec.name}. Pin numbers and build settings may be those of the old board.` });
  if (doc.firmware?.framework === 'pico-sdk' && b.target !== 'pico') out.push({ rule: 'fw.config', level: 'error', text: `The Pico SDK builds for RP2040 and RP2350 boards only. ${b.spec.name} is another kind.` });
  for (const u of uses) { if (u.can === false) out.push({ rule: 'fw.pin.job', level: 'error', text: `${u.pin} is wired as "${FW_ROLES[u.role]}"${u.device ? ` for ${u.device}` : ''}, but its documented functions do not include that.` }); else if (u.caution) out.push({ rule: 'fw.pin.caution', level: 'warning', text: `${u.name}: ${u.caution}` }); if (u.role === 'other') out.push({ rule: 'fw.pin.job', level: 'unknown', text: `What ${u.pin} is for cannot be read from the wiring, so no code is written for it.` }); }
  const boardNums = new Set(b.spec.pins.flatMap((p) => { const m = /^~?(?:GPIO|IO|GP|D)?\s?(\d+)(?!\w)/i.exec(p.name); return m && p.role === 'signal' ? [Number(m[1])] : []; })); const wired = new Set(defs.flatMap((d) => (d.gpio && /^\d+$/.test(d.gpio) ? [Number(d.gpio)] : [])));
  const known = new Set(defs.map((d) => d.name)); const own = new Set<string>(); for (const f of src) if (!PINFILE.test(f.path)) for (const m of code(f.path, f.text).matchAll(/^[ \t]*(?:#define\s+|(?:static\s+)?(?:const\s+)?(?:constexpr\s+)?\w+\s+)?(PIN_\w+)\s*(?:=|\s\d)/gm)) own.add(m[1]!);
  const dirs = new Map<string, Set<string>>(); /* Names that the pin file of the project gives to pins of the wiring, unless another pin file disagrees. */ const other = new Set<string>(); const old = new Set<string>();
  for (const f of src) {
    const from = out.length; const done = () => { const n = out.length - from; if (n > PER_FILE) { out.length = from + PER_FILE; out.push({ rule: 'fw.config', level: 'unknown', file: f.path, text: `${f.path} has ${n - PER_FILE} more findings of these kinds. They are not listed.` }); } };
    const t = code(f.path, f.text); const lineOf = lines(t); const mk = /wiring ([a-z0-9]{6,})/.exec(f.text.split('\n')[0] ?? ''); if (mk && mk[1] !== fwMark(doc, lookup)) out.push({ rule: 'fw.stale', level: 'warning', file: f.path, line: 1, text: `${f.path} was generated from an older wiring. The design changed since. Generate it again and compare, or correct it by hand.` });
    if (PINFILE.test(f.path)) {
      const now = new Map(defs.map((d) => [d.name, d.gpio])); const there = new Map([...t.matchAll(/^[ \t]*(?:#define\s+)?(PIN_\w+)\s*=?\s*(A?\d+)/gm)].map((m) => [m[1]!, m[2]!])); const diff: string[] = []; const alias = otherNames(there, defs, uses, doc); const met = new Set([...alias.values()].map((d) => d.name));
      /* A wire without a name is numbered by a running count, and the count changes with any wire. So such a name is compared by its pin and not by itself. */ const count = (k: string) => { const d = defs.find((x) => x.name === k); return d ? /^N\d+$/.test(d.net) && !doc.connections.some((c) => c.net === d.net) : /^PIN_N\d+$/.test(k); }; const runs = [...there].filter(([k, v]) => count(k) && now.get(k) !== v && defs.some((d) => d.gpio === v && count(d.name))); for (const [k] of there) if (count(k)) other.add(k); const byPin = new Set([...there].flatMap(([k, v]) => (count(k) ? defs.filter((d) => d.gpio === v && count(d.name)).map((d) => d.name) : [])));
      if (runs.length) out.push({ rule: 'fw.pins.names', level: 'warning', file: f.path, text: `${runs.slice(0, 4).map(([k]) => k).join(', ')} ${runs.length === 1 ? 'is a name' : 'are names'} from a running count, which changes with every wire. The numbers are wired, and whether they still mean the same wires cannot be told. Give the wires names, and this can be compared.` });
      for (const [k, v] of there) { if (alias.has(k)) { other.add(k); continue; } if (runs.some(([r]) => r === k)) continue; if (now.get(k) !== v) old.add(k); if (!now.has(k)) diff.push(`${k} is no longer in the wiring${defs.some((d) => d.gpio === v) ? `, and pin ${v} is ${defs.find((d) => d.gpio === v)!.name} there` : `, and nothing is wired to pin ${v} there`}`); else if (now.get(k) !== null && now.get(k) !== v) diff.push(`${k} is ${v} in the file and ${now.get(k)} in the wiring`); } for (const [k, v] of now) if (v !== null && !met.has(k) && !byPin.has(k) && (!there.has(k) || (count(k) && there.get(k) !== v))) diff.push(`${k} is missing, which is pin ${v}`);
      if (diff.length) out.push({ rule: 'fw.pins.stale', level: 'warning', file: f.path, text: `The pin file is older than the wiring: ${diff.slice(0, 6).join(', ')}${diff.length > 6 ? `, and ${diff.length - 6} more` : ''}. Update the pins from the wiring.` });
      if (alias.size) { const l = [...alias].map(([k, d]) => `${k} is ${d.gpio}, which the wiring calls ${d.name}`); out.push({ rule: 'fw.pins.names', level: 'warning', file: f.path, text: `The numbers in the pin file agree with the wiring, and only names differ: ${l.slice(0, 6).join(', ')}${l.length > 6 ? `, and ${l.length - 6} more` : ''}. Name the wires the same way, and a pin that moves later is found by its name.` }); }
      const twice = new Map<string, string[]>(); for (const [k, v] of there) twice.set(v, [...(twice.get(v) ?? []), k]); for (const [v, l] of twice) if (l.length > 1) out.push({ rule: 'fw.pin.twice', level: 'warning', file: f.path, text: `${l.slice(0, 6).join(' and ')}${l.length > 6 ? ` and ${l.length - 6} more` : ''} ${l.length > 2 ? 'all' : 'both'} stand for pin ${v}.` });
      done(); continue;
    }
    const seen = new Set<string>(); for (const m of t.matchAll(/\bPIN_\w+\b/g)) { if (known.has(m[0]) || own.has(m[0]) || seen.has(m[0]) || (other.has(m[0]) && !old.has(m[0]))) continue; seen.add(m[0]); out.push({ rule: 'fw.pin.missing', level: 'error', file: f.path, line: lineOf(m.index), text: `${f.path} uses ${m[0]}, and the wiring has no such pin. It was removed or renamed.` }); if (out.length - from > PER_FILE * 4) break; }
    for (const m of t.matchAll(CALLS)) { const g = Number(m[2]); if (m[1] === 'Pin' && !/\.py$/i.test(f.path)) continue; if (boardNums.size && !boardNums.has(g)) out.push({ rule: 'fw.pin.number', level: 'error', file: f.path, line: lineOf(m.index), text: `${f.path} uses pin ${g}, and ${b.spec.name} has no pin with that number.` }); else if (boardNums.size && !wired.has(g)) out.push({ rule: 'fw.pin.number', level: 'warning', file: f.path, line: lineOf(m.index), text: `${f.path} uses pin ${g} by its number, and nothing is wired to it in the design.` }); }
    for (const m of t.matchAll(/\b(?:gpio_set_dir|pinMode)\s*\(\s*(\w+)\s*,\s*(\w+)/g)) { const d = /OUT/.test(m[2]!) ? 'out' : /IN/.test(m[2]!) ? 'in' : null; if (d) dirs.set(m[1]!, (dirs.get(m[1]!) ?? new Set()).add(d)); }
    for (const bus of BUSES) if (bus.re.test(t) && !uses.some((u) => bus.roles.includes(u.role))) out.push({ rule: 'fw.interface', level: 'error', file: f.path, text: `${f.path} uses ${bus.name}, and the wiring gives the controller no such lines.` });
    const addrs = new Set(doc.parts.flatMap((p) => (p.status === 'rejected' ? [] : p.i2cAddress !== undefined ? [p.i2cAddress] : lookup(p.componentId)?.i2cAddresses ?? []))); for (const m of t.matchAll(/\b(?:i2c_(?:read|write)_blocking\s*\(\s*\w+\s*,|beginTransmission\s*\(|requestFrom\s*\(|(?:readfrom|writeto)(?:_mem)?\s*\()\s*(0x[0-9a-fA-F]{1,2}|\d{1,3})\b/g)) { const a = Number(m[1]); if (!addrs.has(a)) out.push({ rule: 'fw.peripheral', level: 'warning', file: f.path, line: lineOf(m.index), text: `${f.path} talks to an I2C part at 0x${a.toString(16).toUpperCase().padStart(2, '0')}, and no part of the design is documented or set to that address.` }); }
    done();
  }
  for (const [k, d] of dirs) if (d.size > 1) out.push({ rule: 'fw.pin.twice', level: 'warning', text: `${k} is set as an output in one place and as an input in another.` });
  for (const f of files) if (/(^|\/)platformio\.ini$/.test(f.path) && /^[ \t]*board\s*=\s*$/m.test(f.text)) out.push({ rule: 'fw.config', level: 'error', file: f.path, text: 'platformio.ini names no board, so PlatformIO cannot build. Look the board up with "pio boards" and fill it in.' });
  if (doc.firmware && !src.some((f) => !PINFILE.test(f.path))) out.push({ rule: 'fw.config', level: 'unknown', text: 'There is no source file yet.' });
  const once = new Set<string>(); return out.filter((x) => { const k = `${x.rule} ${x.text}`; return !once.has(k) && !!once.add(k); });
}

// ---- What is proven for each kind of board ----
export const FW_STATES = ['template', 'toolchain', 'source', 'compiled', 'image', 'hardware'] as const; export type FwState = (typeof FW_STATES)[number];
export const FW_STATE_NAMES: Record<FwState, string> = { template: 'Template available', toolchain: 'Toolchain configured', source: 'Source generated', compiled: 'Compilation verified', image: 'Firmware image produced', hardware: 'Hardware execution verified' };
export interface FwFacts { /** Tools as the computer reports them. */ tools: { id: string; state: string; version: string | null }[]; /** The kind of board in this design, and its framework. */ target: FwTarget | null; framework: Framework | null; sourceFiles: number; /** The last complete build, when it still speaks of these sources and this design. */ compiled: { outcome: string; stale: boolean; tool: string; images: string[] } | null }
export interface FwCell { state: 'yes' | 'no' | 'unknown'; says: string }
/** One row for each kind of board. A cell says yes only for something that is really there: a tool that answered, files of this project, a build that ran and is not outdated. */
export function fwTargets(f: FwFacts): { target: FwTarget; name: string; mine: boolean; cells: Record<FwState, FwCell> }[] {
  return (Object.keys(FW_TARGETS) as FwTarget[]).map((t) => {
    const T = FW_TARGETS[t]; const mine = f.target === t; const tool = f.tools.find((x) => T.tools.includes(x.id) && x.state === 'available'); const gen = T.generators.length > 0; const built = mine && !!f.compiled && f.compiled.outcome === 'pass' && !f.compiled.stale; const no = (says: string): FwCell => ({ state: 'no', says });
    return { target: t, name: T.name, mine, cells: {
      template: gen ? { state: 'yes', says: `Programs can be written for ${T.generators.join(', ')}.` } : no('ALCHEMAX writes no programs for this kind. A Raspberry Pi with Linux runs ordinary programs, and they are not built here.'),
      toolchain: tool ? { state: 'yes', says: `${tool.id}${tool.version ? ` ${tool.version}` : ''} answered on this computer.` } : no(T.tools.length ? `None of ${T.tools.join(', ')} is installed here.` : 'No build tool is connected for this kind.'),
      source: !mine ? no('This design has no board of this kind.') : f.sourceFiles ? { state: 'yes', says: `${f.sourceFiles} file${f.sourceFiles === 1 ? '' : 's'} in this project.` } : no('No source file yet.'),
      compiled: !mine ? no('This design has no board of this kind.') : built ? { state: 'yes', says: `Built with ${f.compiled!.tool}. The sources and the design are the same as then.` } : f.compiled?.stale ? no('The last build is older than the sources or the design. Build again.') : f.compiled && f.compiled.outcome !== 'pass' ? no('The last build failed.') : no('No complete build has run for this project.'),
      image: built && f.compiled!.images.length ? { state: 'yes', says: f.compiled!.images.join(', ') } : no(built ? 'The build left no image file.' : 'No image, because no current build.'),
      hardware: { state: 'unknown', says: 'Not verified. ALCHEMAX never puts a program on a board, so only you can find out, with the board in your hands.' },
    } };
  });
}

/** Headers that the compiler did not find, and where each one comes from. Nothing is installed because of this list. */
const HEADERS: [RegExp, string][] = [[/^(Arduino|Wire|SPI|EEPROM|Servo)\.h$/, 'It belongs to the Arduino core of the board. It exists only in a build with PlatformIO or Arduino CLI for that board.'], [/^(pico|hardware)\//, 'It belongs to the Pico SDK. Use the complete Pico build, with the SDK that "npm run tools -- pico" puts in place.'], [/^(freertos\/|esp_|driver\/)/, 'It belongs to ESP-IDF.'], [/^machine$/, 'It exists only in MicroPython on a board.'], [/^(Adafruit_|U8g2|SSD1306|TFT_eSPI|FastLED|DHT|OneWire|DallasTemperature|ArduinoJson|PubSubClient|LiquidCrystal)/, 'It is a library that somebody has to add. Name it in the build settings yourself, after you have looked at where it comes from. ALCHEMAX installs no library by itself.']];
export function missingDeps(log: string): { header: string; says: string }[] { const out = new Map<string, string>(); for (const m of log.matchAll(/(?:fatal error: |')([\w./-]+\.h(?:pp)?)(?:'| file not found|: No such file or directory)|No module named '?([\w.]+)'?/g)) { const h = m[1] ?? m[2]!; if (!out.has(h)) out.set(h, HEADERS.find(([re]) => re.test(h))?.[1] ?? 'It is not among the files of this project. Check the spelling of the name and the folder it is in.'); } return [...out].map(([header, says]) => ({ header, says })).slice(0, 20); }

/** What to do with a finished image. It is a list to read: nothing here reaches a board. */
export function fwDeploy(image: { name: string; sha256: string; bytes: number } | null, board: string | null): { ready: boolean; steps: string[] } {
  if (!image) return { ready: false, steps: ['There is no current image. Build one first, and build again after every change of the sources or the wiring.'] };
  return { ready: true, steps: [`The image is ${image.name}, ${image.bytes} bytes, SHA-256 ${image.sha256}. Compare this checksum after you have copied the file.`, `It was built for ${board ?? 'the board of this design'}. Look at the print on your board: another variant needs another image.`, 'Take everything off the board that the checks of the design have not cleared. A wrong pin can drive current into a part as soon as the program starts.', 'Putting the image on the board is done by you, by hand, with the tool of the maker of the board. ALCHEMAX never flashes a board and opens no port to send anything.', 'After the first start, watch the serial output with the monitor, which only listens, and record what you see as a reading.'] };
}
