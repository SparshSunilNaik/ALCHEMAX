# Architecture

ALCHEMAX is one Node.js process, one SQLite file and one folder of project files. The browser shows it. AI clients reach the same data through a second, optional process that speaks MCP.

```
Browser ── HTTP and live events, 127.0.0.1 only ──┐
                                                  ├─ Engine ─ Store ─ data/alchemax.db
AI client ── MCP over stdio ── src/mcp/server.ts ─┘     │            data/projects/<id>/
                                                        ├─ child processes: compilers, KiCad, OpenSCAD
                                                        ├─ locked-down workers: ngspice, Manifold
                                                        └─ Ollama on 127.0.0.1, if it is running
```

## Folders

| Folder | What it holds |
| --- | --- |
| `src/core` | Pure logic with no file or network access: units, power budget, electrical rules, wiring graph, invention drafting, firmware scaffolds, KiCad writer, simulation models, learning topics, event definitions |
| `src/server` | HTTP server, database, project files, job engine, tool detection, process runner, device listing, Ollama, import and export |
| `src/server/workers` | ngspice and Manifold, each run in a short-lived child process |
| `src/mcp` | The MCP server and the list of tools it offers |
| `src/web` | The React interface. `src/web/lab` is the pixel laboratory |
| `catalog` | The component catalogue as JSON |
| `starters` | The Cyberdeck starter project |
| `scripts` | Start, development, catalogue check, scan for private data |
| `test`, `e2e` | Unit and integration tests, browser tests |
| `data` | Your work. Ignored by git |

`src/core` is shared by the server, the MCP server and the interface, so a rule has one implementation.

## Decisions

- **Node runs the TypeScript directly.** The server has no build step. Only the interface is bundled, by Vite.
- **SQLite comes from Node** (`node:sqlite`). There is no native module to compile.
- **A project is one validated document** plus a version number. Saving with an old version number is refused, so two windows cannot overwrite each other silently.
- **Files stay files.** Firmware, KiCad files and artifacts are ordinary files under `data/projects`. The database stores their checksums.
- **Money and electrical values are integers** in minor units and micro-units, so sums are exact.
- **The database upgrades itself.** Migrations are ordered. A copy of the database is made before an upgrade. A database from a newer version is refused, not damaged.

## Events

Every change writes an event in the same transaction as the change. Events, evidence and revisions cannot be updated afterwards; the database itself refuses it.

The browser receives events over one server-sent stream. Each has a sequence number, so a browser that reconnects asks for what it missed. The MCP process writes to the same table, and the app notices through SQLite's `data_version`.

Event types are defined once, in `src/core/events.ts`.

## Jobs

Anything that takes time is a task with the states `queued`, `running`, `succeeded`, `failed` or `cancelled`. Two run at once and twelve can wait. Beyond that, a request is refused. After a crash, tasks that were running are marked failed at the next start.

## The laboratory

`src/web/lab/director.ts` turns events into what each engineer does. It holds no timers that invent progress:

- An engineer works only while a recorded task is running.
- An engineer celebrates only after `task.finished` says it succeeded.
- When the connection drops, the lab says so and stops showing work.

`sprites.ts` and `scene.ts` draw everything with code on a canvas. There are no image files. The names and buttons on top of the canvas are normal HTML, so a keyboard and a screen reader can use them. With reduced motion switched on, nobody walks, but results still show.
