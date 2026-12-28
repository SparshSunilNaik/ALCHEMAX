# The night towards 2.0: where it stands

This page is written during the work and pushed with every checkpoint, so that it is true also when the work stops early. The laptop ran on battery during this night, and the battery was low from the start.

**Version: still 1.3.0-dev.2 in `package.json`.** Nothing here is a release candidate, and nothing is on `main` yet. The work is on the branch `development/v2-olympus`. [Every checkpoint](CHECKPOINTS.md#the-road-to-20-branch-developmentv2-olympus)

## Your data

- Before anything else, both ALCHEMAX servers were stopped, and your data folder was copied to `Documents/alchemax-backups/before-olympus-2026-12-28`. Every file was compared by checksum with the original, and the list is in `SHA256SUMS.txt` there.
- Your usual installation in `Documents/alchemax` was not changed: same code, same data.
- The new work uses its own copy of the data in `Documents/alchemax-1.3/data`.

## Starting it again

| What | Command |
| --- | --- |
| Your usual ALCHEMAX, as before | `cd ~/Documents/alchemax && npm start` |
| The new work, on a copy of your data | `cd ~/Documents/alchemax-1.3 && npm run build && ALCHEMAX_PORT=4748 npm start` |

Both can run at once, because they use different ports and different data.

## What is done, and how far it was checked

| Step | State | Checked |
| --- | --- | --- |
| Sentences that move a wire | Done | Unit tests. Not reviewed by anybody else yet |
| Firmware from the wiring (1.6) | Done | Unit tests, and one real compilation with the Pico SDK |
| Fabrication, assembly order, bill of materials (1.7) | Done | Unit tests |
| The laboratory (1.5) | Done | Unit tests |
| Mechanical workbench (1.4) | See below | |
| The new pages in a browser | See below | |
| The workbenches in the conversation | See below | |
| One model across all workbenches (1.8) | See below | |
| Review of security, evaluation with unseen cases, full regression | See below | |

## Not done when this was written

The mechanical workbench was still being built.

The new pages of firmware, fabrication and the laboratory pass their unit tests and the type check, and **had not been opened in a browser yet**.

Everything below these in the table is **not done**: the conversation does not know the new workbenches yet, nothing joins them into one model beyond the shared design and its proposals, no security review of the new code has happened, and no evaluation with unseen cases was run. The roadmap to 2.0 is therefore far from finished, and the version number says so.
