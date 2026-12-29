# ALCHEMAX

**An engineering workspace for hardware that runs on your own computer.** Put an invention on the table, take it apart, and see exactly what has been proven and what has not.

![The Cyberdeck pulled apart on the Workbench, with the engineers standing on its parts](docs/images/workbench.png)

ALCHEMAX is made for people who know software and are starting with hardware. It takes an idea through requirements, parts, wiring, firmware, enclosure, assembly and measurement, and explains the electronics along the way. [Start here if hardware is new to you](docs/GETTING_STARTED.md).

> [!WARNING]
> ALCHEMAX cannot tell you that a circuit is safe. It checks data against rules. Before you connect power, measure, and ask someone with experience when mains voltage, batteries or motors are involved.

## Start

You need [Node.js](https://nodejs.org) 26, the long-term version. 25 works as well, 24 does not ([why](docs/RUNTIME.md)).

```
git clone https://github.com/SparshSunilNaik/ALCHEMAX.git
cd ALCHEMAX
npm install
npm start
```

> [!NOTE]
> This is version 1.9.0-dev.3, a development build and no release. Three electrical rules give no pass while the review of the supply check is open. It has pages for mechanics, firmware, fabrication and a laboratory, one model that joins them, 90 tools for other programs, and a conversation that a local model can help to read. **It is not 2.0:** the conversation takes a short list of sentences, the review of the supply rule is not closed, and no person has reviewed anything. [Where it stands](docs/OLYMPUS_STATUS.md), [what to try](docs/OWNER_ACCEPTANCE.md). Compare every value from a data sheet with its page, and the full voltage of every battery with what it feeds. The last version with a release of its own is `v1.2.0-rc.3`, and `git checkout v1.2.0-rc.3` brings it back.

Your browser opens at `http://127.0.0.1:4747`. For another browser, use the link that the terminal prints. It contains your session key, so keep it private.

| Task | Command |
| --- | --- |
| Start without opening a browser | `npm start -- --no-open` |
| Use another port | `ALCHEMAX_PORT=5000 npm start` |
| Keep data in another folder | `ALCHEMAX_DATA=/path/to/folder npm start` |
| Back up everything | `npm run backup` |
| Stop | `Ctrl+C` |

ALCHEMAX was developed and tested on macOS. Linux and Windows are untested.

## Say what you want

There is one line at the bottom of the workbench. Write a question, a problem, a change or an idea, and ALCHEMAX looks at the open project, uses its tools and shows what it found.

![Three wishes in one message, and the design now and with the change. Nothing has changed yet](docs/images/conversation.png)

| You write | You get |
| --- | --- |
| I want to build a small desk clock that shows the temperature | A draft with parts, planned wires and open questions |
| Explain the current power budget | The rails, with what is known and what is not |
| Add a temperature sensor | The design now and with it, and a proposal |
| Replace this Raspberry Pi 5 with a Raspberry Pi Zero 2 W | What cannot come along, what has to change and what nobody knows |
| Is it safe to connect the ESP32 to 12 V? | A plain no, with the documented limit |

![A draft made from one sentence, beside the table](docs/images/sentence-draft.png)

Half sentences, slips of the keyboard and several wishes at once are fine: "lose the fan, a second knob would be nice too, and what does all that do to the power?" **[Building with ALCHEMAX using your own words](docs/OWN_WORDS.md)** shows how to talk to it.

**A sentence never changes a design.** It ends in an answer, a draft or a proposal, and you press the button. Fixed rules do the work, so no language model is needed. A small local one helps with unusual sentences. [What you can say, and what it cannot do](docs/NATURAL_LANGUAGE.md)

## The Workbench

The invention is in the middle. Six perspectives show the same project: assembled, exploded, as an architecture, as wiring, as an enclosure, and with its open problems. Pick a part and its real data appears, with the source of each number. You can arrange the drawings, hide parts, pin notes and undo.

![The same Cyberdeck assembled](docs/images/assembled.png)

Sixteen instruments sit below the table. Each says whether its values are calculated, documented, simulated or measured.

![Diagnostics with the power budget open below the table](docs/images/instruments.png)

Every project gets its own table, not only the Cyberdeck. [How it works](docs/WORKBENCH.md).

## Circuits you can draw, ask about and simulate

![A controller with a sensor, a display, a button and an LED on the Electronics page](docs/images/electronics.png)

Draw a wire, or write "Connect SDA of S1 to IO21 of U1". Before it becomes part of the design you read what the records say about it. **A line never means that two pins fit together.** Each wire gets one of five answers, from "confirmed incompatibility" to "no detected issue within the implemented checks". When a value is not on record, the answer is "missing evidence".

- **[Your first circuit with ALCHEMAX.](docs/FIRST_CIRCUIT.md)** Ten minutes, no hardware, no knowledge needed
- [The Electronics page](docs/ELECTRONICS.md), [drawing wires](docs/WIRING.md), [pins](docs/PINS.md), [power](docs/POWER.md) and [sentences to try](docs/CIRCUIT_SENTENCES.md)
- [From a data sheet to a checked value](docs/DATASHEETS.md): pin tables and limits are read from a PDF, and you approve each line
- [What ALCHEMAX can and cannot say about safety](docs/SAFETY.md)

**Simulate what you have drawn.** Real ngspice calculates steady values and values over time. What it cannot calculate is listed by name.

![A capacitor that charges, simulated from the wiring](docs/images/simulate.png)

## Any part, not only the ones listed

The library holds 70 parts. Any other part can join it once you have checked its documents. ALCHEMAX finds the page, reads it with fixed rules and shows every number with the exact words it came from. You approve what is right, and the rest stays unknown.

![Raspberry Pi 3 Model B found at its maker and at shops](docs/images/search.png)

![Statements read from the official pages, each with its wording and its source](docs/images/review.png)

**Replace a part and see what follows.** Which wires come along, what no longer fits, what the power budget says and what nobody knows yet. Nothing changes until you accept it.

![A Raspberry Pi 3 Model B compared with the Raspberry Pi 5 of the Cyberdeck](docs/images/replace.png)

**What works without a key:**

| You want to | Works without a key |
| --- | --- |
| Find boards and modules of the 15 makers, shops and registries that ALCHEMAX knows | Yes |
| Read any public product page or PDF whose address you paste, or a file from your disk | Yes, unless the site refuses programs |
| Search the whole web by keyword | **Not dependably.** The free shared access of Marginalia answered none of 8 test searches on 26 December 2026. Your own key for Marginalia or Brave, or a SearXNG server, is meant to solve this, but was only tested with made-up answers |

Only the words you type are sent, and every request is listed. [How it works](docs/COMPONENT_INTELLIGENCE.md).

**Write down what you own**, even if you do not know the exact model. ALCHEMAX then says what a project still needs and never guesses which board you have.

![A list of owned parts with a Raspberry Pi 3 whose model is not settled](docs/images/owned.png)

## The engineers

Six engineers live on the invention. An engineer goes to work only when a real job is recorded, and celebrates only after that job has succeeded. Click one to see the current job, the last result and the evidence.

![Bolt has finished an enclosure model while Volt walks over to check the wiring](docs/images/engineers.png)

| Engineer | Work |
| --- | --- |
| Chip | Firmware and microcontrollers |
| Volt | Electrical design, wiring and power |
| Flux | Schematics and PCB |
| Bolt | Mechanical design and fabrication |
| Scout | Components, datasheets and research |
| Probe | Validation, simulation and test evidence |

## From idea to bench

**Start with a sentence.** Say what you want to build, what you have and what must not change. The draft shows what it understood, what it did not, and which boards would do. The project page then names the next useful step.

![A draft for measuring how damp the soil is, with the owner's Raspberry Pi left open](docs/images/draft.png)

**Check the design.** 38 electrical rules say what they found, why it matters, what to do and what they cannot see. A missing figure is an open question, never a pass.

![An open question about the current of a supply rail, explained](docs/images/checks.png)

**Change it on purpose.** Rules or an AI client propose changes. You see each one before it happens and accept or reject it by itself. Nothing is applied for you.

![A proposal with ten new checks, waiting for a decision](docs/images/proposals.png)

**Build it step by step.** The [assembly guide](docs/ASSEMBLY.md) lists parts, tools, wires, warnings and the readings to take. Only you can finish a step.

![An assembly step with four readings to take](docs/images/assembly.png)

**Write down what you measured.** The [notebook](docs/MEASUREMENTS.md) keeps tolerance, uncertainty and instrument, and never deletes a reading.

![A sample reading within its tolerance](docs/images/readings.png)

**Try a circuit by itself.** Under Experiments you can build a small one by hand, without a project.

![An RC filter solved over time](docs/images/circuit.png)

## CYBERDECK, Prototype Zero

A complete starter project: requirements, three concepts, 13 parts, wiring, enclosure, risks, seven stages and nine bench steps. Every requirement is still a proposal, every stage is open, and nothing has been built. [Take the walk through it](docs/CYBERDECK.md).

![The Cyberdeck project page](docs/images/cyberdeck.png)

## What really ran

"Supported" can mean many things, so this table says what happened on the development computer.

| Tool | State | What was proven |
| --- | --- | --- |
| Electrical rules, power budget | Included | Compared with a second model on 8,000 random designs, and the currents with separate solvers on more than 30,000 random circuits |
| ngspice 45.2 | Included | Real runs, compared with hand calculations. [Evaluation](docs/EVALUATION.md) |
| Search and reading of product pages | Included | Real pages of Raspberry Pi, Espressif, SparkFun, Bosch Sensortec and Seeed Studio. 28 statements for a Raspberry Pi 3 Model B |
| Manifold (enclosures) | Included | Real STL files, closed and of the expected size |
| clang logic tests and Cortex-M objects | Real tool | Compiled and run |
| Raspberry Pi Pico SDK 2.3.1 | Real tool | Complete images for three boards, read back and built twice. **Never flashed** |
| OpenSCAD | Real tool | Same size and volume as the built-in geometry |
| Serial monitor | Virtual port only | No real board was connected |
| PlatformIO, Arduino CLI | Stand-in programs | Detection, commands and error reading |
| KiCad ERC, DRC, Gerber | Stand-in programs | KiCad was not installed. The schematic writer has never been opened in it |
| ESP-IDF | Not tested | |

The Pico SDK and OpenSCAD are optional: `npm run tools -- pico openscad` puts checked copies into this folder. ALCHEMAX installs nothing by itself.

## AI, if you want it

![Who can help, what each may do, and a task that waits for an answer](docs/images/intelligence.png)

In this picture a test program plays the part of Codex. The real Codex has connected here and read a task, but its own models were never asked.

- **MCP server** with 90 tools, 25 of them for the workbenches of mechanics, bench, firmware, fabrication and the invention as a whole, and 6 for proposals that build on each other, for Claude Code, Codex, OpenCode and other clients. Configuration files are included.
- **Ollama** for open questions and unclear sentences, with a model on your own computer. The conversation works without it.

- **One task, one program.** Hand a single task to Claude Code, Codex, OpenCode or the local model. It sees one project, a few tools and a limit, and you watch each step.

Everything works without a model. Whatever an AI writes is a suggestion until you accept it. Claude Code has not been run here, because that uses a plan. **[Using Claude Code, Codex, OpenCode and Ollama with ALCHEMAX](docs/AI_PROGRAMS_GUIDE.md)**, and [what each of them can do and what was tried](docs/PROVIDER_MATRIX.md).

## Your data and security

Everything is in the `data` folder, which git ignores. There is no account, no telemetry and no cloud. The server accepts connections from your own computer only.

- `npm run backup` copies everything and reads it back. A project can also travel as one file. [Backup, restore and moving](docs/PORTABILITY.md)
- Separate AI agents reviewed the security before 1.0, 1.1, 1.2 and this version. Every problem they reported is fixed or written down. **No person has audited it.** [Security](docs/SECURITY.md)

## Limits

- It cannot flash a board or control hardware. That is on purpose.
- No design made with ALCHEMAX has been built yet, and no reading has come from real hardware.
- No electrical engineer has reviewed the rules, the calculation of currents or the catalogue.
- The table is an illustration. Only the enclosure is drawn to scale.
- The conversation understands English. It gets a little less than half of longer, unseen conversations fully right with the small local model, and a third without one. It says what it did not understand in most cases. [Measured results](docs/LANGUAGE_BENCHMARK.md)
- Keyword search of the whole web is not dependable without a key of your own. Discussions and open projects are found without one.
- Pin tables are read from a data sheet only when they are text. A table that is a picture has to be typed in.
- A simulation uses ideal parts. Chips, heat, noise and the layout of a board are not in it.
- Circuit sentences follow fixed rules. Many ordinary ones are not understood yet, and then ALCHEMAX asks or says so.
- The catalogue has no prices, because none were checked.
- It cannot read an oscilloscope.

## Tests

| Check | Result for 1.3.0-dev.2 |
| --- | --- |
| Unit and integration tests | 4,733 passed |
| Browser tests | 168 passed in Chromium, 161 in Firefox, 159 in WebKit |
| Automatic accessibility check (axe) | No violations on 22 pages and in the conversation |
| 30 minutes of steady use with a killed server halfway | 777 actions, 36 wires and 36 simulator runs among them, 0 problems, memory level |
| 150 questions about proof and safety, written by an AI agent that had not seen the program | 98 right. No wrong number from a data sheet and one dangerous wire missed. 25 failed because ALCHEMAX does not know the sentence "Move … from … to …". [All of them](docs/EVALUATION.md) |
| 152 questions about circuits, measured with 1.3.0-dev.1 | 122 right. Another set, so the two numbers cannot be compared |
| 170 whole conversations nobody had read before, measured with 1.2.0-rc.3 | 47 % right from start to end with a small local model, 31 % without. Not measured again, and not better since. [Method](docs/LANGUAGE_BENCHMARK.md) |
| 20 demonstrations of this version, 24 of circuits and 24 of 1.2, on made-up projects | 20, 24 and 23, with one left out, because it needs a model. [What was real in each](docs/DEMONSTRATIONS.md) |
| Known vulnerabilities (`npm audit`) | 0 |

Details and exact commands are in [TESTING.md](docs/TESTING.md). What is ready and what is not: [Release readiness](docs/RELEASE_READINESS.md).

## Documentation

- **A whole invention:** [Trying it yourself](docs/OWNER_ACCEPTANCE.md), [Building your first invention](docs/FIRST_INVENTION.md), [Mechanical design](docs/MECHANICAL.md), [Firmware](docs/FIRMWARE.md), [Fabrication](docs/FABRICATION.md), [Assembly](docs/ASSEMBLY.md), [Measurements and the laboratory](docs/MEASUREMENTS.md), [One model across the workbenches](docs/UNIFIED_MODEL.md), [The invention package](docs/INVENTION_PACKAGE.md), [Where the work towards 2.0 stands](docs/OLYMPUS_STATUS.md)
- **Circuits:** [Your first circuit](docs/FIRST_CIRCUIT.md), [The Electronics page](docs/ELECTRONICS.md), [Drawing wires](docs/WIRING.md), [Pins](docs/PINS.md), [Data sheets](docs/DATASHEETS.md), [Rules](docs/ELECTRICAL_RULES.md), [Power](docs/POWER.md), [Simulation](docs/SIMULATION.md), [Sentences](docs/CIRCUIT_SENTENCES.md), [Safety](docs/SAFETY.md), [Evaluation](docs/EVALUATION.md)
- **Use it:** [Getting started](docs/GETTING_STARTED.md), [Your own words](docs/OWN_WORDS.md), [Everything you can say](docs/NATURAL_LANGUAGE.md), [Handover](docs/HANDOVER.md), [Workbench](docs/WORKBENCH.md), [Cyberdeck](docs/CYBERDECK.md), [Assembly](docs/ASSEMBLY.md), [Measurements](docs/MEASUREMENTS.md), [Moving and backup](docs/PORTABILITY.md)
- **Engineering:** [Engineering model](docs/ENGINEERING_MODEL.md), [Electrical audit](docs/ELECTRICAL_AUDIT.md), [Components](docs/COMPONENTS.md), [Component Intelligence](docs/COMPONENT_INTELLIGENCE.md), [Research sources](docs/RESEARCH_PROVIDERS.md), [Firmware](docs/FIRMWARE.md), [PCB](docs/PCB.md), [Mechanical](docs/MECHANICAL.md)
- **Program:** [Working on it](docs/DEVELOPER_GUIDE.md), [Architecture](docs/ARCHITECTURE.md), [Workflows](docs/WORKFLOWS.md), [AI programs, the short guide](docs/AI_PROGRAMS_GUIDE.md), [Setting them up](docs/AI_INTEGRATIONS.md), [What each can do](docs/PROVIDER_MATRIX.md), [Handing over a task](docs/AGENT_TASKS.md), [Demonstrations](docs/DEMONSTRATIONS.md), [Tools and limits](docs/TOOLS.md), [Other agent systems](docs/HARNESS_INTEGRATIONS.md), [Security](docs/SECURITY.md), [Testing](docs/TESTING.md), [Language measurements](docs/LANGUAGE_BENCHMARK.md), [Third-party software](docs/THIRD_PARTY.md)
- **State:** [Usability audit](docs/UX_AUDIT.md), [Release readiness](docs/RELEASE_READINESS.md), [Roadmap](docs/ROADMAP.md), [Checkpoints](docs/CHECKPOINTS.md), [Changelog](CHANGELOG.md)

## Licence

There is no licence. The code is public to read, and all rights are reserved.
