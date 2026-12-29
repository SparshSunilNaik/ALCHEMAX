# The Workbench

The home page puts the active invention on a table. Six perspectives show the same project, sixteen instruments below the table show its numbers, and six engineers live on it.

## What the drawing means

Every perspective says in one line what kind of picture it is. They are never mixed up.

| Label | What you see |
| --- | --- |
| Conceptual illustration | Parts drawn from stored data. The outline follows a published size if there is one. Positions are not a mechanical design |
| Architecture diagram | Blocks and links as stored |
| Connection diagram | The stored wiring |
| Parametric design | Your enclosure, drawn to scale from its dimensions |
| Exported CAD geometry | The STL files that ALCHEMAX wrote |

Nothing on the table counts as physically verified. Only a reading you recorded is measured.

## The mechanical design on the table

As soon as a design says where things sit (bodies with a place on the [Mechanical page](MECHANICAL.md), or a plan that was accepted), the **Assembly** and **Exploded** views stop showing the illustration and draw that arrangement, to scale, in millimetres.

| You see | It means |
| --- | --- |
| "Drawn from the mechanical design. 1 of 3 sizes documented. It shows where things are meant to be, and proves no fit." | Every box is a recorded size at a recorded place. How many sizes come from a document is counted for you |
| A green box, a blue one, an amber one with a broken line, a violet one | Size documented, entered by you, estimated, unknown. The key stands at the top left |
| A flat outline with "height ?" | No height is on record. Nothing is put in its place |
| "Not drawn: … (length not on record)" | A body without a length or a width cannot be drawn at all |
| "Not placed yet: SW1 …" | Parts of the design that have no place in the mechanical design. Pick one there to see it in the Inspector |
| A box with a red or amber edge | A mechanical check names it. Its sentence is in the name of the box for a screen reader, and on the Mechanical page |
| The lid as an outline, and lifted in Exploded | Closed, the lid is only drawn as its edge, so that the inside stays visible |
| Slots, openings, posts and mounts | From the numbers of the enclosure. Openings in the back and the left wall are seen from inside |

Below the table: **Mechanical / Illustration** switches between this drawing and the old one. **Enclosure** hides the housing. **Clearance** shows room that has to stay free. **Sizes and places** writes down the outside size and, for the box you picked, its size, who vouches for it and where it stands. **Top, front and side** opens the flat drawings of the Mechanical page: the table itself has one way of looking, from the front right.

A box that belongs to a part is that part everywhere: picking it opens the same Inspector, pins and rules. A box that is no part opens the enclosure. Moving happens on the Mechanical page, where a change is shown with what the checks say before it is stored: **Arrange** on the table only ever moved the illustration, so it is not offered for this drawing.

What it is not: bodies are plain boxes, not the shape of the real part. It is not the exported solid, and it proves no fit. A design without any place keeps the illustration, and says so as before.

## How a project becomes a drawing

`src/core/scene.ts` turns any project into a scene. It knows nothing about the Cyberdeck.

```
project document + catalogue ─> buildScene() ─> parts, tray, front panel, links ─> Table.tsx ─> SVG
rule report ─> partStates() ─> error, warning, unknown or clear for each part
```

Each part in a scene has:

| Field | Meaning |
| --- | --- |
| `id` | The part's reference, such as `U2`. Selection, links, instruments and engineers all use it |
| `shape` | One of the drawings in `Art.tsx`, chosen from the catalogue family |
| `size`, `real`, `outlineSrc` | The drawn size, the published size and its source |
| `grow` | How much a tiny part is enlarged. The inspector says so |
| `at`, `apart` | The assembled position, and the way it moves when the invention is pulled apart |
| `zone` | Back, inside, side, panel or front. Sets the drawing order |

A part without a published size gets a dashed stand-in outline. At most 120 parts are drawn. The page says how many are missing, and the lists still show all of them.

The projection has no perspective distortion. Pulling the invention apart therefore only moves finished drawings, which keeps it smooth without a 3D engine.

**To add a shape:** add its name to `SHAPES`, choose it in `shapeOf()`, and draw it in `Art.tsx`. Real CAD models can later replace a drawing, because everything else refers to the part's `id`.

## Arranging and annotating

- **Arrange** lets you move and turn a drawing, with the mouse or the arrow keys. This changes the picture only. Positions are stored apart from every dimension, and no rule or enclosure reads them.
- Hide a part, show it alone, or switch whole **layers** such as names, connections and engineers.
- **Pinned notes** belong to a part, a connection, the enclosure or the project. They are kept with the project and travel with it.
- **Undo and Redo** cover every change to the design. Evidence, readings and the bench log are never undone.
- **Compare** shows what changed between two revisions, and which rule findings are new or gone.

## The engineers

| Engineer | Stays near | Goes to work for |
| --- | --- | --- |
| Chip | Controllers and computers | Firmware jobs, device lists |
| Volt | Supplies, regulators, connectors | Rule checks, power budgets |
| Flux | Boards and storage | KiCad jobs |
| Bolt | The enclosure and mechanical parts | Enclosure models |
| Scout | Screens and sensors | New projects, research, local model questions |
| Probe | Knobs, buttons, small parts | Simulations, revisions, demonstrations |

`src/web/crew/director.ts` decides what they do. It draws nothing and starts no timers, so the rules below are tested without a browser.

- They go to work only because of a recorded job, and they celebrate only after it succeeded.
- A failed job looks failed. A cancelled job looks cancelled.
- A job goes to the part it is about. If that part is not visible, or the job belongs to another project, it goes to the instrument that shows it.
- Sitting, waving, stretching and strolling are pastimes. They carry no tools and have no caption. The inspector says that they are not engineering work.
- A replay runs separately, is labelled, and starts nothing.
- Nobody stands on a name or on a control. While walking they can pass in front of a label.

`places.ts` holds the preferences by kind of part, so it works for every project. The view tells the director which places exist, and an engineer whose place disappears walks to another one.

**Living** lets them stroll. **Focus** keeps them still. If your system asks for reduced motion, they never walk in either mode. While nothing moves, the page draws no frames.

## Instruments

Each one names the source of its values: calculated, documented, simulated, measured, recorded, or your design.

| Instrument | Shows |
| --- | --- |
| Power | Load on each rail, and the parts without a known current |
| Voltages | The voltage each net should have, next to your own readings |
| Rules | Findings of the 36 design rules, and what became of each |
| Pinout | Pins of the chosen part and what they are wired to |
| Datasheet | Ratings with sources, and links to the documents |
| Catalogue | Search, and a comparison with the chosen part |
| Dimensions | Published outlines and the enclosure |
| Scope | Recorded simulated voltages over time. It cannot read a real oscilloscope |
| Simulations | Full results of recorded simulations |
| Compiler | Logs of recorded builds and tests |
| Serial | What a board prints on a port you choose. It listens only, and it warns that opening a port can restart the board. Simulated dialogues are kept apart |
| Assembly | The bench steps, one at a time. Only you can finish a step |
| Readings | What you measured, with tolerance and uncertainty |
| Notes | Your notes |
| Compare | Two revisions side by side |
| Activity | Recorded events, replay and demonstrations |

## Conversation

One line under the table is always there. Type a question, an idea or a change and press Enter. The conversation opens beside the table, and the line moves into it.

- **What it knows.** The open project, the part you picked and what was said before. "This component" is the picked part. "It" is the part you talked about last. When two parts fit, it asks.
- **What you see.** What was understood, then the answer. The small line with the number of steps opens a list of every tool that ran, how it ended and the evidence it left.
- **What changes.** Nothing by itself. A change appears as a proposal in the conversation. You tick, accept or reject it there. Undo and going back to a revision need a button as well.
- **Stop** ends the current request. Nothing is changed by a stopped request.
- **New** starts another conversation, **Earlier** opens an older one, and an open one can be deleted there. Each project has its own conversations. They stay on this computer, they are part of a backup, and they are left out when you export a project.
- **Wide** gives the conversation the whole table area. **Hide** closes it. The width can be changed with the mouse or the arrow keys. In a window under 1340 pixels, the conversation and the inspector take turns, so that the table keeps its room.

Fixed rules read each message first. A model in Ollama is asked only when they are not sure, and only if you allow it under Intelligence. How it works inside is described in [WORKFLOWS.md](WORKFLOWS.md).

## Proposals

A proposal is a list of changes with a reason for each. Rules write them (repairs, measurements, assembly, stages, firmware), and so can a local model or an AI client. You see what each item would change, including new or solved rule findings, and accept or reject it by itself. Accepted items are applied together or not at all, after a revision has been saved.

## Layout

The inspector and the instrument panel can be resized with the mouse or the arrow keys, and closed. Perspective, separation, angle and panels are remembered in this browser for each project. **Layout, Reset the layout** restores the default.
