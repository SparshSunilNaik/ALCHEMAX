# Changelog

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
