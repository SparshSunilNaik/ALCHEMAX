# Mechanical design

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
