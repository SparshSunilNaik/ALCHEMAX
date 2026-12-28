# The night towards 2.0: where it stands

This page is written during the work and pushed with every checkpoint, so that it is true also when the work stops early. The laptop ran on battery during this night, and the battery was low from the start.

**Version: 1.7.0-dev.1, a development build.** It is no release candidate, and nothing of it is on `main`. The work is on the branch `development/v2-olympus`. [Every checkpoint](CHECKPOINTS.md#the-road-to-20-branch-developmentv2-olympus)

**The goal was 2.0, and it was not reached.** The laptop was on battery with 28 % at the start, so the night had about two hours and not ten.

## Your data

- Before anything else, both ALCHEMAX servers were stopped, and your data folder was copied to `Documents/alchemax-backups/before-olympus-2026-12-28`. Every file was compared by checksum with the original, and the list is in `SHA256SUMS.txt` there.
- Your usual installation in `Documents/alchemax` was not changed: same code, same data.
- The new work uses its own copy of the data in `Documents/alchemax-1.3/data`.

## Starting it again

| What | Command |
| --- | --- |
| The new work, on a copy of your data, as it was left running | `cd ~/Documents/alchemax-1.3 && npm run build && npm start` |
| Your usual ALCHEMAX, as before | `cd ~/Documents/alchemax && npm start` |

Both use port 4747, so run one of them at a time, or give one another port: `ALCHEMAX_PORT=4748 npm start`.

## What is done, and how far it was checked

| Step | State | Checked |
| --- | --- | --- |
| Sentences that move a wire (1.3) | Done | Unit tests, and a separate AI reviewer. Its findings are corrected, and the corrections were not reviewed again |
| Mechanical workbench (1.4) | Done as a first version | 78 unit tests, real solids compared with OpenSCAD, the page opened in Chromium once |
| The laboratory (1.5) | Done as a first version | 55 unit tests, the tabs opened in Chromium once. No real port was opened |
| Firmware from the wiring (1.6) | Done as a first version | 39 unit tests, one real compilation with the Pico SDK, the page opened in Chromium once |
| Fabrication, assembly order, bill of materials (1.7) | Done as a first version | 53 unit tests, the tabs opened in Chromium once |
| The workbenches in the conversation | A short list of sentences for each | Unit tests |
| One model across all workbenches (1.8) | **Not done** | The workbenches share the design, its parts by their reference, proposals and revisions. Nothing tells you yet what a changed part does to the housing, the firmware and the bill of materials together |
| A whole invention from one sentence, through all workbenches | **Not done** | The older draft of an invention works as before and knows nothing of the new workbenches |
| "Tell me which parts are not verified", "Export the complete invention" | **Not done** | The first is answered with a question, the second with a pointer to the Fabrication page |
| Intelligence and research (1.9) | **Not touched** | |
| The six engineers for the new workbenches | **Not done** | They show what they showed before |
| Security review of the new code | **Not done** | One reviewer looked at five changed places only. Mechanics, laboratory, firmware and fabrication were reviewed by nobody |
| Evaluation with unseen cases | **Not done** | |
| Browser tests, three browsers, fresh copy, endurance | **Not run** | The last complete run of the unit tests had 4,998 passed and 2 failed: one is corrected, the other is a speed limit that was missed on a low battery |

## What to try

Choose "Example: sensor box (fictional)" at the top right, and then:

1. **Mechanical**: move the display with the arrow keys, and look at what the checks say
2. In the conversation on the Workbench: "Make the lid removable", then "Keep the enclosure below 250 millimetres wide"
3. Choose "Example E: Temperature monitor (fictional)": "Move the button from IO19 to IO18", "Prepare a bill of materials and assembly guide", "Plan a test of the 3.3 V rail", "What should I measure first?"
4. **Firmware**: set it up, then "Propose a program"
5. **Experiments, Telemetry**: start a made-up session and look at the plot

Your Cyberdeck in this copy is untouched, and so is the original.
