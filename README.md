# ALCHEMAX

**An engineering workspace for hardware that runs on your own computer.** Put an invention on the table, take it apart, and see exactly what has been proven and what has not.

![The Cyberdeck pulled apart on the Workbench, with the engineers standing on its parts](docs/images/workbench.png)

ALCHEMAX is made for people who know software and are starting with hardware. It takes an idea through requirements, parts, wiring, firmware, enclosure, assembly and measurement, and explains the electronics along the way. [Start here if hardware is new to you](docs/GETTING_STARTED.md).

> [!WARNING]
> ALCHEMAX cannot tell you that a circuit is safe. It checks data against rules. Before you connect power, measure, and ask someone with experience when mains voltage, batteries or motors are involved.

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
| Back up everything | `npm run backup` |
| Stop | `Ctrl+C` |

ALCHEMAX was developed and tested on macOS. Linux and Windows are untested.

## The Workbench

The invention is in the middle. Six perspectives show the same project: assembled, exploded, as an architecture, as wiring, as an enclosure, and with its open problems. Pick a part and its real data appears, with the source of each number. You can arrange the drawings, hide parts, pin notes and undo.

![The same Cyberdeck assembled](docs/images/assembled.png)

Sixteen instruments sit below the table. Each says whether its values are calculated, documented, simulated or measured. The question line answers from the project itself where it can.

![Diagnostics with the power budget open below the table](docs/images/instruments.png)

Every project gets its own table, not only the Cyberdeck. [How it works](docs/WORKBENCH.md).

## The engineers

Six engineers live on the invention. An engineer goes to work only when a real job is recorded, and celebrates only after that job has succeeded. Click one to see the current job, the last result and the evidence.

![Bolt has finished an enclosure model while Volt walks over to check the wiring](docs/images/engineers.png)

| Engineer | Work |
| --- | --- |
| Chip | Firmware and microcontrollers |
| Volt | Electrical design, wiring and power |
| Flux | Schematics and PCB |
| Bolt | Mechanical design and fabrication |
| Scout | Components, datasheets and research |
| Probe | Validation, simulation and test evidence |

## From idea to bench

**Check the design.** 29 electrical rules say what they found, why it matters, what to do and what they cannot see. A missing figure is an open question, never a pass.

![An open question about the current of a supply rail, explained](docs/images/checks.png)

**Change it on purpose.** Rules or an AI client propose changes. You see each one before it happens and accept or reject it by itself. Nothing is applied for you.

![A proposal with ten new checks, waiting for a decision](docs/images/proposals.png)

**Build it step by step.** The [assembly guide](docs/ASSEMBLY.md) lists parts, tools, wires, warnings and the readings to take. Only you can finish a step.

![An assembly step with four readings to take](docs/images/assembly.png)

**Write down what you measured.** The [notebook](docs/MEASUREMENTS.md) keeps tolerance, uncertainty and instrument, and never deletes a reading.

![A sample reading within its tolerance](docs/images/readings.png)

**Try a circuit first.** Small circuits run in ngspice, a real circuit simulator.

![An RC filter solved over time](docs/images/circuit.png)

## CYBERDECK, Prototype Zero

A complete starter project: requirements, three concepts, 13 parts, wiring, enclosure, risks, seven stages and nine bench steps. Every requirement is still a proposal, every stage is open, and nothing has been built. [Take the walk through it](docs/CYBERDECK.md).

![The Cyberdeck project page](docs/images/cyberdeck.png)

## What really ran

"Supported" can mean many things, so this table says what happened on the development computer.

| Tool | State | What was proven |
| --- | --- | --- |
| Electrical rules, power budget | Included | Compared with a second model on 8,000 random designs |
| ngspice 45.2 | Included | Real runs, compared with hand calculations |
| Manifold (enclosures) | Included | Real STL files, closed and of the expected size |
| clang logic tests and Cortex-M objects | Real tool | Compiled and run |
| Raspberry Pi Pico SDK 2.3.1 | Real tool | Complete images for three boards, read back and built twice. **Never flashed** |
| OpenSCAD | Real tool | Same size and volume as the built-in geometry |
| Serial monitor | Virtual port only | No real board was connected |
| PlatformIO, Arduino CLI | Stand-in programs | Detection, commands and error reading |
| KiCad ERC, DRC, Gerber | Stand-in programs | KiCad was not installed. The schematic writer has never been opened in it |
| ESP-IDF | Not tested | |

The Pico SDK and OpenSCAD are optional: `npm run tools -- pico openscad` puts checked copies into this folder. ALCHEMAX installs nothing by itself.

## AI, if you want it

![AI clients, their permissions and the local model](docs/images/intelligence.png)

- **MCP server** with 39 tools for Claude Code, Codex, OpenCode and other clients. Configuration files are included.
- **Ollama** for answers and proposals from a model on your own computer.

Everything works without a model. Whatever an AI writes is a suggestion until you accept it. A small local model finished three narrow tasks through the tools. Claude Code was not tested. [What was tested, level by level](docs/AI_INTEGRATIONS.md).

## Your data and security

Everything is in the `data` folder, which git ignores. There is no account, no telemetry and no cloud. The server accepts connections from your own computer only.

- `npm run backup` copies everything and reads it back. A project can also travel as one file. [Backup, restore and moving](docs/PORTABILITY.md)
- A second AI agent reviewed the security, and all ten findings are fixed. **No person has audited it.** [Security](docs/SECURITY.md)

## Limits

- It cannot flash a board or control hardware. That is on purpose.
- No design made with ALCHEMAX has been built yet, and no reading has come from real hardware.
- No electrical engineer has reviewed the rules or the catalogue.
- The table is an illustration. Only the enclosure is drawn to scale.
- The catalogue has 67 parts. It has no prices, because none were checked.
- It cannot read an oscilloscope.

## Tests

| Check | Result for 1.0.0 |
| --- | --- |
| Unit and integration tests | 429 passed |
| Browser tests | 85 passed in Chromium, 74 in Firefox, 74 in WebKit |
| Automatic accessibility check (axe) | No violations on 22 pages |
| Half an hour of steady use, with a crash halfway | 805 actions, 0 problems, memory level |
| Known vulnerabilities (`npm audit`) | 0 |

Details and exact commands are in [TESTING.md](docs/TESTING.md). What is ready and what is not: [Release readiness](docs/RELEASE_READINESS.md).

## Documentation

- **Use it:** [Getting started](docs/GETTING_STARTED.md), [Handover](docs/HANDOVER.md), [Workbench](docs/WORKBENCH.md), [Cyberdeck](docs/CYBERDECK.md), [Assembly](docs/ASSEMBLY.md), [Measurements](docs/MEASUREMENTS.md), [Moving and backup](docs/PORTABILITY.md)
- **Engineering:** [Engineering model](docs/ENGINEERING_MODEL.md), [Electrical audit](docs/ELECTRICAL_AUDIT.md), [Components](docs/COMPONENTS.md), [Firmware](docs/FIRMWARE.md), [PCB](docs/PCB.md), [Mechanical](docs/MECHANICAL.md), [Simulation](docs/SIMULATION.md)
- **Program:** [Architecture](docs/ARCHITECTURE.md), [AI](docs/AI_INTEGRATIONS.md), [Other agent systems](docs/HARNESS_INTEGRATIONS.md), [Security](docs/SECURITY.md), [Testing](docs/TESTING.md), [Third-party software](docs/THIRD_PARTY.md)
- **State:** [Release readiness](docs/RELEASE_READINESS.md), [Roadmap](docs/ROADMAP.md), [Checkpoints](docs/CHECKPOINTS.md), [Changelog](CHANGELOG.md)

## Licence

There is no licence. The code is public to read, and all rights are reserved.
