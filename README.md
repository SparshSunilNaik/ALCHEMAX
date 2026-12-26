# ALCHEMAX

**An engineering workspace for hardware that runs on your own computer.** Put an invention on the table, take it apart, and see exactly what has been proven and what has not.

![The Cyberdeck pulled apart on the Workbench, with the engineers standing on its parts](docs/images/workbench.png)

ALCHEMAX is made for people who know software and are starting with hardware. It takes an idea through requirements, parts, wiring, firmware, enclosure and tests. It explains the electronics along the way.

> [!WARNING]
> ALCHEMAX cannot tell you that a circuit is safe. It checks data against rules. Before you connect power, measure, and ask someone with experience when mains voltage, batteries or motors are involved.

## The Workbench

The invention is in the middle. Six perspectives show the same project: assembled, exploded, as an architecture, as wiring, as an enclosure, and with its open problems. Pick a part and its real data appears, with the source of each number.

![The same project as an architecture diagram, with the front panel selected](docs/images/architecture.png)

Below the table are thirteen instruments, from a power budget to a simulated oscilloscope. Each says whether its values are calculated, documented, simulated or measured. The question line answers from the project itself where it can.

![Diagnostics with a recorded simulation on the scope](docs/images/instruments.png)

Every project gets its own table, not only the Cyberdeck. [How it works](docs/WORKBENCH.md).

## The engineers

Six engineers live on the invention. An engineer goes to work only when a real job is recorded, and celebrates only after that job has succeeded. When they sit, wave or stroll, they are passing the time. Click one to see the current job, the last result, the last failure and the evidence.

| Engineer | Work |
| --- | --- |
| Chip | Firmware and microcontrollers |
| Volt | Electrical design, wiring and power |
| Flux | Schematics and PCB |
| Bolt | Mechanical design and fabrication |
| Scout | Components, datasheets and research |
| Probe | Validation, simulation and test evidence |

## What it does

- **Invention Studio** turns a sentence into requirements, parts, wiring and open questions. It uses rules, so it needs no AI.
- **Electronics** has an interactive wiring planner, a power budget and 29 electrical rules that show their reasoning.
- **Firmware** writes scaffolds, runs logic tests on your computer and calls PlatformIO or Arduino CLI if you have them.
- **Fabrication** builds a printable enclosure (STL and OpenSCAD) and writes KiCad schematics.
- **Components** has 49 exact parts. Each number shows its source, and unknown values stay unknown.
- **Experiments** runs formulas, small models and ngspice, and records your real measurements.
- **Guide** explains 19 topics at beginner, intermediate or advanced level.
- **CYBERDECK, Prototype Zero** is a complete starter project. [Take the walk through it](docs/CYBERDECK.md).

## Start

You need [Node.js](https://nodejs.org) 24 or newer.

```
git clone https://github.com/SparshSunilNaik/ALCHEMAX.git
cd ALCHEMAX
npm install
npm start
```

Your browser opens at `http://127.0.0.1:4747`. For another browser, use the link that the terminal prints. It contains your session key, so keep it private.

| Task | Command |
| --- | --- |
| Start without opening a browser | `npm start -- --no-open` |
| Use another port | `ALCHEMAX_PORT=5000 npm start` |
| Keep data in another folder | `ALCHEMAX_DATA=/path/to/folder npm start` |
| Stop | `Ctrl+C` |

ALCHEMAX was developed and tested on macOS. Linux and Windows are untested.

## Optional tools

ngspice and the solid modeller are included. ALCHEMAX finds these if you install them, and says plainly when they are missing: a C++ compiler, PlatformIO, Arduino CLI, ESP-IDF, KiCad, OpenSCAD, FreeCAD and Ollama. It never installs anything itself.

## AI, if you want it

- **MCP server** with 33 tools for Claude Code, Codex, OpenCode and other clients. Configuration files are included.
- **Ollama** for suggestions from a model on your own computer.

Whatever an AI writes is marked as a suggestion until you accept it. [What was tested, and what was not](docs/AI_INTEGRATIONS.md).

## Your data

Everything is in the `data` folder, which git ignores. There is no account, no telemetry and no cloud. The server accepts connections from your own computer only. To move a project, export it as one file.

`npm run backup` copies everything and reads it back. [How to restore it](docs/PORTABILITY.md).

## Tests

| Check | Result for 0.9.1 |
| --- | --- |
| Unit and integration tests | 265 passed |
| Browser tests | 64 passed in Chromium, 52 in Firefox, 52 in WebKit |
| Accessibility (axe) | No violations on any page |
| Known vulnerabilities (`npm audit`) | 0 |

Details and exact commands are in [TESTING.md](docs/TESTING.md).

## Limits

- It cannot flash a board or control hardware. That is on purpose.
- KiCad, PlatformIO and Arduino CLI were tested with stand-in programs, not the real ones.
- No design made with ALCHEMAX has been built yet.
- Simulation covers six small models, not your own circuits.
- The table is an illustration. Only the enclosure is drawn to scale.
- It cannot read an oscilloscope or a serial port yet.

## Documentation

[Handover](docs/HANDOVER.md), [Workbench](docs/WORKBENCH.md), [Architecture](docs/ARCHITECTURE.md), [Engineering model](docs/ENGINEERING_MODEL.md), [Components](docs/COMPONENTS.md), [Firmware](docs/FIRMWARE.md), [PCB](docs/PCB.md), [Mechanical](docs/MECHANICAL.md), [Simulation](docs/SIMULATION.md), [AI](docs/AI_INTEGRATIONS.md), [Other agent systems](docs/HARNESS_INTEGRATIONS.md), [Cyberdeck](docs/CYBERDECK.md), [Security](docs/SECURITY.md), [Testing](docs/TESTING.md), [Release readiness](docs/RELEASE_READINESS.md), [Roadmap](docs/ROADMAP.md), [Third-party software](docs/THIRD_PARTY.md), [Checkpoints of 0.9.1](docs/CHECKPOINTS.md), [Changelog](CHANGELOG.md)

## Licence

There is no licence. The code is public to read, and all rights are reserved.
