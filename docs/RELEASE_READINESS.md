# Release readiness, 0.9.1

| Requirement | State | Basis |
| --- | --- | --- |
| Starts with one command | Met | Measured |
| Projects can be created, edited and kept | Met | Tests with restart, conflicts and browser reload |
| Invention Studio gives structured output without AI | Met | Tests |
| The invention can be inspected in six perspectives | Met | Tests in three browsers |
| The table works for any project | Met | Tests with the starter, two samples, a drafted, an empty and a 90-part project |
| Engineers act only on recorded events | Met | Tests in three browsers |
| Instruments name the source of their values | Met | Tests in three browsers |
| Calculations and rules | Met | Tests |
| Sources and unknowns are shown | Met | Catalogue check |
| Wiring is stored as a graph | Met | Tests |
| Tools are detected and missing ones reported | Met | Tests |
| A real outside tool has run | Met | clang tests and object files |
| Evidence is labelled by kind | Met | Tests |
| Cyberdeck can be edited | Met | Browser tests |
| MCP discovery and core tools | Met | Tests with a real process. Codex and OpenCode also found the tools |
| Hardware cannot be changed | Met | No such code exists |
| No known vulnerabilities | Met | `npm audit` |
| No private data in the repository | Met | Scan of all commits |

## Not proven

- KiCad has not opened a generated schematic.
- No firmware image was built with PlatformIO, Arduino CLI or ESP-IDF.
- No enclosure was printed.
- No circuit was built or measured.
- No language model has completed a task through the MCP tools.
- Claude Code was not tested.
- Linux and Windows were not tested.
- Nobody else has reviewed the rules or the catalogue.

For these reasons this is 0.9.1 and not 1.0.
