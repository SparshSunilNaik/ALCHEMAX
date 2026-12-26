# Checkpoints

## 1.1.0

Component Intelligence and a clearer way through the workspace. Each checkpoint is tested, committed and pushed before the next one starts.

| # | Checkpoint | Commit | Checked | Left open |
| --- | --- | --- | --- | --- |
| 1 | Baseline and usability audit: repository, tags and data verified, data backed up, [findings and step counts](UX_AUDIT.md) recorded before any change | `5883627` | 429 unit tests, 233 browser tests in three engines, every main page looked at in a browser | A review by the developer, not research with people |
| 2 | Research providers: a guarded reader for outside pages, lists from 14 makers and shops searched on this computer, Wikidata, Marginalia, optional Brave and SearXNG, provider status, a record of every request, review records and database schema 4 | `f329736` | 29 new tests with a made-up internet. Real run: 51,468 list entries in 21 s, the official Raspberry Pi 3 Model B page and power table read | Marginalia is often out of free answers. Brave and SearXNG were tested with made-up answers only. No interface yet |
| 3 | Web research and document reading in the interface: one search over library and outside sources, a question when a name fits several parts, pages, PDF datasheets and files read into a review, a page about every source and every request | `b9186d7` | 458 unit tests, 60 browser tests in three engines. Walked through with the real Raspberry Pi site in a throwaway app | Browser tests with a made-up internet follow with checkpoint 4 |
| 4 | Review and provenance: every value keeps its document, place and wording, contradictions need a decision, a local model may only point at lines that exist, researched parts travel with project files, three add-ons say which computers they are made for | `992fdac` | 461 unit tests, 231 browser tests in three engines, 12 more after a fix for quick clicks that were lost. Data from 0.9.0, 0.9.1 and 1.0.0 brought forward | The local model has only been tried with made-up answers so far |
| 5 | Comparison and replacement: every consequence of a new part on wires, supply, add-ons, size, code, requirements, steps and evidence, as a list you accept item by item. Two new rules for add-ons and plugs | NEXT | 477 unit tests, 249 browser tests in three engines. A freeze of Safari's engine on long proposals was found and fixed | Mounting holes are not in the library, so they are always reported as unknown |

## 1.0.0

Each checkpoint is tested, committed and pushed before the next one starts.

| # | Checkpoint | Commit | Checked | Left open |
| --- | --- | --- | --- | --- |
| 1 | Baseline: repository, tag and project data verified, database backed up and compared | `5a2b67f` | 265 unit tests, 168 browser tests in three engines | KiCad, PlatformIO, Arduino CLI, ESP-IDF, OpenSCAD and FreeCAD are not installed. Rosetta is missing, so Intel-only toolchains cannot run |
| 2 | Electrical audit: 29 rules, coverage of every rule, limits stated, [findings](ELECTRICAL_AUDIT.md) | `c65ed58` | 313 unit tests including 8,000 random designs compared with a second model, 168 browser tests in three engines | Not reviewed by an electrical engineer |
| 3 | Data foundation: undo, proposals, assembly log, notebook, comparison, circuits, serial monitor, limits per pin, 18 new parts | `ef7a344` | 377 unit tests, databases from 0.9.0 and 0.9.1 upgraded, circuits compared with hand calculations, serial read from a virtual port | No interface for these yet |
| 4 | Invention Table: arrange and turn drawings, hide and isolate, layers, pinned notes, dimensions, undo, comparison of revisions | `0fde47a` | Browser tests in three engines, unit tests | Positions are illustrations and are stored apart from every dimension |
| 5 | Drawings and engineers: new part drawings, contact shadows, 120 parts, visits, reactions to recorded events, pace control | `7111515` | Browser tests in three engines, screenshots inspected | A part without a drawing stays a dashed box |
| 6 | Work surfaces: review of proposals item by item with a preview, an assembly guide only the owner can tick, a measurement notebook with uncertainty and striking out, a serial monitor that only listens, a circuit builder. Shared by the table and the pages | `56a128c` | 384 unit tests; 8 new browser tests, and the table, tools, work and look tests, in three engines | The serial monitor was tested with a virtual port, never with a board |
| 7 | Real tools: complete firmware images for three Pico boards, read back and built twice; OpenSCAD compared with the built-in geometry; `npm run tools` with pinned checksums | `3833334` | 402 unit tests, of which 9 use the real toolchains | Images were never flashed. KiCad needs a 1.5 GB download and was not installed |
| 8 | Cyberdeck plan: stages A to G, bench steps with parts, wires, readings and conditions, sourcing worksheet, damage limits told apart from recommended ranges in comparisons | `2f4ec5a` | 403 unit tests, bench, work and look tests in three engines | No requirement was accepted, no price or size was invented, no stage is closed |
| 9 | Portability: project file version 2, checked backups while running, restore that never overwrites, integrity check in the interface | `201aa73` | A fictional project with every kind of record comes back identical. Data from 0.9.0 and 0.9.1 restores and migrates. Damaged, tampered and unfinished backups are refused | Backups are not encrypted |
| 10 | Security review by a second agent with all ten findings fixed, closed build sandbox, API and AI tool tests, first tasks finished by a local model, endurance script | `b637c40` | One test for each finding, 5 new API tests, 3 new tests of AI tools | No person has audited ALCHEMAX. The endurance run is in checkpoint 12 |
| 11 | Polish and documentation: every finding explains why it matters, captions keep clear of labels, new README with eleven pictures, guides for getting started, assembly and measurement | `8d5373d` | 429 unit tests, 233 browser tests in three engines, every picture inspected. A race that could bring an old state back was found and fixed | |
| 12 | Release 1.0.0: figures from the endurance and speed runs, everything verified again on the tagged commit | Tag `v1.0.0` | 429 unit tests, 233 browser tests in three engines, 31 minutes of steady use, fresh clone, history scan, `npm audit` | [Not proven](RELEASE_READINESS.md#not-proven) |

## 0.9.1

The redesign from the pixel facility to the Engineering OS, in the order it was built. Each checkpoint was tested, committed and pushed before the next one began. A commit cannot contain its own hash, so each hash is entered with the following checkpoint.

| # | Checkpoint | Commit | Checked | Left open |
| --- | --- | --- | --- | --- |
| 0 | Released 0.9.0, the starting point | `59d1ef6` | Full suite | |
| 1 | Baseline: code read, project data backed up, tests recorded | `6ef14fd` | 229 unit and integration tests, 35 Chromium, 23 Firefox and 23 WebKit tests passed | The facility is still the home page |
| 2 | Design foundation: new palette, type, surfaces and shell | `c329825` | 229 unit tests, 35 Chromium tests, chart colours validated on the new surface | The facility is still the home page |
| 3 | Invention Table: scene model, part drawings, exploded view, selection, inspector, saved layout, two fictional samples | `52bb728` | 253 unit tests, 44 Chromium tests, screenshots at 1440, 1024 and 390 px with three projects | Engineers and instruments are not on the table yet |
| 4 | Six perspectives on one project: Assembly, Exploded, Architecture, Electrical, Fabrication to scale and as exported, Diagnostics. Also a missed hazard fixed: 5 V wired to a 3.3 V input is now an error | `057ef99` | 254 unit tests, table tests in three browsers | |
| 5 | Six engineers on the invention: they stand on parts, follow every perspective, and go to work only for recorded jobs. The facility is gone. Also fixed: a cut-off reply crashed the Workbench (`5c05121`) | `c56d496` | 259 unit tests, 123 browser tests in Chromium, Firefox and WebKit | |
| 6 | Engineering OS: thirteen instruments under the table, a question line that calculates its answer from the project and marks model words as unchecked, resizable panels remembered for each project | `071c3fc` | 264 unit tests, 147 browser tests in three engines, one real answer from a local model | Live serial and real oscilloscope capture are not built, and the instruments say so |
| 7 | Any project on the table: the two fictional samples can be added from Projects, and empty, drafted and very large projects are tested in all six perspectives and all instruments. Engineers never stand on names | `615a6ef` | 265 unit tests, 165 browser tests in three engines | |
| 8 | Workbench pages match the table: ruled sheets instead of cards, compact headers with a way back to the table, plain diagram boxes, calmer 3D colours, phone layouts | `034b18b` | 265 unit tests, 165 browser tests in three engines, every page inspected at 1440 px and the main ones at 390 px | |
| 9 | Quality assurance: nothing is drawn at rest, instruments load on demand, short windows fit, the check command works in a fresh clone | `c8a0ef5` | 265 unit tests, 168 browser tests in three engines, 0 known vulnerabilities, 49 catalogue parts without problems, history scan clean, a copy of the real project data opened unchanged | |
| 10 | Release preparation: version 0.9.1, new README and pictures, Workbench guide, changelog, updated documents | Tag `v0.9.1` | 265 unit tests, 168 browser tests in three engines, 33 MCP tools from the real server process, public scan clean | Real hardware, Linux and Windows remain untested |
