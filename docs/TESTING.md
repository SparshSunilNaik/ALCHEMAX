# Testing

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Types, unit and integration tests, build, scan for private data |
| `npm run e2e` | Browser tests in Chromium, Firefox and WebKit |
| `npx playwright install` | Downloads the test browsers. Needed once |
| `node scripts/check-catalog.ts` | Checks the component catalogue |
| `npm run measure` | Measures speed and memory, in about a minute |
| `npm audit` | Looks for known vulnerabilities |

Tests use temporary data folders. They never touch `data`, and they need no network, no hardware and no model.

## Results for 0.9.1

Run on 26 December 2026 on macOS, Apple M4, Node 26.15.1.

| Check | Result |
| --- | --- |
| Types | No errors |
| Unit and integration | 265 passed, 0 failed |
| Chromium | 64 passed, 0 failed |
| Firefox | 52 passed, 0 failed |
| WebKit | 52 passed, 0 failed |
| Accessibility, axe on 19 pages | No violations |
| Page width at 390, 820 and 1920 px | Nothing runs off the side |
| Catalogue | 49 parts, 0 problems |
| `npm audit` | 0 vulnerabilities |
| Scan for private data, all commits | Nothing found |

The accessibility and page width tests run in Chromium only.

## What is covered

- **Calculations**: units, rounding, budgets, regulators, and each electrical rule with good and bad designs
- **Durability**: restart, interrupted jobs, conflicting edits, migrations, export and import, damaged files
- **Tools**: missing, outdated, broken, slow, too much output, cancelled
- **Real programs**: clang logic tests, Cortex-M objects, the macOS sandbox, ngspice, Manifold
- **Security**: session key, foreign sites and hosts, path escapes, symbolic links, imported projects, permissions
- **MCP**: real server process, permissions, limits, marking of AI suggestions
- **Table**: selection, perspectives, separation, saved and damaged layouts, project switching, empty and very large projects, wiring mistakes shown everywhere
- **Instruments and questions**: sources of values, no signal before one is recorded, answers without a model, marking of model answers
- **Engineers**: act only on recorded events, never celebrate early, stand on no name or control, replay starts nothing, reduced motion, no frames at rest, lost connection

## What is not covered

- `test/image.test.ts` uses the real Pico SDK and the real OpenSCAD when `.tools` holds them, and skips those tests elsewhere.
- PlatformIO, Arduino CLI, KiCad and Ollama are replaced by stand-in programs in the tests. Ollama was also tried by hand with a real model.
- ESP-IDF builds have not run at all.
- Linux and Windows
- Real hardware of any kind
- A person using a screen reader

## Speed

| Measurement | Result |
| --- | --- |
| Start | 118 ms, or 134 ms with a new data folder |
| Workbench drawn, files already cached | 67 ms |
| From a change to its event in the browser | 2.5 ms |
| All rules and budgets on the Cyberdeck | 0.6 ms |
| ngspice RC run | 342 ms |
| Cyberdeck enclosure model | 94 ms |
| Pulling the invention apart | 60 frames per second |
| Focus mode at rest | No frames, main thread 0 % busy |
| Living mode | Main thread 3.8 % busy |
| Server | 116 MB memory, 0.8 % of one core with one window open |
| Page | 23 MB JavaScript heap, 488 kB main script before compression |

These are medians from one computer and a headless browser. Yours will differ.
