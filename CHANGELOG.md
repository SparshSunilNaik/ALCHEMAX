# Changelog

## 1.1.0, 26 December 2026

ALCHEMAX no longer ends at its own parts list, and it shows the way. The table, the six engineers, your projects and the 39 tools from 1.0 stay.

New:

- **Component Intelligence.** Search the product lists of 14 makers, shops and registries, paste an address, or open a PDF. Every number keeps its wording, place and publisher, and only what you approve is saved. [How it works](docs/COMPONENT_INTELLIGENCE.md)
- **Exact models.** When a name fits several boards, you are asked, with ways to tell them apart. Nothing is guessed
- **Replace a part.** A comparison shows what is lost, what needs work and what nobody knows. It becomes a proposal, and undo opens it again
- **What a change affects.** Results that no longer fit the design are marked, and the difference is shown after each edit
- **What you own**, with condition, place, price and readings, import and export, what a project still needs, and what you could build
- **A guided start** that asks about your parts, limits and money, and compares boards
- **What to do next** and where the project stands, worked out from the project, without a percentage
- **Guided and Advanced.** Guided shows the most used instruments first. It never hides a warning
- **One search** that understands tasks, on `Cmd K` or `Ctrl K`
- The same actions on every selected part, and a supply that can be chosen wherever a part is seen
- 9 more tools for AI clients, and 2 more electrical rules, for plugs that do not fit and add-ons made for another computer

Corrected:

- The power budget said that a rail "fits" although the peak current of a part was unknown. It now says "at least" and "cannot be judged yet"
- A finding on the Electronics page needed two clicks to open
- The keyboard lost its place after many actions
- Parts in an imported project count as claims, not as verified
- All findings of a security review in three rounds. [Details](docs/SECURITY.md#review-before-11)

Not reached: a keyword search of the whole web that works dependably without your own key. Not proven: nothing has been built, flashed or measured on real hardware.

## 1.0.0, 26 December 2026

The Workbench and the engineers stay as they are. Everything around them goes further, from the first idea to the first reading on the bench. Your projects from 0.9 open unchanged.

New:

- **Proposals.** Rules, a local model or an AI client suggest changes. You see what each would do and accept or reject it by itself
- **Assembly guide** with parts, wires, warnings, readings and conditions. Only you can finish a step
- **Measurement notebook** with uncertainty, tolerance, import, and striking out instead of deleting
- **Stages** from requirements to extended use, and a plan for the Cyberdeck
- **Sourcing worksheet** for the quotes you collect
- **Your own circuits** in ngspice
- **Serial monitor** that only listens
- **Complete firmware images** for Raspberry Pi Pico boards, read back and built twice. Never flashed
- **OpenSCAD comparison** for enclosures
- **On the table:** arrange, hide and isolate parts, layers, pinned notes, undo, comparison of revisions, three more instruments, up to 120 parts
- **Backup and restore**, and project files that carry the assembly log and proposals
- 18 more parts, limits for single pins, and 6 more MCP tools. The first 33 keep their names and inputs
- Guides for getting started, assembly, measurement and moving your data

Corrected:

- **Electrical rules.** An audit found designs that passed although they were wrong, such as an LED with a resistor beside it, a level converter with its sides swapped, or two supplies joined. [All of them](docs/ELECTRICAL_AUDIT.md). Check your older designs again
- 13 values in the catalogue, most of them typical figures or damage limits that looked like operating limits
- Saving from a project page could be lost silently
- A slow answer from the server could replace a newer change on screen, and the next save then wrote the old state back
- Ten findings of a security review, among them a build sandbox that allowed too much. [Details](docs/SECURITY.md#review-before-10)

Changed:

- AI clients can no longer write files that steer a build, such as `platformio.ini`. They propose them
- KiCad jobs need a trusted project

Not proven: nothing has been built, flashed or measured on real hardware. [What is open](docs/RELEASE_READINESS.md#not-proven)

## 0.9.1, 26 December 2026

A new interface. The engine, the rules, the catalogue, your data and the 33 MCP tools stay the same, apart from the corrections below.

- The Workbench replaces the pixel facility. The invention lies on a table and can be pulled apart, turned and inspected
- Six perspectives on one project: Assembly, Exploded, Architecture, Electrical, Fabrication and Diagnostics
- Thirteen instruments that name the source of every value
- A question line that calculates answers from the project, and marks answers from a local model as unchecked
- The six engineers now live on the invention. They still work only for recorded jobs
- Living and Focus modes, a full-screen table, resizable panels and a layout remembered for each project
- Two fictional sample projects, to try the table with other inventions
- The other pages share the new design

Corrected:

- **A supply voltage wired straight to a signal pin was not reported.** 5 V on a 3.3 V GPIO pin passed the rules in 0.9.0 without an error. It is an error now. Check designs made with 0.9.0 again
- A server reply that was cut off could look like an empty project
- `npm run check` failed in a fresh clone
- Compiler logs on macOS showed part of a temporary path

## 0.9.0, 26 December 2026

First version.

- Pixel laboratory with eight rooms and six engineers, driven by recorded events, with replay
- Projects with eight stages, revisions, notes, a test plan, export and import
- Invention Studio that drafts a project from a sentence without a model
- 49 catalogue parts with sources and stated unknowns
- 22 electrical rules, power budgets and a wiring planner
- Firmware scaffolds, logic tests on this computer and adapters for PlatformIO, Arduino CLI and ESP-IDF
- KiCad schematic writer and adapters for ERC, DRC and Gerber export
- Enclosure builder with STL and OpenSCAD output
- Six simulation models, three of them with ngspice
- MCP server with 33 tools, and suggestions from Ollama
- CYBERDECK, Prototype Zero as the starter project

Not included: flashing, control of hardware, board layout, a public showcase.
