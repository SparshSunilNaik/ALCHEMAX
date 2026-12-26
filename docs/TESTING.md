# Testing

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Types, unit and integration tests, build, scan for private data |
| `npm run e2e` | Browser tests in Chromium, Firefox and WebKit |
| `npx playwright install` | Downloads the test browsers. Needed once |
| `node scripts/check-catalog.ts` | Checks the component catalogue |
| `npm run measure` | Measures speed and memory, in about a minute |
| `node scripts/endurance.ts 31` | Uses a temporary copy for 31 minutes and restarts it halfway |
| `npm run local-model` | Gives a model in Ollama three small tasks on a fictional project |
| `npm run tools -- pico openscad` | Fetches optional tools, so that their tests run too |
| `npm audit` | Looks for known vulnerabilities |

Tests use temporary data folders. They never touch `data`, and they need no network, no hardware and no model.

## Results for 1.1.0

Run on 26 December 2026 on macOS, Apple M4, Node 26.15.1.

| Check | Result |
| --- | --- |
| Types | No errors |
| Unit and integration | 567 passed, 0 failed |
| Chromium | 112 passed, 0 failed |
| Firefox | 100 passed, 0 failed |
| WebKit | 99 passed, 0 failed |
| Accessibility, axe on 22 pages | No violations |
| Page width at 390, 820 and 1920 px | Nothing runs off the side |
| Catalogue | 67 parts, 0 problems |
| `npm audit` | 0 vulnerabilities |
| Scan for private data, all commits | Nothing found |

The accessibility and page width tests run in Chromium only. Seven of the unit tests need the optional Pico SDK or OpenSCAD. Without them these tests are skipped, so a fresh clone reports 560 passed and 7 skipped. One keyboard test does not run in WebKit, because Safari reaches buttons with the Tab key only after a system setting is changed.

The browser tests use a made-up internet. Real pages were read by hand, as described in [Component Intelligence](COMPONENT_INTELLIGENCE.md#what-came-out-for-the-raspberry-pi-5-and-a-raspberry-pi-3-model-b).

## Steady use

With 1.1.0, a script used a temporary copy for 10 minutes: 258 actions, 0 problems. Server memory went from 129 to 128 MB and page memory from 6.9 to 6.7 MB. The server was killed halfway and started again, and the open window went on working.

The longer run was made with 1.0.0. A script used a fresh clone for 31 minutes with a fictional project: editing, undo, rules, circuits, enclosures, every kind of page, and an AI client reading and writing. Halfway it killed the server and started it again.

| | Start | End |
| --- | --- | --- |
| Actions | 0 | 805 |
| Problems | 0 | 0 |
| Server memory | 136 MB | 138 MB |
| Page memory, after clean-up | 6.8 MB | 6.6 MB |
| Database | 4.7 MB | 7.9 MB |
| Rules, 95 % faster than | 4 ms | 4 ms |

"Start" is after two minutes. The open window kept working after the restart. The database grows because evidence and events are never deleted. Half an hour does not show what happens after days.

## What is covered

- **Calculations**: units, rounding, budgets, regulators, and each electrical rule with good and bad designs
- **Electrical rules**: 8,000 random designs compared with a second model of the same circuit
- **Work at the bench**: assembly log, readings, uncertainty, striking out, proposals item by item, undo
- **Component research**: telling models apart, reading tables and sentences, damage limits, contradictions, who published a page, searches that fail, newer copies, working offline
- **Web safety**: private addresses, changing names, redirects, sizes, time limits, packed bombs, scripts in pages, addresses offered to AI clients
- **Replacement**: every kind of consequence, partial acceptance, undo, old results
- **Owned parts, guided start, next steps, search by task**
- **Walkthrough**: one test for each serious problem that the usability walkthrough found
- **Backup**: a full cycle with every kind of record, damaged and tampered backups, data from 0.9.0, 0.9.1 and 1.0.0
- **Serial monitor**: a virtual port, never a board
- **Durability**: restart, interrupted jobs, conflicting edits, migrations, export and import, damaged files
- **Tools**: missing, outdated, broken, slow, too much output, cancelled
- **Real programs**: clang logic tests, Cortex-M objects, the macOS sandbox, ngspice, Manifold
- **Security**: session key, foreign sites and hosts, path escapes, symbolic links, imported projects, permissions
- **MCP**: real server process, permissions, limits, marking of AI suggestions
- **Table**: selection, perspectives, separation, saved and damaged layouts, project switching, empty and very large projects, wiring mistakes shown everywhere
- **Instruments and questions**: sources of values, no signal before one is recorded, answers without a model, marking of model answers
- **Engineers**: act only on recorded events, never celebrate early, stand on no name or control, replay starts nothing, reduced motion, no frames at rest, lost connection

## What is not covered

- PlatformIO, Arduino CLI, KiCad and Ollama are replaced by stand-in programs in the tests. Ollama was also tried by hand with a real model.
- ESP-IDF builds have not run at all.
- Brave Search and SearXNG answer from made-up data. Marginalia was asked for real and mostly refused.
- Linux and Windows
- Real hardware of any kind
- A person using a screen reader

## Speed

| Measurement | Result |
| --- | --- |
| Start | 146 ms, or 155 ms with a new data folder |
| Workbench drawn, files already cached | 67 ms |
| From a change to its event in the browser | 2.2 ms |
| All rules and budgets on the Cyberdeck | 0.7 ms |
| ngspice RC run | 360 ms |
| Cyberdeck enclosure model | 91 ms |
| Pulling the invention apart | 60 frames per second |
| Focus mode at rest | No frames, main thread 0 % busy |
| Living mode | Main thread 3.5 % busy |
| Server | 122 MB memory, 0.6 % of one core with one window open |
| Page | 23 MB JavaScript heap, 583 kB main script before compression |

These are medians from one computer and a headless browser. Yours will differ.
