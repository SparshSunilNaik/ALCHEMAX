# Mechanical design

Fabrication builds a two-part enclosure, base and lid, from numbers you enter: inner size, walls, board positions, standoffs, openings and vents.

- **Manifold**, which is included, computes the solids. Tests check that the meshes are closed and have the expected size.
- You get an STL file for the base and one for the lid, and an OpenSCAD source file with the same parameters.
- OpenSCAD is optional. If it is installed, ALCHEMAX can render the source as a second opinion. It was not installed on the development computer, so that path was tested with a stand-in program.
- FreeCAD is detected. ALCHEMAX does not control it.

## Before you print

1. Measure your real boards with callipers and enter the numbers. Drawings and real boards differ.
2. Print one corner with one standoff first.
3. Correct the gap between lid and base for your printer. The default is an assumption.

"Geometry export" means that a shape was computed. Fit, strength, heat and printability are unproven until you print and measure.
