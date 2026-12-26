# Checkpoints for 0.9.1

The redesign from the pixel facility to the Engineering OS, in the order it was built. Each checkpoint was tested, committed and pushed before the next one began. A commit cannot contain its own hash, so each hash is entered with the following checkpoint.

| # | Checkpoint | Commit | Checked | Left open |
| --- | --- | --- | --- | --- |
| 0 | Released 0.9.0, the starting point | `59d1ef6` | Full suite | |
| 1 | Baseline: code read, project data backed up, tests recorded | `6ef14fd` | 229 unit and integration tests, 35 Chromium, 23 Firefox and 23 WebKit tests passed | The facility is still the home page |
| 2 | Design foundation: new palette, type, surfaces and shell | `c329825` | 229 unit tests, 35 Chromium tests, chart colours validated on the new surface | The facility is still the home page |
| 3 | Invention Table: scene model, part drawings, exploded view, selection, inspector, saved layout, two fictional samples | `52bb728` | 253 unit tests, 44 Chromium tests, screenshots at 1440, 1024 and 390 px with three projects | Engineers and instruments are not on the table yet |
| 4 | Six perspectives on one project: Assembly, Exploded, Architecture, Electrical, Fabrication to scale and as exported, Diagnostics. Also a missed hazard fixed: 5 V wired to a 3.3 V input is now an error | | 254 unit tests, table tests in three browsers | `057ef99` |
| 5 | Six engineers on the invention: they stand on parts, follow every perspective, and go to work only for recorded jobs. The facility is gone. Also fixed: a cut-off reply crashed the Workbench (`5c05121`) | | 259 unit tests, 123 browser tests in Chromium, Firefox and WebKit | |
