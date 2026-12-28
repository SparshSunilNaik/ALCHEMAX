# Firmware

ALCHEMAX writes, checks and compiles firmware. **It cannot flash a board.** There is no upload function in the program.

## Frameworks

| Framework | Checked here with | Full build needs |
| --- | --- | --- |
| Portable C++ | logic tests, Cortex-M object compile | nothing else |
| Pico SDK | logic tests, Cortex-M object compile, **complete image** | `npm run tools -- pico`, cmake and ninja |
| PlatformIO with Arduino | logic tests | PlatformIO |
| Arduino sketch | logic tests | Arduino CLI and a board core |
| ESP-IDF | logic tests | ESP-IDF |
| MicroPython | syntax check | a board |

"Set up" writes a scaffold. Files that already exist are left alone. `pins.h` is generated from the wiring, so pin numbers come from one place. When you changed that file yourself, it stays as it is. The new pin numbers are written to `pins-generated.h` beside it, and the page says what to do.

## Stages

The workbench shows each stage separately: source written, logic tested on this computer, objects compiled, firmware compiled, simulated, flashed, tested on hardware. One never implies the next. Simulation and flashing are not part of this version. A stage goes back to "not proven" when you change the code after it.

## A complete image for a Pico board

```sh
brew install cmake ninja
npm run tools -- pico
```

The second command downloads 106 MB of pinned files, checks their SHA-256, fetches Pico SDK 2.3.1 at a fixed commit, and unpacks everything into `.tools` in this folder. Delete that folder to remove it. The script knows checked downloads for Macs with Apple silicon only.

The project needs a Raspberry Pi Pico, Pico W or Pico 2 in its parts list. "Build a complete image" then does this:

1. It copies the sources to a temporary folder and writes its own build file. The `CMakeLists.txt` of the project is never run, because such files can start programs.
2. It compiles and links in the macOS sandbox, without network.
3. It reads the finished ELF, BIN and UF2 files: target chip, size against the board, stack and start address, boot checksum or start block, and whether all three hold the same program.
4. It builds again in another folder. The image counts as reproducible only if the files are identical. For that, the build date inside the image is fixed at 1 January 2000.

Target, sizes, checksums and log are kept as evidence. The image talks over the serial pins (GP0 and GP1), not over USB. **Nobody has flashed or run these images.**

| Word | Meaning |
| --- | --- |
| Object compiled | Single source files were translated. Nothing was linked |
| Image built | A complete file that a board could load. Untested on hardware |

## Programs from the wiring

Added in 1.6. The Firmware page reads the wiring and shows what each wired pin of the controller is for: a light, a button, PWM, an I2C or SPI line, a serial line, an analog input. The jobs come from the kind of wire and the records of the parts. A light or a button behind one resistor is found. A pin whose job cannot be read is listed as "Signal without a known job", and no code is written for it.

**Propose a program** writes one small program for what is wired, for the Pico SDK, Arduino (with PlatformIO or as a sketch) or MicroPython:

| Wired | The program |
| --- | --- |
| A light | switches it on and off once a second |
| A button | prints "pressed" or "released". It expects the button between the pin and ground |
| A wire marked PWM | fades it in 16 steps |
| An I2C part with one known address | asks whether it answers |
| An SPI bus | sends one byte and prints what came back |
| A serial line | sends one line a second. Without one it prints on USB, or on GP0 and GP1 of a Pico |
| An analog input | prints the raw reading with the time |

- It arrives as a **proposal** with one item for each file. Nothing is written before you accept it. A file that you changed is kept as a copy.
- What you ask for and is not wired is named and left out. Nothing is invented.
- A part with several possible I2C addresses and none chosen is not spoken to.
- For a display or a sensor the program only shows that the part answers. Text, pictures and real values need the driver of the exact part, and ALCHEMAX installs no library by itself.
- On a Pico, I2C and SPI lines have to belong to the same unit of the chip. Otherwise no bus is set up, and the reason is given.
- In the conversation: "Generate firmware for the design", "Make the LED blink", "Read the sensor every second and print it", "Which pins does the firmware use?".

### When code and design no longer agree

The page compares the text of the source files with the design. It runs nothing for this.

| It finds | Level |
| --- | --- |
| A name such as `PIN_BTN` that the wiring no longer has | Error |
| A pin number that the board does not have | Error |
| A pin number that nothing is wired to | Check |
| A wire on a pin whose documented functions do not include that job | Error |
| I2C, SPI or a second serial line in the code, and no such lines in the wiring | Error |
| An I2C address that no part of the design has | Check |
| One pin set as output and as input | Check |
| A pin file or a generated program that is older than the wiring | Check |
| Firmware that was set up for another board than the design has now | Check |
| `platformio.ini` without a board, or the Pico SDK for another chip | Error |

A build counts as outdated when the sources changed, and also when they describe an older wiring. Nothing is generated again by itself.

It reads calls it knows, such as `gpio_init(15)` or `pinMode(PIN_LED, OUTPUT)`. Pins that are computed, hidden in a macro or set in a library are not seen.

### How far each kind of board has been taken

One table with six columns: template available, toolchain configured, source generated, compilation verified, firmware image produced, hardware execution verified. A cell says yes only for something that is there: a tool that answered on this computer, files of this project, a build that ran and is not outdated. The last column never says yes, because ALCHEMAX puts no program on a board.

| Kind | On the computer this was written on |
| --- | --- |
| Raspberry Pi Pico, RP2040, RP2350 | A generated program was compiled and linked to a complete image with the real Pico SDK, in a test |
| ESP32 | Programs are written. No toolchain was installed, so none was compiled |
| Arduino-compatible | Programs are written. No toolchain was installed, so none was compiled |
| Raspberry Pi with Linux | No template and no build |

Every build is listed with its tool and version, the number of source files whose checksums it kept, the design version, and the checksum of each file it made. A header that the compiler did not find is named with where it comes from.

**Before the image goes on a board** is a list to read: the name and checksum of the image, the board it was built for, and that copying it to the board is done by you, by hand.

## Limits on builds

- Logic tests run in a temporary folder. On macOS a closed sandbox lets them read system folders and their own folder only, and blocks the network and other programs. **On Linux and Windows there is no such sandbox**, and tests run with your normal rights.
- PlatformIO, Arduino CLI and ESP-IDF run with your normal rights, because they need their toolchains.
- PlatformIO can download several hundred MB. A build is refused until you allow downloads for that build.
- An imported project cannot be built until you mark it as trusted. Building can run code that came with it.

## Status of the outside tools

PlatformIO, Arduino CLI and ESP-IDF were not installed on the development computer. For PlatformIO and Arduino CLI, detection, commands and error parsing were tested with stand-in programs. What did run for real: the Pico SDK built complete images for three boards, clang compiled and ran the logic tests, and clang compiled Cortex-M0+ object files.

## Devices

Settings, then Connected devices. It lists USB devices and the kinds of serial port. It opens no port and drops serial numbers.
