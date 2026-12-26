# Release readiness, 1.2.0-rc.2

This is a candidate. The program is complete for this step and tested as software, and the owner has not approved it as 1.2.0 yet. It does not mean that a design made with it has been built.

## Requirements for the release

| Requirement | State | Basis |
| --- | --- | --- |
| Ordinary sentences, several wishes at once, talking on | Met, with clear limits | 54 % of 120 conversations that nobody had read were right from start to end, after 32 % with rc.1. [All numbers and failures](LANGUAGE_BENCHMARK.md) |
| Whole workflows with the real local model | Met | 24 of 24, after 14 on the first run |
| Requests become small plans of known tools, with limits on steps, time and attempts | Met | [Workflows](WORKFLOWS.md), tests with hanging and forbidden tools |
| Creating and changing a design by words, as a proposal that you decide on | Met | [Twenty demonstrations](NATURAL_LANGUAGE.md#the-demonstrations), each marked with what did the work |
| A proposal that is out of date cannot be accepted | Met | Tests, and attacks in every review |
| Everything works without a language model | Met | All tests run without one |
| Data from earlier versions is kept | Met | Upgrade tests with databases from 0.9.0 to 1.0.0, and a copy of a real project compared record by record |
| The Workbench, its table and all six engineers are kept | Met | Browser tests in three engines, screenshots inspected |
| The table works for any project | Met | Starter, two samples, drafted, empty and very large projects |
| Changes by rules or AI are proposals that you decide one by one | Met | Tests |
| Electrical rules audited, dangerous gaps closed | Met | [Electrical audit](ELECTRICAL_AUDIT.md), 8,000 random designs |
| Every number has an origin, unknown stays unknown | Met | Catalogue check |
| Assembly guide and measurement notebook | Met | Tests |
| A real way to find parts outside the library | Met | 22 of 25 real questions right, with product lists of makers and shops, without a key |
| Pages and datasheets can be read, with the origin of each value | Met | Real pages of five makers, PDF and saved pages in tests |
| Exact models, review, comparison and replacement | Met | [Real run](COMPONENT_INTELLIGENCE.md#what-came-out-for-the-raspberry-pi-5-and-a-raspberry-pi-3-model-b) with official pages |
| Results follow a change | Met | Tests |
| Owned parts, guided start, the same actions on every part | Met | Browser tests in three engines |
| The way through the program became easier | Met | [Steps counted before and after](UX_AUDIT.md#journeys-after-the-changes) |
| **Keyword search of the whole web without a key** | **Not met** | The free service answered 0 of 25 questions. It stays open for 2.0. With your own key or server it can be used, which nobody has tried for real |
| The Cyberdeck can be edited and has a plan | Met | Browser tests |
| Backup, restore, project files | Met | Full cycle test with every kind of record |
| MCP server and client configurations | Met | Real server process with 48 tools. Codex and OpenCode found all 48. Claude Code was not tried here. [How to try it](AI_INTEGRATIONS.md#try-claude-code-yourself) |
| No critical or high security finding is open | Met | Eleven rounds by separate AI agents. The one high problem of the last round is fixed. [What they found](SECURITY.md#review-before-120-rc2). No person has audited the program |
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
| Usability | Looked at by the AI that wrote it. No person who is new to hardware has tried the conversation |
| Understanding of sentences | 345 made-up English conversations. About half of the unseen ones went wrong somewhere |
| Local model | One small model on one computer, `qwen3:4b` |
| Serial monitor | Tested with a virtual port. No real board |
| KiCad | Stand-in. The real program has not opened a generated schematic |
| PlatformIO, Arduino CLI | Stand-in |
| ESP-IDF | Implemented, never run |
| Claude Code | Configured |
| Codex | Finds all 48 tools. No model was asked, because that costs |
| OpenCode with `qwen3:4b` | 2 of 3 small tasks with the prepared `lab` agent. With all 48 tools it fails |
| Linux and Windows | Not tried |
| Screen readers | Automatic checks only. No person has tried one |
| Rules, catalogue and security | Not reviewed by a person |
