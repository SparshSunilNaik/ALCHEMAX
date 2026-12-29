# Demonstrations

## Six inventions from sentence to export

`npm run demonstrate-invention` starts a real ALCHEMAX with an empty data folder of its own and takes six made-up inventions through every workbench, over real HTTP and the real conversation. It takes about two and a half minutes. Your own data is not opened, nothing leaves this computer, and **no language model takes part.**

Run on 29 December 2026: **86 steps done, 7 not done with their reason, 0 failed.** 70 of them are the six inventions below, and 16 are the [fifteen workflows](#fifteen-workflows-across-the-workbenches) after them. The designs are in `starters/inventions.ts`, and every name ends in "(fictional)".

| | Invention | Controller |
| --- | --- | --- |
| A | Desk clock with a small display and two buttons | ESP32-DevKitC V4 |
| B | Pocket terminal with a running light and a shutdown button | Raspberry Pi Zero 2 W |
| C | Desk weather station with two sensors and a display | Raspberry Pi Pico W |
| D | Reaction game with two lights and two buttons | Raspberry Pi Pico |
| E | Sensor hub with a bus switch and two sensors | Seeed XIAO ESP32C3 |
| F | Status display with a colour display, a light and a button | ESP32-C3-DevKitM-1 |

| Step | A | B | C | D | E | F | What did the work |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A sentence becomes a draft, a press makes the project, and its plan of 20 items is decided item by item | Done | | | | | | Fixed rules |
| The design: requirements, exact parts, wires between documented pins | Done | Done | Done | Done | Done | Done | Made-up design, stored as the owner's own edit |
| Electrical rules and the power of each supply | Done | Done | Done | Done | Done | Done | Fixed rules. No error. The power "cannot be judged yet" in all six, because limits are unknown |
| "Create an enclosure with a removable lid": parts placed, a box around them | Done | Done | Done | Done | Done | Done | Fixed rules. **The screwed lid was rejected in all six**, because the checks said before the decision that a screw post would run through a part |
| Base and lid as solids, a dimensioned drawing and a panel drawing | Done | Done | Done | Done | Done | Done | Real geometry, Manifold 4.0.0 |
| The same solids built by a second program and compared | | | Done | | | | Real OpenSCAD 2026.12.26 |
| A program from the wiring, as files in a proposal | Done | Not done | Done | Done | Done | Done | Fixed rules. B is a Linux computer, and there is no program template for one |
| The program compiled and linked to an image | | | | Done | | | Real compiler, Pico SDK 2.3.1: a UF2 file of 36,864 bytes, built twice with the same result. A, E and F were **not compiled**: no ESP32 compiler is installed |
| A light with its resistor, simulated | | | | Done | | | Real ngspice 45.2: 4.18 mA, against 3.9 mA by hand with an ideal diode |
| "Print the enclosure in PETG": two pieces planned | Done | Done | Done | Done | Done | Done | Fixed rules |
| Bill of materials | Done | Done | Done | Done | Done | Done | Fixed rules. Every price is unknown and shown as unknown |
| Assembly order with dependencies | Done | Done | Done | Done | Done | Done | Fixed rules. No step is marked as done, and the step with power says that nothing shows it to be safe |
| A test plan for the 3.3 V supply, and a telemetry session | Done | Done | Done | Done | Done | Done | Fixed rules and made-up data. The session is labelled "Synthetic demonstration", and it is refused as a reading |
| A sensor is replaced by an accepted proposal, and what is stale is named | | | Done | | | | Fixed rules. Stale in five groups (power, placement, firmware, bill of materials, validation), among them the heat in the converter, the size of the body, the exported solid and the code that talks to the sensor |
| Readiness in thirteen stages | Done | Done | Done | Done | Done | Done | Fixed rules. Six or seven stages have their records. "Physical validation recorded" is "not started" in all six |
| Everything in one file, read back and every checksum compared | Done | Done | Done | Done | Done | Done | Fixed rules. 29 to 39 files each |
| Physical validation | Not done | Not done | Not done | Not done | Not done | Not done | **Nothing was built.** No circuit was powered, no housing printed, no program run on a board, no reading taken |

What the run showed that is not as one would wish:

- **A program for the Seeed XIAO ESP32C3 is written, and the comparison then says that `platformio.ini` names no board.** ALCHEMAX does not know what PlatformIO calls this board, so the owner has to fill it in.
- The main boards have no height on record. They are placed without one and counted in no check and not in the size of the box, and every answer says so. The boxes of B and D are therefore smaller than their boards.
- Parts are placed in rows on the floor. That is a start, and no layout.
- The displays have two possible I2C addresses and none is chosen, so the generated program does not talk to them and says so.

### Fifteen workflows across the workbenches

The same command goes on with fifteen workflows, on the same server and the same made-up designs. A to H point at steps of the table above. I to O run by themselves.

| | Workflow | What came out | What did the work |
| --- | --- | --- | --- |
| A | An invention described in words | A draft, a project by one press, and a plan of 20 items decided one by one | Fixed rules |
| B | A replaced part | Named for wiring and power (4 wires and two loads to look at), for the housing (the size of the body and the exported solid are stale) and for the program (the code that talks to the part is stale) | Fixed rules |
| C | A real enclosure | Base and lid as closed solids, a dimensioned drawing and a panel | **Real geometry, Manifold 4.0.0**, and OpenSCAD 2026.12.26 for one |
| D | A program for the Pico | A complete image of 36,864 bytes, the same in a second build | **Real compiler, Pico SDK 2.3.1** |
| E | A circuit | 4.18 mA through a light, against 3.9 mA by hand | **Real ngspice 45.2** |
| F | Bill of materials | 7 lines, 7 prices unknown and shown as unknown | Fixed rules |
| G | Assembly and measuring | Steps with dependencies, a test plan, and a made-up session that is refused as a reading | Fixed rules, made-up data |
| H | One file | 36 files, every checksum read back | Fixed rules |
| I | A sentence that leans on the one before | "Keep the enclosure below 250 millimetres wide", then "actually make that 200": a second proposal with 200 mm, the first untouched. "Design a small desk gadget using those components" after the idea: a draft that names the parts of the message before | Fixed rules |
| J | Several wishes and a condition | "Create ventilation openings on both sides without increasing the height, and prepare a bill of materials and assembly guide." Without a model: every part of the message is named in the answer, the bill of materials is answered, and **nothing is prepared**, because a workbench cannot weigh the condition about the height yet | Fixed rules |
| J | The same with the local model | In about 6 s the answer begins with how the model read the message. **Nothing is prepared** here either: since the review of that night, what a model read is only offered as buttons. The design did not change | **Local model qwen3:4b**, and fixed rules for everything that is carried out |
| K | Another program tries to change a design | `proposal_create` with a mechanical operation is refused. None of the 84 tools accepts, rejects or undoes. A body proposed as "verified" with a link waited, and after the owner accepted it, it is in the design as an AI suggestion | Stand-in program, **real MCP process** |
| L | A proposal that is out of date | "Make the enclosure 10 mm longer" waited, the owner changed the housing by hand, and accepting the old one answered: "The inside of the enclosure changed after this was worked out" | Fixed rules |
| M | How high a supply can get | Four NiMH cells without a full voltage on record and a sensor for 3 to 5 V. Behind a switch: open question. An ESP32 board with a pin labelled 5 V on a source of 5 to 20 V: open question. Through a board pin that only passes the battery on: open question. Behind a real fixed 3.3 V regulator: no finding | Fixed rules, on stored numbers. No simulation |
| N | The new tools for other programs | 84 tools found, all 59 older ones among them. Of 15 calls across mechanics, bench, firmware, fabrication and the invention, 13 answered and 2 said why not ("Nothing was built yet", "There is nothing to propose"). 4 proposals wait, the design is unchanged | Stand-in program, **real MCP process**. No model, and neither Claude Code, Codex nor OpenCode was run |
| O | The owner's own Cyberdeck | Opened read-only: 1 project and 6 revisions with the checksums from before any of this work. On another computer this step says "only on the owner's computer" | Comparison of checksums |

**Nothing here was built or measured.**

## Twenty demonstrations of 1.3.0-dev.2

`npm run demonstrate-integrity` starts a real ALCHEMAX with an empty data folder of its own and shows what this version is about: that nothing counts without proof. It takes about 30 seconds. Your own data is not opened, nothing leaves this computer, and **no language model takes part in any of them.**

Run on 28 December 2026. All 20 worked. **Invented** means parts or data sheets made up for this. **Stand-in** means a small program that connects through the real MCP server process as Claude Code or Codex would, with no intelligence behind it.

| | Demonstration | What came out | What did the work |
| --- | --- | --- | --- |
| A | A value that the document proves | 2.7 to 3.6 V is filled in, and waits for you | Fixed rules, invented data sheet |
| B | "3.3 V / 5 V" | No number. The line is shown | Fixed rules, invented data sheet |
| C | A working range up to 5.5 V, and damage from 4 V | Named as a contradiction | Fixed rules, invented data sheet |
| D | Two sources that disagree | Both are kept, and none is chosen | Fixed rules, invented data sheet |
| E | A wire to a pin whose function nobody knows | "Possible", with what is missing, and not "checked" | Fixed rules, invented parts |
| F | A part whose current nobody knows | The sum is called incomplete | Calculation, invented parts |
| G | 5 V on a part for 3.6 V | Confirmed incompatibility | Fixed rules, invented parts |
| H | A wire in place of the resistor of a light | "No", with what the rules would find then | Fixed rules, conversation |
| I | A driver that limits the current by itself | No resistor is asked for | Calculation, invented parts |
| J | A program tries to change a design by itself | Refused, with the reason. It can hand in a proposal | Stand-in, **real MCP process** |
| K | A proposal that is no longer true | Refused. The wire it stood on had changed | Fixed rules |
| L | The program is killed between two files | At the next start both files are as before | **Real processes** |
| M | A task for one project asks about another | Refused | Stand-in, **real MCP process** |
| N | "Add a sensor" | It asks which one, and prepares nothing | Fixed rules |
| O | Two wishes and two conditions in one message | One condition "not proven", one "kept" | Fixed rules |
| P | The simulator | The 24 demonstrations of the circuits work | **Real ngspice 45.2** |
| Q | Quick, standard and full tests | What each one runs | A list, not a run |
| R | Tests that were put together | They still pass, and [faults that were put back were found](TEST_PERFORMANCE.md#what-was-put-together) | Tests |
| S | A fault of the past | A light without a resistor is found | Fixed rules, invented parts |
| T | The Cyberdeck | Letter for letter the same. This is the design that comes with ALCHEMAX. The owner's copy was compared by checksum | Comparison |

**Nothing here was built or measured.**

## Twenty-four demonstrations of 1.3.0-dev.1

`npm run demonstrate-circuit` starts a real ALCHEMAX with an empty data folder of its own, makes invented projects and goes through all of this in about five seconds. Your own data is not opened, nothing leaves this computer, and no language model takes part.

It was run on 28 December 2026. All 24 worked. The last column says what was real. **Stand-in** means a small program that connects through the real MCP server process as Claude Code, Codex or OpenCode would, but has no intelligence behind it.

| | Demonstration | What came out | What did the work |
| --- | --- | --- | --- |
| A | A documented pin list | GP4 of the Pico 2 is at place 6, from the maker's document | Fixed rules, **real document** |
| B | Place on the connector and GPIO number | "GPIO 4" is place 6, and "pin 4" is GPIO 2 | Fixed rules |
| C | A wire as a proposal | It waits. The design is unchanged | Fixed rules |
| D | Rejecting it | No revision | Interface |
| E | Approving it | Version 1 became 2 | Interface |
| F | Undo | Letter for letter as before | Interface |
| G | A 5 V output on a 3.3 V pin | Confirmed incompatibility, before anything is decided | Fixed rules |
| H | A part with unknown pins | It says so, asks for the data sheet and prepares nothing | Fixed rules |
| I | A part with unknown current | The part is named, and nobody is told that the supply is enough | Calculation |
| J | Three supplies in a row | Two sums that are only a lower limit, and one that is known. None is called enough, because figures are missing | Calculation, stand-in |
| K | Do two parts understand each other? | I2C lines matched, and one thing that could not be compared | Fixed rules, stand-in |
| L | Pins from a data sheet | Six pins. A row without a kind stayed out, and 6.5 V stayed a damage limit | **Real PDF reading**, invented data sheet |
| M | Two pages that contradict each other | Both shown, and not saved | Fixed rules, invented data sheet |
| N | A steady voltage | 1.6667 V. By hand: 1.6667 V | **Real ngspice 45.2** |
| O | A capacitor that charges | 3.1606 V after one second. By hand: 3.161 V | **Real ngspice 45.2** |
| P | Parts that cannot be simulated | Left out by name, and a circuit without a source is refused | Fixed rules, stand-in |
| Q | What the simulation assumes | Every part with its value and its simplification | Fixed rules, stand-in |
| R | "Add a knob" in everyday words | It asked which of two knobs, then prepared eight items | Fixed rules |
| S | Explaining a warning | A boot pin, why it matters and what to do | Fixed rules |
| T | The circuit for another program | 43 pins with limits and sources | Stand-in, real MCP process |
| U | A program that wants to decide | None of 59 tools decides. Without the owner's key: refused. Another project: refused | Stand-in, real MCP process |
| V | The simulator is killed while it works | An error, nothing kept, and the next run worked | **Real processes, real ngspice** |
| W | A proposal that has become old | Refused, with the old and with the new version | Fixed rules, interface |
| X | The Cyberdeck | All 13 parts, 18 wires and notes unchanged. This is the design that comes with ALCHEMAX, not your copy | Fixed rules |

**Simulated or calculated, never built.** None of these circuits exists as hardware.

## Twenty-four demonstrations of 1.2.0-rc.3

`npm run demonstrate` starts a real ALCHEMAX with an empty data folder of its own, makes two made-up projects and goes through all of this in about ten seconds. With `npm run demonstrate -- --model` the local model takes part, which takes about a minute and a half. Your own data is not opened, and nothing leaves this computer.

It was run both ways on 27 December 2026, with `qwen3:4b`. All 24 worked. R runs only without a model and E only with one.

The last column says what was real. **Stand-in** means a small program that connects through the real MCP server process in the same way as Claude Code, Codex and OpenCode do, but has no intelligence behind it. It shows that the limits hold, and says nothing about how well those programs work.

| | Demonstration | What came out | What did the work |
| --- | --- | --- | --- |
| A | An invention from "I want to build something cool using my ESP32, an OLED and a few buttons" | Ideas or a draft. No project until the button | Rules. In the second run the real local model read it |
| B | What can be built with the parts that are there | Ideas from the parts list | Rules |
| C | Choosing who reads the conversation | The choice counts for this conversation. A program that cannot be asked is refused | Interface |
| D | What each program can do | Five entries, each with what is proven on this computer | Interface |
| E | A task for the local model | It used four tools in 34 seconds and then asked a question | **Real local model** |
| F | Power and checks without any model | Numbers and findings | Rules, calculation |
| G | Handing a task to another program | Prepared, and "connected" only after a program had really connected | Stand-in |
| H | Finding the tools | 54 on an open connection, 30 within the task | Stand-in. **Real Codex** also found all 54 and ran one, without a model |
| I | Only what the task needs | Seven sections, and a list of what was left out. No word of the other project | Stand-in |
| J | A proposal from another program | It waits. The design is unchanged | Stand-in |
| K | The decision | One more version, by a button of the owner | Interface |
| L | A change that is not allowed | Refused. No tool accepts anything | Stand-in |
| M | "I want to replace the Pi 5 with a Raspberry Pi Zero 2 W, remove the storage and see what that does to the power" | One proposal for both changes, and the power before and after | Rules. In the second run the real local model read it |
| N | "How much current does it draw?" after a question about the display | "It" is the display | Rules |
| O | "Actually, forget the fan change. What else ...?" | Nothing was accepted, the fan stays, the question is answered | Rules, or the real local model |
| P | Evidence from another program | Stored as "Not checked" | Stand-in, made-up source |
| Q | Evidence that is none | Refused: a file on the disk, an inexact model, a day in the future, a bare number | Stand-in |
| R | No model there | Says so, and answers the next question by rules | Rules, real server |
| S | Stopping a task | The next call is refused | Stand-in |
| T | ALCHEMAX is killed and starts again | Same design, and the connected program goes on | Real processes |
| U | A proposal from before a change | Refused, with both versions named | Stand-in |
| V | Another project | Refused, and not even its name is shown | Stand-in |
| W | A limit that is used up | Refused after three calls | Stand-in |
| X | The Invention Table | Served with all parts. Its looks and handling are tested in three browsers | Browser tests |

No demonstration used outside research. What real sources give is in the [guide to your own words](NATURAL_LANGUAGE.md#the-demonstrations) and in [RESEARCH_PROVIDERS.md](RESEARCH_PROVIDERS.md).

### What only you can do

Claude Code and Codex with their own models count towards your plans, so they were not started. [AI_INTEGRATIONS.md](AI_INTEGRATIONS.md) has the steps, about five minutes for each.

### Real programs, with the small model of this computer

| Program | Task | What came out |
| --- | --- | --- |
| OpenCode 2.5.1 | "What is the peak current of the main 5 V rail, and is the supply strong enough for it?" Three runs on 27 December 2026 | Two finished, after 148 and 214 seconds. The peak of 4.479 A was right and came from the tool, and both unknown parts were named. In the last run the model worked out a limit of 5.4 A for the supply by itself, while the record says 5 A. One run ended at its limit of four minutes |
| Codex 0.167.1 | The same, two runs | It connected with the prepared line and read the task. No result after 206 and 230 seconds |

So the way from ALCHEMAX to a program and back works with both. How good the answers are depends on the model, and `qwen3:4b` is a weak one for this. The wrong limit shows why ALCHEMAX marks such a text as unchecked.
