# Architecture and security review of 1.3.0-dev.2

This review was made by four independent AI reviewers. Each of them got a frozen copy of the program and one area, and none of them had written the code. **No person audited anything here**, and an AI review can miss what a person would see.

| Area | Critical | High | Medium | Low |
| --- | --- | --- | --- | --- |
| Documents and evidence | 0 | 9 | 6 | 3 |
| Electrical conclusions | 0 | 3 | 5 | 3 |
| Proposals and authority | 1 | 5 | 8 | 7 |
| Isolation and sentences | 0 | 1 | 9 | 6 |
| **All** | **1** | **18** | **28** | **19** |

The eight high findings of the review before (round 23) had been closed one by one. This review shows why that was not enough: several of them came back in another form. So the findings are sorted by their cause and not by the place where they were seen, and each cause is meant to be closed in one place.

## The causes

| | Cause | What it led to |
| --- | --- | --- |
| **C1** | A number was not compared with the text that it came from | A raised footnote mark became a digit (5.5 with a small 1 was read as 5.51). "5.5 V to 2.7 V" became 5.5 V. A highest value was stored as a usual one |
| **C2** | What stands around a value counted as fine until a list of bad words objected | Values under "Sleep mode", "Included adapter", "Pro version" and unusual titles for damage limits were filled in. "Resistor to ground" made a pin a ground pin |
| **C3** | There was a second way around the check | A line that a local model pointed at was read without the check that every other line passes |
| **C4** | Whether two things may be compared was decided by equal spelling | A contradiction between two documents went unnoticed when only one of them printed the sign of the pin |
| **C5** | An approval or a result was not tied to what it was given for | A measurement of one part counted for another one after an undo or after the part was exchanged by a proposal |
| **C6** | A comparison could pass on a value that nobody had stated | A current limit written by an AI made an overloaded supply "fit" |
| **C7** | An exemption stood where a calculation belongs | One output that limits its own current silenced the warning for lights that were also fed from another place |
| **C8** | A condition in a sentence got lost, and the answer did not say so | "No new wires" was shown as kept while wires were added. "What happens if I bridge R1?" was answered with "nothing would change" |
| **C9** | Files were written without proof that nobody had changed them | **The critical one.** The generated schematic could overwrite a schematic that the owner had edited by hand |
| **C10** | Something unknown fell through to "all right" | Parts of a proposal were accepted although what they needed was gone. A new finding was hidden behind an old one of the same kind. A leftover note could stop every start |
| **C11** | Limits were chosen at each call and could be forgotten | A compiler could fill the memory of the computer |

## What held

- **The outer walls.** 228 calls into another project, 78 odd spellings of addresses, all redirect targets, 20 of 21 attempts to leave the closed worker process (the last one is the known signal to the parent process), about 40 forged requests to the local server, path tricks in imports, wrong codes and used-up limits: none got through.
- **Approval.** No tool for AI programs accepts a proposal, in whatever way it is called.
- **Voltages and currents with complete records.** An independent circuit solver agreed on about 48,500 random designs, apart from pins whose direction is not on record.
- **The speed work of this phase.** 6,000 random designs gave the same findings with and without it.
- **Simple tables.** 200 plain sheets, 200 with usual titles for damage limits and 200 with columns for two models had no wrong number.

## One thing that should not have happened

A probe of one reviewer called the function that looks for installed AI programs. It started the installed ones twice with `--version` in an empty temporary home. No session was opened and no model was asked. Tests of ALCHEMAX itself use an empty folder for this.

What was changed because of this review, what was restricted and what stays open is in [INTEGRITY.md](INTEGRITY.md) and [SECURITY.md](SECURITY.md).
