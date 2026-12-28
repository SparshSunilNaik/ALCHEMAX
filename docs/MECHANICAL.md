# Mechanical design

The **Mechanical** page places the parts of a project in an enclosure and checks what is in the way. **Fabrication** still holds the form for walls, mounts and openings, and both work on the same numbers.

Everything here is computed from numbers in the design. It shows where things are meant to be. It proves no fit, and it says nothing about strength, heat, water or whether a part can be printed.

## One coordinate system

Millimetres. The origin is the inner lower left front corner of the enclosure. x runs to the right along the length, y to the back along the width, z up from the inner floor. A body is a box with a place, a size and a turn in steps of 90°.

## Where a size comes from

| Shown as | Meaning |
| --- | --- |
| Documented | Read from a document that is named with the body |
| Entered by you | You typed it |
| Estimated | An assumption, a calculation or a suggestion of an AI program. Drawn in amber |
| Unknown | A dimension is missing. The body is not drawn and not checked, and the page says so. Nothing is filled in |

A size that calls itself documented without naming a source is stored as an estimate.

## Changes

Every change is one operation: place, move, turn or resize a body, resize the enclosure, standoffs at the holes of a body, an opening in front of a connector, slots on named sides, the kind of lid, a corner radius, a limit. The page tries it on a copy first and shows the drawing and what the checks would find. Then you store it, or keep it as a proposal. From the conversation and from AI programs it always arrives as a proposal.

An operation is refused with the reason when the result could not exist: a part that would stick out, an enclosure past a limit you set, an opening past the edge of its face, a corner radius that cuts through the wall.

Mounting holes are never guessed. Standoffs are made only at holes that you entered or that a document gives.

## What the checks look at

| Check | What it finds |
| --- | --- |
| Dimensions | A body with an unknown dimension, or an estimated size |
| Inside | A body that sticks out of the enclosure |
| Overlap | Two bodies in the same place |
| Clearance | Bodies closer than you asked, or a body in space that has to stay empty |
| Access | Something in front of a connector, or a connector at a wall without an opening |
| Mount | Standoffs that no longer match the body on them |
| Hardware | A standoff or a screw post of the lid that runs through a body |
| Cables, vents | A blocked way for cables, or slots that a body covers |
| Walls, limits | A wall thinner than you asked, an outside larger than your limit |
| Order | A body that lies above another one and is meant to go in first |
| Geometry | A corner radius or screw posts that the box has no room for |

Every body counts as a box of its outside sizes. A connector that sticks out, a cable and a curved part are not in it.

## Sentences

The field at the top of the page reads a closed list of forms, for example "Make the enclosure 20 mm wider", "Move the display to the front panel", "Add mounting holes for the controller board", "Give the USB ports 8 mm more clearance", "Make the lid removable", "Create ventilation openings on both sides", "Keep the enclosure below 250 mm wide", "Round the corners by 3 mm" and "Generate an enclosure". A number needs its unit. Where something is missing it asks, and it prepares nothing on a guess. "Wider" means from front to back, and "longer" from left to right, as in the form.

## Files

| File | What it is |
| --- | --- |
| Base and lid as STL, OpenSCAD source | The solids, built by Manifold. They now include a lid held by four screws in corner posts, rounded vertical edges and slots on several sides |
| Plate as STL | For the kind "mounting plate": the floor with its posts. No walls, no lid |
| Six drawings as SVG | Top, front, side, internal layout, mounting with the places of the holes, clearance with the kept space |
| Panels as SVG | One face each, true to scale in millimetres, with everything to cut in red |
| Mechanical data as JSON | Every number, who said it, and what the checks found |

A design with an error that makes the solid impossible is not built, so no file of it is ever called a model. STEP and other CAD formats are not written, because there is no real exporter for them here.

Two made-up examples come with the tests: a small sensor box and a portable housing in the style of a cyberdeck. Both build as closed solids of the expected size.

## Not there yet

- Mounting holes and connectors are typed in by hand. The library has no hole patterns
- The Invention Table draws this arrangement in its Assembly and Exploded views: boxes of the recorded sizes at the recorded places, with the enclosure around them. It is a drawing from the same numbers and not the exported solid. [What it shows](WORKBENCH.md#the-mechanical-design-on-the-table)
- A lid that slides or hinges, walls that lean, and bodies that are no boxes
- Comparing two revisions of the mechanical design side by side
- The record of a built model names the enclosure. It does not yet say which lid kind and corner radius it was built with

## The solids

Fabrication builds a two-part enclosure, base and lid, from numbers you enter: inner size, walls, board positions, standoffs, openings and vents.

- **Manifold**, which is included, computes the solids. Tests check that the meshes are closed and have the expected size.
- You get an STL file for the base and one for the lid, and an OpenSCAD source file with the same parameters.
- OpenSCAD is optional. `npm run tools -- openscad` puts it into `.tools` in this folder (75 MB, Macs with Apple silicon; elsewhere install it from openscad.org). ALCHEMAX then builds the base and the lid a second time from the exported source and compares outside size and volume with its own solids. They have to agree within 0.01 mm and 0.1 %. This ran with the real OpenSCAD 2026.12.26. Agreement means that two programs read the same numbers. It says nothing about whether your boards fit.
- The download is a daily snapshot. If it has been replaced, the script stops, because the checksum no longer matches.
- FreeCAD is detected. ALCHEMAX does not control it.

## Before you print

1. Measure your real boards with callipers and enter the numbers. Drawings and real boards differ.
2. Print one corner with one standoff first.
3. Correct the gap between lid and base for your printer. The default is an assumption.

"Geometry export" means that a shape was computed. Fit, strength, heat and printability are unproven until you print and measure.
