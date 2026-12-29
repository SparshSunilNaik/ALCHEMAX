# The invention package

One file with everything a design really has, for the state it is in now. It is a plain tar file without compression, so every computer can open it: on macOS and Linux with `tar -xf name.tar`, on Windows with `tar -xf name.tar` or 7-Zip.

Nothing is sent anywhere. The package is built in memory and saved by your browser.

## What is in it

A file is only there when the design has something for it. A design without an enclosure has no `mechanical` folder.

| File | What it holds |
| --- | --- |
| `README.md` | Overview, revision, version of ALCHEMAX, date, and what is not established |
| `manifest.json` | Every file with its size, its SHA-256 checksum and where it comes from. Also what was left out, with the reason |
| `design.json` | The design itself. ALCHEMAX can read it again |
| `requirements.md`, `architecture.md` | What it shall do, and how it is put together |
| `bill-of-materials.csv`, `procurement-worksheet.csv` | Parts, what is on your shelf, and prices as far as anybody entered them. An empty price is unknown, and not zero |
| `wiring.csv` | Every wire with its pins, signal, net, and whether it was compared with the data sheets |
| `power.md` | Current on each supply, with the parts that are in no sum |
| `evidence.json` | Stored results, each with the kind of proof it is and whether it was made for this state of the design |
| `mechanical/` | The mechanical data, six drawings and six panel drawings as SVG, and exported solids with their OpenSCAD source |
| `firmware/` | The programs of the project, without build folders |
| `files/` | Other files that ALCHEMAX made and kept, such as schematics and build results |
| `assembly.md`, `fabrication.md`, `measurement-plans.md` | Steps with what each one waits for, the plan of made pieces, and plans for the bench |
| `measurements.csv` | Readings that you entered or confirmed. A made-up telemetry session is never in it |
| `limitations.md` | What nobody has established, and what was left out of the package |

## Where a file comes from

The manifest says one of three things for every file:

- **Written now from the design.** Texts, tables and drawings.
- **A file that ALCHEMAX made earlier and kept.** It carries the version of the design it was made for. A solid of an older state goes into a folder named `solids-of-design-version-N`, with a note that it may no longer fit.
- **A file of yours, or one that you changed.** Nobody knows which state of the design it belongs to, and the note says so.

## What never goes in

- Nothing of another project, no session key and no setting of this computer
- No file behind a link, and nothing outside the project folder
- No text file that holds something that looks like a key, or the name of a folder on this computer. It is named under "left out", so that you can look at it and add it by hand
- Readings that you never confirmed
- A file above 8 MB, more than 600 files, or more than 40 MB in all. What does not fit is named

In texts that are written now, the name of a folder on a computer is replaced by "(a folder on a computer)". That also goes for `design.json`, so a summary that named such a folder reads differently there.

## Checking a package

ALCHEMAX reads every package back before it hands it over: one folder, a manifest, exactly the files that the manifest lists, every checksum, and a design that can be read. A package that fails is not handed over.

You can check one yourself: `shasum -a 256 wiring.csv` has to give the value that `manifest.json` lists.

## What it does not show

The package is a record of a design. Nothing in it was built or measured by ALCHEMAX. A drawing or a solid shows where things are meant to be, and proves no fit. A program in it may never have run on a board. Cells that begin with `=`, `+`, `-` or `@` get a `'` in front, so that a spreadsheet does not run them.

The checksums show that a file is the one that was written. They do not show who wrote the package: there is no signature.
