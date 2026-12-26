# PCB

ALCHEMAX writes a KiCad schematic from the wiring, and runs KiCad's own checks when KiCad 8 or newer is installed.

## What works without KiCad

- Writing `.kicad_sch`, `.kicad_pro` and a netlist. Pins are joined by net labels.
- Importing an existing `.kicad_sch` or `.kicad_pcb` file

## What needs KiCad

| Action | Command that runs |
| --- | --- |
| Electrical rules check | `kicad-cli sch erc` |
| Design rules check | `kicad-cli pcb drc` |
| Gerber export | `kicad-cli pcb export gerbers` |

Without KiCad these jobs fail with the reason. They are never shown as passed.

## Status

KiCad was not installed on the development computer: the download is about 1.5 GB, and the owner has not approved it. `brew install --cask kicad` installs it. After that, generate a schematic under Fabrication, then Circuit board, and run the check. Then remove one ground wire on purpose and run it again: the second report has to contain an error. The generated schematic was parsed and its structure tested, but **KiCad itself has not opened it**. ERC, DRC and Gerber export were tested against a stand-in program.

The generated schematic is a starting point. It has generic symbols and no footprints. Assign those in KiCad. ALCHEMAX does not lay out boards, route tracks or order anything.
