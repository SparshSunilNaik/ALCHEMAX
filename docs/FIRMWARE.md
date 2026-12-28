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

## Limits on builds

- Logic tests run in a temporary folder. On macOS a closed sandbox lets them read system folders and their own folder only, and blocks the network and other programs. **On Linux and Windows there is no such sandbox**, and tests run with your normal rights.
- PlatformIO, Arduino CLI and ESP-IDF run with your normal rights, because they need their toolchains.
- PlatformIO can download several hundred MB. A build is refused until you allow downloads for that build.
- An imported project cannot be built until you mark it as trusted. Building can run code that came with it.

## Status of the outside tools

PlatformIO, Arduino CLI and ESP-IDF were not installed on the development computer. For PlatformIO and Arduino CLI, detection, commands and error parsing were tested with stand-in programs. What did run for real: the Pico SDK built complete images for three boards, clang compiled and ran the logic tests, and clang compiled Cortex-M0+ object files.

## Devices

Settings, then Connected devices. It lists USB devices and the kinds of serial port. It opens no port and drops serial numbers.
