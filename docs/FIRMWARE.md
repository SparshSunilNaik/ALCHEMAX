# Firmware

ALCHEMAX writes, checks and compiles firmware. **It cannot flash a board.** There is no upload function in the program.

## Frameworks

| Framework | Checked here with | Full build needs |
| --- | --- | --- |
| Portable C++ | logic tests, Cortex-M object compile | nothing else |
| Pico SDK (C) | logic tests, Cortex-M object compile | the Pico SDK, run outside ALCHEMAX |
| PlatformIO with Arduino | logic tests | PlatformIO |
| Arduino sketch | logic tests | Arduino CLI and a board core |
| ESP-IDF | logic tests | ESP-IDF |
| MicroPython | syntax check | a board |

"Set up" writes a scaffold. Files that already exist are left alone. `pins.h` is generated from the wiring, so pin numbers come from one place.

## Stages

The workbench shows each stage separately: source written, logic tested on this computer, objects compiled, firmware compiled, simulated, flashed, tested on hardware. One never implies the next. Simulation and flashing are not part of this version. A stage goes back to "not proven" when you change the code after it.

## Limits on builds

- Logic tests run in a temporary folder. On macOS the system sandbox blocks the network, writing elsewhere and reading the rest of your home folder. **On Linux and Windows there is no such sandbox**, and tests run with your normal rights.
- PlatformIO, Arduino CLI and ESP-IDF run with your normal rights, because they need their toolchains.
- PlatformIO can download several hundred MB. A build is refused until you allow downloads for that build.
- An imported project cannot be built until you mark it as trusted. Building can run code that came with it.

## Status of the outside tools

PlatformIO, Arduino CLI and ESP-IDF were not installed on the development computer. For PlatformIO and Arduino CLI, detection, commands and error parsing were tested with stand-in programs. No real firmware image has been built by ALCHEMAX yet.

What did run for real: clang compiled and ran the logic tests, and clang compiled Cortex-M0+ object files.

## Devices

Settings, then Connected devices. It lists USB devices and the kinds of serial port. It opens no port and drops serial numbers.
