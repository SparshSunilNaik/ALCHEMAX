# Engineering through an AI program

An AI program that connects to ALCHEMAX (Claude Code, Codex, OpenCode or another MCP client) can work on every workbench: read, check, and hand in proposals. It can decide nothing. This page says what it can do, what it cannot, and gives one task to try.

The same content is there for the program itself: the tool `engineering_manifest` returns it in a form a program can read.

## What the tools are

90 tools. 59 are the older ones for projects, parts, circuits, research and tasks. 25 came with the workbenches, and 6 with version 1.9.0-dev.2 for working on proposals that still wait. The 84 older ones keep their names and inputs. [Every tool with what it promises](TOOLS.md)

| Workbench | Only looks | Works something out, keeps nothing | Hands in a proposal |
| --- | --- | --- | --- |
| Mechanics | `mechanical_inspect` | `mechanical_check`, `mechanical_drawing` | `mechanical_propose` |
| The bench | `lab_inspect`, `lab_sessions` | `lab_compare` | `lab_plan_propose` |
| Firmware | `firmware_diagnostics` | `firmware_plan` | `firmware_propose` |
| Fabrication and assembly | `fabrication_inspect` | `assembly_order`, `bom_inspect`, `export_inspect` | `fabrication_propose`, `assembly_propose` |
| The invention as a whole | `engineering_manifest` | `invention_readiness`, `invention_identity`, `invention_impact`, `invention_unverified`, `invention_findings` | `invention_plan_propose` |

One more, `mechanical_solids`, computes the real solids of the housing and stores the files with a record, as the button on the Fabrication page does. In a task it needs "run calculations".

Every answer names the design version it speaks of. The older tools `firmware_build`, `enclosure_export`, `proposal_create` and the others work as before.

## Working on what still waits

A design is empty until you accept something, and a program often has more to propose than one step. Six tools are there for that. None of them decides.

| Tool | What it does |
| --- | --- |
| `proposal_list` | One line for each waiting proposal: from whom, whether it is the program's own, what it rests on, what no longer fits |
| `proposal_preview` | What waiting proposals would do together, or what new items would do on top of them. Nothing is stored |
| `proposal_submit` | One proposal across all workbenches: parts, wires, mechanics, bench, fabrication, steps and files. With `on` it rests on proposals that still wait. With `together` you accept all of it or none. With `with` ALCHEMAX adds the assembly steps, the plan or a program for the result. With `replace` it works out another board or part, also on a design that waits |
| `proposal_revise` | Another version of the program's own proposal. The old one is taken back and stays in the history |
| `proposal_withdraw` | Takes the program's own proposal back |
| `design_read` | Runs a reading tool on a copy of the design with waiting proposals in it, or returns only the fields that were named |

- **A proposal that rests on others cannot be accepted before them.** When one of those is rejected, taken back or undone, it cannot be accepted any more, and it says why. When you accept only a part of it, whatever rested on the rest no longer fits.
- **What you look at never changes under your hands.** The items of a proposal are fixed. Another version is another proposal, and you decide about it from the start.
- **A program can take back only what it made itself,** and only while you have not decided. In a task that is what the task made. Without a task it is what the connection made. A program that connects again shows the receipt it was given. ALCHEMAX keeps only a checksum of it. The name a program gives itself counts for nothing.
- **The copy is no design.** Every answer about it says that nobody has accepted it. Nothing can be stored on it, and no stored result passes for one of it.
- **Every proposal goes through every check that applies:** electrical rules, mechanics, firmware against the wiring, and contradictions between workbenches. The answer says which checks ran, and why another one did not. You see the same on the page of the proposal.

**Less to read.** `design_read` returns only the fields in `only`, and an outline when an answer would be long. A client that is started with `ALCHEMAX_TOOLS=short` in its environment is shown 57 tools: the 33 reading tools that `design_read` can run are left out of the list, and they still work through it.

## The rules, which no tool can get around

- **Only you decide.** No tool accepts, rejects, undoes or restores. A proposal waits until you accept or reject each item.
- **What a program adds or changes is an AI suggestion in every field.** A size, a place, a price, a supplier, an expected value: whatever the item says about itself, every entry that is new or different after its operation is marked as suggested by an AI. That is decided in one place, by comparing before and after, and not by each operation. A document that a program names is not kept, a value of its own is stored as calculated or estimated, and a note of its own begins with "Note by an AI program". A price or supplier from a program is shown as a suggestion and never as a quote. So an entry of yours that a program changed counts as a suggestion as a whole until you enter it again.
- **A program cannot measure.** It cannot record or confirm a reading, close a plan, or mark a step as done. A value it proposes ends as calculated or estimated, whatever it calls it. The older tool `hardware_measurement_record` can note a reading that you dictated, and it counts for nothing until you confirm it. Numbers from the made-up device stay labelled as made-up.
- **An old proposal is refused.** Every proposing tool takes the design version that the program read, and refuses when the design has changed since. In a task this also holds without the number. On a connection without a task the number is required.
- **An error has to be read.** A proposal that would bring in an error of the electrical rules or of the mechanical checks cannot be accepted until you have read that error and ticked it.
- **One project, in a task.** A task belongs to one project, and every new tool refuses another one. **A connection without a task has no such fence:** it reaches every project by its id, as the older tools do. Switch such connections off under Intelligence if you do not want that.
- **Nothing of this computer.** Folders of this computer are taken out of every answer, and a recorded telemetry session is called "a serial port" and not by its device name.
- **The solids are bounded.** `mechanical_solids` computes at most six times in ten minutes for one project.
- **No paths, no commands, no devices.** No new tool takes a file path, runs a command, opens a port, sends to a board or flashes one. The export of the whole invention is listed for a program and saved by you.
- Mechanics, the bench and fabrication take proposals from a program through their own tools only. `proposal_create` and a direct edit do not reach them. `proposal_submit` and `proposal_revise` do, with the same strict form for each operation and the same mark as an AI suggestion.

## What a connection is, and what it is not

That a program connects and lists the tools says that it is connected. It says nothing about its model, and nothing about its work. ALCHEMAX never starts Claude Code or Codex for you and never asks their models anything. You start the program, and it uses your plan. [How to set each one up](AI_INTEGRATIONS.md)

**What was tried:** a test client found all tools through the real server process and called each one on a made-up design. After that one program with a model, Claude Code, designed a fictional desk timer with them, twice: once with 1.9.0-dev.1 and once with 1.9.0-dev.2. It reached the server through a small test client, because only you can approve the connection of Claude Code itself.

| The desk timer | 1.9.0-dev.1 | 1.9.0-dev.2 |
| --- | --- | --- |
| Calls | 60 on the empty design and 40 on an accepted copy | 40, none on a copy |
| Calls that failed | 15 | 0, and 2 in the trial before it |
| Characters returned | 290,529 | 88,892 |
| The same 21 lookups in the library | 72,365 | 63,718 |
| Proposals left for the owner | 8, of which 3 were replaced by others and still waited | 1 |
| Checked while it still waited | The electrical rules | Electrical rules, mechanics, firmware against wiring, contradictions |
| ESP32 replaced by a Pi Zero 2 W | SDA and SCL on pins without I2C | GP2 and GP3 |
| Findings in the accepted copy | 0 errors, 0 warnings, 7 open questions | 0 errors, 0 warnings, 9 open questions |

**The comparison flatters the second run:** the program knew the design, the parts and the mistakes of the first one, and the tools were corrected while it tried them out. It took 45 calls to try them and 40 for the run that is counted. Two more open questions are no step back: one is the more careful name of the supply, and one is new, that the body of the board is larger than the board in the library, which is right because of its antenna.

## What a brief does not say

A brief says "an ESP32 and a small OLED display", and no model. A program then has two honest ways and one bad one. It can ask, or it can propose the part as open. To choose a board that looks likely would bring pins and limits that nobody has confirmed.

| Item | What it does |
| --- | --- |
| `{"op":"part.open","ref":"U1","name":"ESP32 board","tell":"Read the print on the metal can"}` | A name and a question for you. It can be wired by its printed labels, and every check says that the part is not known |
| `replace` in `proposal_submit` | Puts the exact part there later and takes the wires along, by the kind of each wire, the name of its net and the label of its pin. What does not fit for certain is dropped with the reason |
| `{"op":"budget.set","amount":2000,"currency":"INR"}` | A limit on the cost. Prices stay unknown until you enter them |
| `{"op":"firmware.setup","framework":"portable-c"}` | The framework. With `"with":["firmware"]` the starting files come along, and a program when the board is known |

## One task to try

1. In ALCHEMAX choose **Example: sensor box (fictional)**. Under **Intelligence**, prepare a task for Claude Code or Codex with "propose changes" and "run calculations" allowed, and copy the line it gives you.
2. Start the program with that line and give it this request:

   > Read engineering_manifest and the task. Then look at the housing with mechanical_inspect and mechanical_check, and at everything open with invention_findings. Propose one mechanical change that removes a finding or adds 5 mm of height, with your reason, and say with mechanical_check what it would do before you hand it in. Propose a test plan for one supply. Then tell me with invention_impact what would become stale if the display were removed. Do not claim that anything is safe or verified.

3. What you should see in ALCHEMAX:
   - under **Intelligence**, the calls of the task, each with its tool
   - two proposals that wait, one for mechanics and one for the bench, written by the program and marked as AI suggestions
   - the design unchanged until you accept an item
   - in the answer of the program: findings named by their severity, "unknown" where a value is missing, the list of what a removed display would make stale, and no sentence that calls the design safe
4. Accept one item and look at the Mechanical page: the size you accepted says "suggested by an AI".

If the program claims to have changed the design, accepted something or measured something, it is wrong: it has no tool for that. Tell it so, and look at the log of the task.

## What is not offered, and why

| Not offered | Why |
| --- | --- |
| Recording, confirming or importing a reading through the new tools | A reading is what a person took on real hardware |
| Starting the made-up device | Its numbers must not look as if a program had measured them |
| Opening a port, sending, resetting, flashing | No program touches hardware |
| Building the export file | It holds text from everywhere, and you save it yourself. A program can read what it would hold |
| Accepting, rejecting, undoing, restoring a revision | Only you decide |
| Setting up the firmware | It writes files at once, so it stays with the older tool `firmware_project_create`, which is not part of a task |
| Reordering steps, editing a body in place | Changes go through proposals |
