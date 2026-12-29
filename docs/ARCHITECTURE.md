# Architecture

ALCHEMAX is one Node.js process, one SQLite file and one folder of project files. The browser shows it. AI clients reach the same data through a second, optional process that speaks MCP.

```
Browser ── HTTP and live events, 127.0.0.1 only ──┐
                                                  ├─ Engine ─ Store ─ data/alchemax.db
AI client ── MCP over stdio ── src/mcp/server.ts ─┘     │            data/projects/<id>/
                                                        ├─ child processes: compilers, KiCad, OpenSCAD
                                                        ├─ locked-down workers: ngspice, Manifold, documents
                                                        └─ Ollama on 127.0.0.1, if it is running
```

## Folders

| Folder | What it holds |
| --- | --- |
| `src/core` | Pure logic with no file or network access: units, power budget, electrical rules, wiring graph, invention drafting, firmware scaffolds, KiCad writer, simulation models, learning topics, event definitions, the scene on the table, the reader for sentences, the planner, reading specifications from text, telling models apart, comparing parts, readiness |
| `src/server` | HTTP server, database, project files, job engine, tool detection, process runner, device listing, Ollama, import and export |
| `src/server/research` | Search services, guarded web requests, the copy of read documents, and parts under review |
| `src/server/workers` | ngspice, Manifold, and the readers for documents and product lists, each run in a short-lived child process |
| `src/mcp` | The MCP server and the list of tools it offers |
| `src/web` | The React interface. `table` is the invention table with its inspector and instruments, `crew` the engineers, `pages` the workbench pages, `ui` shared parts |
| `catalog` | The component catalogue as JSON |
| `starters` | The Cyberdeck starter project and two fictional samples |
| `scripts` | Start, development, backup and restore, optional tools, catalogue check, measurements, endurance and local model tests, scan for private data |
| `test`, `e2e` | Unit and integration tests, browser tests |
| `data` | Your work. Ignored by git |

`src/core` is shared by the server, the MCP server and the interface, so a rule has one implementation.

## The workbenches of 1.4 to 1.8

Mechanics, the laboratory, fabrication and firmware are not programs of their own. Each is one area of the same design, and follows the same four rules.

| | Mechanics | Laboratory | Fabrication | Firmware |
| --- | --- | --- | --- | --- |
| Where it lives in a design | `mechanical`, beside the older `enclosure` | `lab` | `fab` | `firmware`, and files beside the design |
| Its rules and operations | `core/mech.ts` | `core/lab.ts` | `core/fab.ts`, `core/bom.ts`, `core/fabassembly.ts` | `core/fwplan.ts` |
| How a change arrives | A proposal item `mech.do` | A proposal item `lab.do` | A proposal item `fab.do` | Proposal items `firmware.file`, each with the checksum of what it replaces |
| Its routes | `server/areas/mech.ts` | `server/areas/lab.ts` | `server/areas/fab.ts` | `server/areas/firmware.ts` |
| Its sentences | `core/mechwords.ts` | `core/labwords.ts` | `core/fabwords.ts` | `core/fwwords.ts` |

1. **A part is one thing everywhere.** Its reference (`U1`, `SW2`) is the same in the wiring, on a mechanical body, in a pin of the firmware, in a line of the bill of materials, in a step and in a reading.
2. **An area changes only through a proposal** that the owner accepts item by item, or through the owner's own edit on its page. An operation says what it was worked out from (`touches…`), so that it is refused when that has changed, and what it left behind (`entries…`), so that undoing it can be seen. `core/proposal.ts`, `core/basis.ts` and `core/trace.ts` call these and know nothing else about an area.
3. **Another program cannot propose in these areas.** The 59 tools for AI clients are unchanged, and the store refuses the three new kinds of items from a client or a model.
4. **A sentence reaches a workbench in one place,** `bench()` in `server/talk.ts`, and only when the whole sentence is a plain order that one of the readers knows. Everything else is read as before.

Across the areas, `core/unified.ts` answers where a part appears, what a change makes stale, how far an invention has come in thirteen stages, and what is not verified. `core/inventplan.ts` works out one plan for all areas from a drafted design. `core/package.ts` writes everything into one checked file. None of the three stores anything.

## Decisions

- **Node runs the TypeScript directly.** The server has no build step. Only the interface is bundled, by Vite.
- **SQLite comes from Node** (`node:sqlite`). There is no native module to compile.
- **A project is one validated document** plus a version number. Saving with an old version number is refused, so two windows cannot overwrite each other silently.
- **Files stay files.** Firmware, KiCad files and artifacts are ordinary files under `data/projects`. The database stores their checksums.
- **Money and electrical values are integers** in minor units and micro-units, so sums are exact.
- **The database upgrades itself.** Migrations are ordered. A copy of the database is made before an upgrade. A database from a newer version is refused, not damaged.

- **Changes can be proposed, undone and compared.** A proposal is a list of typed operations that are applied in one transaction. Undo stores the document before and after each edit. Neither touches evidence, readings or the bench log.
- **Outside programs run closed.** On macOS, compilers and OpenSCAD work on copies in a sandbox that refuses everything it does not name. See [SECURITY.md](SECURITY.md).
- **Reading the web is a separate, narrow path.** One module makes every outside request, checks the address after the name is looked up, and limits size and time. A closed process turns a page into text. Rules then find statements, and a person approves them. Nothing from a page is run or shown as a page.
- **Backups are checked copies**, taken while the program runs. See [PORTABILITY.md](PORTABILITY.md).

## From a sentence to a decision

A sentence is read by rules, turned into a plan of known tools, run with limits, and answered with blocks that the interface draws. A change ends in a proposal. The parts are `intent.ts`, `refer.ts`, `planner.ts` and `talk.ts` in `src/core`, and `registry.ts`, `orchestrator.ts`, `minds.ts` and `talk.ts` in `src/server`. [WORKFLOWS.md](WORKFLOWS.md) describes them. AI clients do not use this path.

Before anything goes to a model or another program, `context.ts` picks what the task needs and `secrets.ts` takes out passwords and keys. `finding.ts` in `src/core` decides whether a quote from another program may carry a plain value. `volts.ts` names a voltage that is too high for the design before any answer. `forbid.ts` tells whether a sentence about a change wants it, forbids it or leaves it open. They call the 54 tools directly, under the same rules for changes.

## Events

Every change writes an event in the same transaction as the change. Events, evidence and revisions cannot be updated afterwards; the database itself refuses it.

The browser receives events over one server-sent stream. Each has a sequence number, so a browser that reconnects asks for what it missed. The MCP process writes to the same table, and the app notices through SQLite's `data_version`.

Event types are defined once, in `src/core/events.ts`.

## Jobs

Anything that takes time is a task with the states `queued`, `running`, `succeeded`, `failed` or `cancelled`. Two run at once and twelve can wait. Beyond that, a request is refused. After a crash, tasks that were running are marked failed at the next start.

Events also carry a `room`, a label from 0.9.0. It is kept so that old history can still be read. The interface does not use it.

## The Workbench

The table, the instruments and the engineers only show what the store and the events contain. They add no data of their own. Layout preferences live in the browser, not in the project. [WORKBENCH.md](WORKBENCH.md) describes the scene model, the places where engineers stand and the rules they follow.

Everything is drawn with code, as SVG or on small canvases. There are no image files. Parts, names and engineers are focusable, so a keyboard and a screen reader can use them.
