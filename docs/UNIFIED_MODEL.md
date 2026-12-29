# One model across the workbenches

A part has one reference, such as `U1`. Every workbench uses that reference: the wiring, the power budget, the housing, the firmware, the bill of materials, the build steps, the plans for the bench and the readings. This page says what ALCHEMAX does with that, and what it does not.

Everything here only reads. Nothing is changed, rewritten or marked as done for you.

## One part, every workbench

For every part you get one table: whether it is on your shelf, in the drawing of the blocks, wired, on a supply, placed in the housing, used by the program, on the bill of materials, named in a build step, in a plan for the bench, and measured.

Places where two workbenches do not say the same thing come first, for example:

- a part that is left out of the design and still has a body in the housing, wires, open build steps or a test plan
- a body, a build step, an expected value or a reading for a reference that is not in the design
- a mount in the housing whose name fits no part
- a body whose size differs from the library record of its part, unless you entered the size yourself
- a pin file that describes an older wiring

## What a change reaches

When a part is replaced, taken out or added, or a wire moves, ALCHEMAX lists what that reaches, in eleven groups: connections, power budget, pin mapping, mechanical placement, mounting holes, connector openings, firmware, bill of materials, assembly steps, measurements and test plans, validation results.

Every entry has one of three states:

| State | Meaning |
| --- | --- |
| Out of date | It was made for the design as it was, and describes something that is not there any more. A pin file for the old wiring, the size of the old board, a solid that was computed before, a reading on the old part |
| Look at it | It may still be right, and somebody has to read it. A wire that kept its pin and leads to another part now |
| Unaffected | With the reason, for example "No part that has a body changed" |

A group without any entry is never left empty: it says why nothing in it is reached.

A reading stays in the notebook as what it was. It is reported as a reading of the old part, and never deleted.

You can ask in the conversation: "What does replacing the display affect?" or "What depends on U1?". The answer is worked out by taking the part out of a copy of the design. Nothing is prepared.

## Thirteen stages

| # | Stage | It has its records when |
| --- | --- | --- |
| 1 | Idea | One sentence says what it is for |
| 2 | Requirements defined | Requirements are written down and decided |
| 3 | Architecture proposed | A drawing of the blocks exists, and one concept is chosen where several stand |
| 4 | Components identified | Every part is an exact part |
| 5 | Electrical design drafted | Wires and supplies are drawn, and no part with pins is without a wire |
| 6 | Electrical checks completed | The rules find no error, nothing is left that they cannot judge, and the result was stored for the present state |
| 7 | Mechanical design drafted | A housing exists, every part with a known size has a place, and the checks of the housing find no error |
| 8 | Firmware prepared | The firmware is set up, has sources, and the present sources compile |
| 9 | Fabrication prepared | Pieces are planned with a material, and a solid of the present housing was computed |
| 10 | Assembly prepared | Build steps exist and name every part |
| 11 | Measurement plan prepared | A test plan, a check that needs a reading, or a reading asked for in a build step |
| 12 | Physical validation pending | Something is built, by your own word, and a plan says what to measure |
| 13 | Physical validation recorded | Readings by a person, confirmed by you |

Each stage shows what is there, what is missing, what is in the way, what it rests on that nobody has verified, and where to go next. **There is no percentage.**

> [!IMPORTANT]
> A stage that has its records says that the records are there. It does not say that the invention is safe, that it works, or that anything was built. The last two stages count only readings that a person entered and confirmed. Made-up, simulated and estimated values never count, and neither does a reading that waits for confirmation or was withdrawn.

## What is not verified

"Tell me which parts of this invention are not yet verified" is answered by workbench: parts, electronics, mechanics, firmware, fabrication and assembly, measurements. The answer ends with the same sentence every time: nothing here was built, powered or measured by ALCHEMAX.

## Limits

- A mount in the housing has a name and no reference. It is matched to a part by that name, so a mount that you renamed is reported as belonging to no part.
- Stored results other than readings do not say which part they are about. After a change to a part or a wire, every one of them is reported as worked out for the older design, also those that the change cannot have touched.
- A solid counts as current only for the exact state of the design it was computed for. Any later change, also to a sentence, makes it "of an older state".
- Whether a program still fits is judged from the pins and the parts on them. What the code does with a part is not read.
- The list of what a change reaches compares two designs. It does not know why something changed.
- Nobody but the program that wrote it has reviewed this part of ALCHEMAX.

## For developers

`src/core/unified.ts` holds `identity`, `ripple`, `stages`, `unverifiedReport` and `unifiedWords`. It asks `impact.ts`, `effects.ts`, `fwplan.ts`, `mech.ts`, `bom.ts`, `fabassembly.ts` and `readiness.ts`, and works nothing out a second time. `src/server/areas/unified.ts` reads the facts from the store and has four routes under `/api/projects/:id/unified/`. Tests: `npx vitest run test/unified.test.ts`.

## Before a proposal is accepted

Under "What accepting would do", a proposal shows **Across the workbenches**: what the ticked items would touch in the housing, the firmware, the bill of materials, the steps, the test plans and the stored results. It is worked out by applying the items to a copy that is thrown away (`POST /api/projects/:id/unified/across`). Nothing is stored and nothing is decided by looking.

In the conversation, "What changes if I use another display?" gives the same list for the part that is there today, and then the parts of your library that could take its place.

## An open question about a supply

How high a supply can get is the question that destroys parts, so it is never folded into a count. It stands by name in the list of what is not verified, first among what the checks leave open in the thirteen stages, in the warning of the step that switches the power on, on the first page and the limitations page of the export, and in the preview of a proposal that brings it in. One test for each of these places is in `test/supply-seen.test.ts`.

