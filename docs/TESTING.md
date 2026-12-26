# Testing

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Types, unit and integration tests, build, scan for private data |
| `npm run e2e` | Browser tests in Chromium, Firefox and WebKit |
| `npx playwright install` | Downloads the test browsers. Needed once |
| `node scripts/check-catalog.ts` | Checks the component catalogue |
| `npm run measure` | Measures speed and memory, in about 30 seconds |
| `npm audit` | Looks for known vulnerabilities |

Tests use temporary data folders. They never touch `data`, and they need no network, no hardware and no model.

## Results for 0.9.0

Run on 26 December 2026 on macOS, Apple M4, Node 26.15.1.

| Check | Result |
| --- | --- |
| Types | No errors |
| Unit and integration | 229 passed, 0 failed |
| Chromium | 35 passed, 0 failed |
| Firefox | 23 passed, 0 failed |
| WebKit | 23 passed, 0 failed |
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
- **Laboratory**: engineers act only on recorded events, never celebrate early, replay starts nothing, reduced motion, lost connection

## What is not covered

- PlatformIO, Arduino CLI, KiCad, OpenSCAD and Ollama are replaced by stand-in programs in the tests. Ollama was also tried by hand with a real model.
- ESP-IDF builds have not run at all.
- Linux and Windows
- Real hardware of any kind
- A person using a screen reader

## Speed

| Measurement | Result |
| --- | --- |
| Start | 114 ms, or 128 ms with a new data folder |
| Facility drawn, files already cached | 50 ms |
| From a change to its event in the browser | 3 ms |
| All rules and budgets on the Cyberdeck | 0.6 ms |
| ngspice RC run | 365 ms |
| Cyberdeck enclosure model | 91 ms |
| Laboratory open | 60 frames per second, main thread 5 % busy |
| Server | 136 MB memory, 0.1 % of one core with one window open |
| Page | 20 MB JavaScript heap, 411 kB main script before compression |

These are medians from one computer and a headless browser. Yours will differ.
