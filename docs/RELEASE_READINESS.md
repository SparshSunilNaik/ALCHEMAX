# Release readiness, 1.1.0

1.1.0 means that the program is complete and tested as software. It does not mean that a design made with it has been built.

## Requirements for the release

| Requirement | State | Basis |
| --- | --- | --- |
| Data from 0.9.0, 0.9.1 and 1.0.0 is kept | Met | Upgrade tests with databases from all three versions, and with a copy of a real project |
| The Workbench, its table and all six engineers are kept | Met | Browser tests in three engines, screenshots inspected |
| The table works for any project | Met | Starter, two samples, drafted, empty and very large projects |
| Changes by rules or AI are proposals that you decide one by one | Met | Tests |
| Electrical rules audited, dangerous gaps closed | Met | [Electrical audit](ELECTRICAL_AUDIT.md), 8,000 random designs |
| Every number has an origin, unknown stays unknown | Met | Catalogue check |
| Assembly guide and measurement notebook | Met | Tests |
| A real way to find parts outside the library | Met | Product lists of 14 makers, shops and registries, without a key |
| Pages and datasheets can be read, with the origin of each value | Met | Real pages of five makers, PDF and saved pages in tests |
| Exact models, review, comparison and replacement | Met | [Real run](COMPONENT_INTELLIGENCE.md#what-came-out-for-the-raspberry-pi-5-and-a-raspberry-pi-3-model-b) with official pages |
| Results follow a change | Met | Tests |
| Owned parts, guided start, the same actions on every part | Met | Browser tests in three engines |
| The way through the program became easier | Met | [Steps counted before and after](UX_AUDIT.md#journeys-after-the-changes) |
| **Keyword search of the whole web without a key** | **Not met** | The free service answered 0 of 8 searches. This was a goal, not a condition for the release |
| The Cyberdeck can be edited and has a plan | Met | Browser tests |
| Backup, restore, project files | Met | Full cycle test with every kind of record |
| MCP server and client configurations | Met | Real server process. 48 tools, and the 39 from 1.0 are unchanged. Codex found those 39, and was not tried with the new ones |
| No critical or high security finding is open | Met | Reviews by separate agents [before 1.0](SECURITY.md#review-before-10) and [before 1.1](SECURITY.md#review-before-11), `npm audit`. The last small fixes were tested, but not attacked again |
| Hardware cannot be changed | Met | No such code exists |
| A fresh clone installs and starts | Met | Tried from the public repository |
| No private data in the repository | Met | Scan of all commits |

## Words used for results

| Word | Meaning |
| --- | --- |
| Implemented | The code exists |
| Tested | Automatic tests cover it |
| Real tool | The real outside program ran |
| Stand-in | A small program took the place of the real one |
| Configured | A configuration exists, and nobody has tried it to the end |
| Simulated | A model with ideal parts ran |
| Physically unverified | Nobody has built or measured it |

## Not proven

| Subject | State |
| --- | --- |
| Any circuit, enclosure or firmware on real hardware | Physically unverified |
| Pico firmware images | Real tool. Never flashed |
| Brave Search, SearXNG, own key for Marginalia | Tested with made-up answers only, because there was no key |
| Usability | Walked through by an AI agent. No person who is new to hardware has tried 1.1 |
| Serial monitor | Tested with a virtual port. No real board |
| KiCad | Stand-in. The real program has not opened a generated schematic |
| PlatformIO, Arduino CLI | Stand-in |
| ESP-IDF | Implemented, never run |
| Claude Code | Configured |
| Codex | Finds the tools. No model was asked |
| OpenCode with `qwen3:4b` | Failed to use the tools in 0.9, not repeated |
| Linux and Windows | Not tried |
| Screen readers | Automatic checks only. No person has tried one |
| Rules, catalogue and security | Not reviewed by a person |
