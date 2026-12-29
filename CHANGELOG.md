# Changelog

## 1.9.0-dev.5, 29 December 2026

A development build. **It says nothing about electrical safety and nothing about readiness for a release.** The three restricted supply rules still give no pass.

New:

- The Intelligence page and `npm run connection` say which copy of ALCHEMAX this is, which AI program is connected to it now or was last, with how many tools, and the command that starts each program here. With two copies on one computer nobody could tell which one a program had found
- The server tells a program its version when it connects

Corrected, from a review of the last three corrections of 1.9.0-dev.4:

- With two files named `pins.h`, the one that the program includes is changed. When the program does not say which one it takes, none is
- Another board leaves no version of the old platform behind in `platformio.ini`. A value on the next line, or one from another section, is left to you and named
- A limit of a wish that was not prepared is no longer said to be written down. A limit that has no place, because the direction is missing or because it is a current, is named
- "Move the light to IO16, everything else stays as it is" counts the resistor in its line as part of the light, when the two share that line with nobody else
- "Everything else stays" is not called kept when a part goes that may feed the board, or when a program on record was written for the old pins
- The pin file of a test, a library or an example is not taken for the one of the program
- Two AI programs that start at the same moment no longer stop with "database is locked". This happened in 4 of 234 starts in a test, and in 0 of 234 now

## 1.9.0-dev.4, 29 December 2026

A development build. It goes on with the last point from the desk timer: the conversation. **It says nothing about electrical safety and nothing about readiness for a release.** The three restricted supply rules still give no pass.

New:

- **A message is read as a whole.** Several wishes, conditions and facts in one message end in one proposal, each wish worked out on what the ones before leave behind. The answer names what became of every piece
- **A wire and the program together.** "Move the button to IO18 and update the firmware" prepares both, and the files belong to the new wire. A program that ALCHEMAX did not write keeps every line. Only the numbers in its pin file follow
- **Conditions are compared with the design before and after:** a wire, a part, a pin, a size, the current, the order of the assembly. A broken one means that nothing is prepared
- **"What changes if I use the Raspberry Pi instead?"** compares every model of that name and guesses none
- **"What assumptions still need verification?"** and its variants reach the report of what nobody has verified. Before, it answered with the list of owned parts
- A wish about a part that is only in a waiting proposal is answered with that proposal
- **Everyday wording** such as "could you shift the push button over to IO23" is put into the words of the known sentences, and a reason beside a wish is named as a reason
- Measured with 96 requests that nobody had seen: 59 right, where 1.9.0-dev.3 had 44. The goal of 85 of 100 is not met. [Results](docs/EVALUATION.md)

Changed:

- **A wire between two named pins that breaks a rule is no longer prepared.** "Connect VOUT of U2 to GP15 of U1" puts 5 V on a pin for 3.6 V. Until now that became a proposal with a warning that had to be read. Now the answer names the danger and prepares nothing. By hand on the page it goes as before, with the warning

Corrected:

- A revised proposal that rested on another one no longer brings old files or prices back after the owner changed the wiring or the currency
- A revised proposal of a program now sees three changes that it missed: a part without a model that gets its exact board, items that the owner rejected in the proposal below, and a change that the owner made in the design since. Files for the old board leave it, and a price in another currency is refused.

## 1.9.0-dev.3, 29 December 2026

A development build. It goes on with the list from the desk timer: what nobody knows yet can be proposed as unknown. **It says nothing about electrical safety and nothing about readiness for a release.** The three restricted supply rules still give no pass.

New:

- **A part without a known model.** "An ESP32" goes into the design as a name and a question, with no pins, no limits and no size. It can be wired by the labels that are printed on it, and no rule passes it. When you know which one it is, a replacement takes the wires along: 21 becomes IO21 on an ESP32 board and GP2 on a Raspberry Pi. Every such pin says that it has to be compared with the real part
- **A budget by proposal.** Prices that are entered already are never read in another currency
- **Firmware set up by proposal,** with its starting files and a program for the wiring. Without an exact board there are only the starting files, and the answer says so. No file of yours is replaced by a starting file
- **The Raspberry Pi 3 is in the library:** Model B, Model B+ and Model A+, from the documents of the maker. What they do not say is unknown, such as the peak current and how much the 3.3 V pins can give. "Raspberry Pi 3" alone still stays a question

Corrected:

- An idea with a board of which the library knows several models could have got another board. With the new records, "my Raspberry Pi 3" would have become a Raspberry Pi 5. It stays open now
- **A rule about wires gives no pass any more while a wired part has no documented pins.** Two boards without a known model, joined transmit to transmit, counted as "passed" in some rules. They say "not checked" now, with the part. This holds for designs from before as well
- **With two boards in a design, the project file, the pin file and the program speak of one board:** the one that the firmware is set up for. The pin file always took the first one before
- Another version of a proposal leaves out the files that were worked out for a board that changed or went
- A price that waits in a proposal is out of date when the currency of the design changes, and the setup of the firmware when the board changes
- A board that was left out of the design no longer counts as the one that the firmware is set up for
- When the library gets a record that you made yourself before, yours stays the one that counts, and you can still correct it

The 90 tools are the same. Three of them, `proposal_preview`, `proposal_submit` and `proposal_revise`, take the three new kinds of items, and a test now compares all 90 with a stored copy.

## 1.9.0-dev.2, 29 December 2026

A development build. An AI program had designed a desk timer through the 84 tools of 1.9.0-dev.1 and wrote down what was wrong and what got in its way. This version corrects the first three groups of that list. **It says nothing about electrical safety and nothing about readiness for a release.** The three restricted supply rules still give no pass, and their open findings are not corrected here.

Corrected:

- **Another board gets the right pins.** A bus wire goes to a pin that is listed for that very line. With an ESP32 replaced by a Raspberry Pi Zero 2 W, SDA and SCL went to GP4 and GP14, where there is no I2C. Now they go to GP2 and GP3. A line that nobody can name is dropped with the reason, and not guessed
- **A clock output no longer passes for an I2C clock,** so both wrong pins would have been named
- **"Make the enclosure smaller" looks at what stands in it.** It proposed a housing in which the display did not fit
- **A replaced part takes the size of its body in the housing along.** Where the library says that something sticks out of the board, the note comes with it
- **A display or a button without its opening is named,** by the words in its name
- **A pin file with other names for the same pins is no error any more.** A wire that moved still makes the old number stale
- The design's own assumptions and open questions stand in the list of what is not verified
- How openings are placed is written where a program reads it: by their centre

New:

- **A proposal can rest on proposals that still wait.** A program can work out the wiring, then the housing for it, then the program, before you have decided about anything. You decide from the bottom up: one that rests on another cannot be accepted before it
- **A program can hand in another version of its own proposal, or take it back.** Only its own, and only while you have not decided. The old version stays in the history with the reason
- **One proposal across all workbenches,** which you accept as a whole or not at all when its program says that it only makes sense as a whole
- **Every proposal goes through every check that applies:** electrical rules, mechanics, firmware against the wiring, and contradictions between workbenches. The page of the proposal shows what they found
- **Six new tools for other programs,** 90 in all. The 84 older ones keep their names, inputs and rights. [What a program can do](docs/AGENT_ENGINEERING.md)
- **Less to read for a program:** answers without blanks, only the fields it names, an outline when an answer is long, and a shorter list of tools on request

Changed:

- The database gets five new columns for proposals and one for whom they belong to. A copy of the old one is kept beside it before that happens
- A program that sends a file with the checksum of an old version is told so. Nothing is moved onto the newer file

Not done: parts that nobody can identify yet, a budget, setting up the firmware from a proposal, the records of the Raspberry Pi 3, and three of the eight sentences that the conversation misread. They wait for your word.

## 1.9.0-dev.1, 29 December 2026

A development build, made on the branch `development/v2-olympus` and brought into `main` on the owner's word. Being on `main` says nothing about electrical safety, about security, or about readiness for a release. **Not a release candidate:** 63 of 96 unseen sentences were handled right by fixed rules and 65 with the small local model, against a goal of 85 of 100, and the review of the supply rule is not closed. [Where it stands](docs/OLYMPUS_STATUS.md) [What to try](docs/OWNER_ACCEPTANCE.md)

Held back before it went into `main`, because the reviews of the supply rule ended with open findings:

- **Three rules give no pass any more:** the supply voltage range, the logic levels and the regulator headroom. They still report every error, warning and open question. When they find nothing, the result is "No pass" with the reason beside it, and a rule check of a design with a supply is never stored as passed
- **A wire that carries a supply is never "No detected issue".** When no rule finds anything on it, it is "Missing evidence", with a sentence that says to compare the highest voltage of the source yourself
- Still as before: a signal wire can be "No detected issue" although the level on it depends on a supply. That label never meant safe, and it says so

New:

- **How high a supply can get is worked out in one place.** From every supply pin back over the wires and through switches, resistors and diodes to every source. A printed voltage on a pin is what a part expects, never proof of what it gets. Where the records do not say, the check stays open and names the way. [Supply paths](docs/SUPPLY_PATHS.md)
- **25 new tools for other programs,** 84 in all: mechanics, the bench, firmware, fabrication and the invention as a whole. A program can look, work things out and hand in proposals. Whatever it proposes arrives as an AI suggestion. [For programs](docs/AGENT_ENGINEERING.md)
- **The Invention Table draws the real arrangement** of a design that has one, to scale, with the housing, its lid, openings and mounts
- **A local model can read a request, and decides nothing.** It fills in a strict form. What it read is shown and offered as buttons. [The conversation](docs/CONVERSATION.md)
- **"What changes if I use another display?"** names what rests on a part in every workbench, and a waiting proposal shows the same
- Sentences that lean on the one before: "make that 470 ohm", "the display too", "those components", "actually, don't change the enclosure"
- **The ten sentences of the acceptance path work in one conversation,** from "What can I build?" to the export
- Fifteen workflows as one command, among them the new tools through a real MCP process: `npm run demonstrate-invention`

Changed:

- **Your Cyberdeck shows five new open questions about its 5.1 V supply.** They are the new rule at work: the supply names no part that makes it. Choosing the wall supply as its source answers them
- A supply behind a switch, a resistor or a diode is followed. A part on such a supply can show a question where it showed nothing
- An older test expected the first of two displays to be taken without asking. Now it is asked which one

Not done: a conversation that takes any ordinary wording, follow-ups and several wishes beyond a short list, Claude Code and Codex with the new tools, research on the web, compilers for ESP32 and Arduino, and a review by a person. The 59 older tools for AI clients are unchanged.

## 1.8.0-dev.1, 29 December 2026

A development build on the branch `development/v2-olympus`, made in one night on the way to 2.0. It is **not a release candidate**: in two tests with sentences that nobody had seen, 48 and 76 of 120 were handled right, and the goal is 85 of 100. [Where it stands](docs/OLYMPUS_STATUS.md) [What to try](docs/OWNER_ACCEPTANCE.md)

New:

- **Mechanical page.** Parts with a size and a place in one coordinate system, 13 checks, six dimensioned drawings, solids with a screwed lid, rounded edges and vents on several sides. [Mechanical design](docs/MECHANICAL.md)
- **Firmware from the wiring.** What each wired pin is for, small programs as a proposal, rules that compare a program with the wiring, and a table that says for each kind of board how far it has been taken. [Firmware](docs/FIRMWARE.md)
- **Fabrication.** A plan of made pieces, an assembly order with a reason for every dependency, and a bill of materials that says "at least X, with N prices unknown". [Fabrication](docs/FABRICATION.md)
- **Laboratory.** Test plans with expected values, telemetry sessions with a plot, and a made-up device that is labelled as made up everywhere. A made-up value can never become a reading. [Measurements](docs/MEASUREMENTS.md)
- **One model across the workbenches.** Where a part appears, what a changed part makes stale, thirteen stages of readiness without a percentage, and what is not verified. [The model](docs/UNIFIED_MODEL.md)
- **A whole plan for a drafted invention,** as one proposal: where parts could sit, an enclosure around them, firmware needs, materials against the budget, assembly and tests. [Your first invention](docs/FIRST_INVENTION.md)
- **The invention in one file,** with a checksum for every file in it and a list of what was left out. [The package](docs/INVENTION_PACKAGE.md)
- **In the conversation:** moving a wire, keeping the supply of a part, the lid, limits, vents, the bill of materials, test plans, firmware, readiness, the export, several of these in one message, and "actually make that 20". A workbench only takes one plain order. [Sentences about circuits](docs/CIRCUIT_SENTENCES.md)
- **"Did you mean …?"** from a small model on this computer, as buttons with known sentences
- **Six made-up inventions** that run from a sentence to the export with one command: `npm run demonstrate-invention`. [What was real in them](docs/DEMONSTRATIONS.md)

Fixed:

- **A part on a supply whose highest voltage nobody had established passed its check.** Now the check stays open when the part has less than 20 % of room, whatever the supply is called. This was in 1.3.0-dev.2
- Crossed SPI lines are found also when a data wire carries another label
- An imported project no longer keeps "entered by you" or "documented" in the new areas

Changed:

- A supply that is only called "Supply" or "VBAT" now shows "highest voltage is not on record" for parts with little room. Call it a USB, wall or bench supply, or choose its source part
- A project created from a draft starts with one waiting proposal, the plan across the workbenches

Not done: a conversation that follows up and takes several wishes of any kind, anything new about Claude Code, Codex, OpenCode and research on the web, the table as a mechanical view, compilers for ESP32 and Arduino, and a review by a person. The 59 tools for AI clients are unchanged, and other programs cannot propose in the new areas.

## 1.3.0-dev.2, 28 December 2026

A development build that adds no new workbench. It looks for the causes behind the many findings of the last review and closes them where they come from. It came to `main` on 28 December 2026 through pull request 1. It is **not a release candidate**. [What was weak, and what was done](docs/INTEGRITY.md)

Changed:

- **A number from a data sheet has to be proven.** Every word in the line, in the titles above it and in the name of its column has to be understood. Otherwise you see the line and type the value yourself. So fewer numbers are filled in than before, on purpose. [When a number is shown](docs/DATASHEETS.md#when-a-number-is-shown-as-a-number)
- **Contradictions are compared by meaning:** a working range above the damage limit, two units for one current, two documents that name a pin differently. Nothing is chosen for you
- **What limits the current of a light** is worked out from the circuit. A documented current driver no longer counts as a mistake
- **Taking a part away is tried in the circuit** before you get an answer. "What happens if there is a wire instead of R1?" is answered with the new findings
- **A condition stays with its wish.** "Add another button, but no new wires" prepares nothing and says why. What no rule can judge is called "not proven"
- **One gate for every change of a design,** by hand, by proposal, by a program, by undo or from a file. A confirmed incompatibility has to be read first
- **A result belongs to the parts it was made with.** When a part changes, a check that was passed opens again
- **A proposal with files is there completely or not at all,** also when the program is ended in the middle
- "Connected" was one word for six things. The Intelligence page now shows [six separate facts](docs/PROVIDER_CHECK.md)
- **A battery is judged full and empty,** with wires and without. Too much voltage counts at its highest, a regulator at its lowest
- **A check that failed stays open** until you look again or a new reading passes. Going back in the history does not turn it green
- Crossed SPI lines are named, as those of I2C and serial ports were before
- A backup says which records in it are damaged. `npm run restore` takes the rest with `--with-damaged`
- An export names every file that it leaves out
- A choice of tests for each kind of work: `npm run test:quick` and others. [For developers](docs/DEVELOPER_GUIDE.md)

Fixed:

- **Generating a schematic again could replace one that you had edited by hand.** Now nothing that was changed is replaced
- **An AI program could write your own file back word for word and then counted as its author,** so its next version replaced yours. Whoever changes nothing is no author now
- Limits such as "under 3 W" or "no battery" were "met" on a guess
- A usual value in one line of a data sheet against the range in another line was not compared
- What an AI program chose counts as its suggestion, also when the rules did the sums
- Every program that ALCHEMAX starts has limits for memory and for what it writes
- [What separate AI reviewers found in eight rounds](docs/SECURITY_REVIEW_1_3_DEV2.md), except for what is listed there as open

Taken away:

- A local model can no longer fill in a number from a data sheet. It can only point at a line
- **A supply current is only read when its own line says that the part is at work,** for example "operating current". The others are shown for you to read, because a sleeping part has the same words and a thousandth of the current
- Beside an order, only a few whole sentences count as a harmless reason. With others the change is shown and waits for one more press

The 59 tools for AI clients keep their names and inputs. `wiring_connect` refuses a wire that is a confirmed incompatibility, and the program can hand it in as a proposal.

## 1.3.0-dev.1, 28 December 2026

A development build of the next step: circuits you can draw, ask about, check and simulate. It was made on the branch `development/v1.3-electronics` and came to `main` at the owner's request. It is **not a release candidate**, because the last security review still found high problems, and their corrections were not reviewed again. **1.2.0 is not approved as a final version either:** the conversation reaches 47 % of whole unseen conversations, and nothing in this version changes that. [What is open](docs/RELEASE_READINESS.md)

New:

- **The Electronics page is a workbench.** Diagram, connection table, interfaces, power, simulation, comparison of revisions and assembly steps show the same circuit. [How it works](docs/ELECTRONICS.md)
- **Draw wires,** with the mouse or with the keyboard alone. Before a wire is made you read what speaks for it and against it. A line never means that two pins fit. [Drawing wires](docs/WIRING.md)
- **Five answers in place of "ok":** confirmed incompatibility, potential incompatibility, missing evidence, information, and "no detected issue within the implemented checks". The last one is no promise of safety. [All rules](docs/ELECTRICAL_RULES.md)
- **Pins with a source.** What a pin can do, what is not known about it, and which document says so. [Pins](docs/PINS.md)
- **Data sheets give pin tables** and tell a damage limit from a working range. You approve every line. [From a data sheet to a checked value](docs/DATASHEETS.md)
- **Power as a tree,** from the source to each part, with usual and highest current, losses and gaps. [Power](docs/POWER.md)
- **Simulate the circuit you have drawn.** Real ngspice, for steady values and over time. Parts that cannot be calculated are listed and never dropped in silence. [Simulation](docs/SIMULATION.md)
- **Talk about the circuit.** "Why does the LED need a resistor?", "Connect SDA of the sensor to IO21 of the ESP32", "Which pins are free?" Changes still end in a proposal. [Sentences to try](docs/CIRCUIT_SENTENCES.md)
- **Proposals understand circuits.** They show what happens on every net, stop when a confirmed incompatibility would come in, and warn when a choice would leave the circuit half finished
- **Six small practice circuits,** from a resistor network to a temperature monitor, and explanations of 16 basic subjects from the circuit in front of you. A guide for the first one: [Your first circuit with ALCHEMAX.](docs/FIRST_CIRCUIT.md)
- Five new tools for AI clients, 59 in all. The 54 from before keep their names and inputs. [All tools](docs/TOOLS.md)
- `npm run demonstrate-circuit` goes through 24 demonstrations of this version. [What came out](docs/DEMONSTRATIONS.md)

Changed:

- **Voltages are compared with the values on record,** and no longer mainly by looking for words. "Put 12 V on the sensor" is answered from the record of the sensor. [What it can and cannot see](docs/SAFETY.md)
- Currents through resistors, lights, buttons and fuses are calculated as one circuit, for every position of the buttons
- "Reviewed" on a wire goes away when the wire, its net or one of its parts changes
- An absolute maximum rating never counts as a working value

Fixed:

- The gaps in the warnings about dangerous wishes that were named in 1.2.0-rc.3
- Critical and high problems that separate AI agents found in 23 rounds of review, several of them in the fixes of the round before. No person has audited the program. [What they were](docs/SECURITY.md#review-of-130)

## 1.2.0-rc.3, 27 December 2026

The third candidate. You choose who helps with your project: fixed rules, a model on your computer, or a program such as Claude Code, Codex or OpenCode. Everything still works with none of them. The 48 tools from before keep their names and inputs.

New:

- **One place for all AI.** The Intelligence page shows five entries, what each can do, where your words go, and whether that was tried here, tested or only said by its maker. [The full table](docs/PROVIDER_MATRIX.md)
- **Choose who reads** in the conversation, for this one or for all of them
- **Hand over a task.** You see what the program will read, set limits on time, tool calls and proposals, watch each real step, answer its questions and decide about its proposals. ALCHEMAX never starts Claude Code or Codex for you. [How it works](docs/AGENT_TASKS.md)
- **The local model can work on a small task** and picks one tool at a time
- **Evidence from other programs** needs an address, an exact model and the exact words. It counts as "not checked" until ALCHEMAX has opened the source itself
- **Say it again in plain words.** When the rules find no wish at all, the local model restates the message, and the rules read that
- Six new tools for AI clients, 54 in all, each with its limits in writing. [All tools](docs/TOOLS.md)
- The engineers say who a job was done for, and which tool ran
- `npm run demonstrate` goes through 24 demonstrations against a real server on made-up projects. [What came out](docs/DEMONSTRATIONS.md)
- A guide: [Using Claude Code, Codex, OpenCode and Ollama with ALCHEMAX](docs/AI_PROGRAMS_GUIDE.md)

Changed:

- "What does that do to the power?" after a change compares before and after, also as an indirect question
- An answer says when a local model has read the message, and so does the proposal
- Deleted conversations and tasks are overwritten in the database, not only marked as deleted
- A model that runs on a computer of Ollama is never used, also when only the model itself says so

Fixed:

- **Too much voltage was often not noticed.** "Can I plug a 12 V adapter into the Pi?" was told that nothing speaks against it. An answer now begins with the voltage when it is higher than anything in the design. [What it can and cannot see](docs/SECURITY.md#too-much-voltage-in-ordinary-words)
- "Do not make the enclosure smaller" prepared a smaller enclosure. Many other ways to say no are understood now as well
- A sentence typed on the empty table was lost when the first project arrived
- Problems found by separate AI agents. None was critical or high. No person has audited the program. [What they were](docs/SECURITY.md#review-before-120-rc3)

## 1.2.0-rc.2, 27 December 2026

The second candidate. You no longer have to begin with a verb or say one thing at a time. The table, the six engineers, your projects and the 48 tools for AI clients stay as they are.

New:

- **Ordinary sentences.** Half sentences, slips of the keyboard and everyday words such as "the knob" or "my old pi". [A short guide](docs/OWN_WORDS.md)
- **Several wishes in one message.** Changes become one proposal that you decide wish by wish. A list says what became of each wish, also of those that were not understood
- **Talking on.** "Use the second one", "actually, keep the original resolution", "how does that affect power?". One line shows what the conversation has in mind, and lets go of it
- **Limits.** "Nothing longer than 25 cm" is checked against the records and answered with met, not met or cannot be said. A missing value never counts as met
- **"Where does that number come from?"** is answered for each value, with document and date
- **The local model fills in a short form** where the rules are not sure. What it may say is checked field by field
- **The KiCad symbol list** with about 14,500 part names is searched on your computer
- **Before a web search** you see and edit the words, and see who would receive them
- `npm run clients` shows which AI programs on your computer can connect, without a login and without a model
- A benchmark for the language, with its failures. [Results](docs/LANGUAGE_BENCHMARK.md)

Changed:

- **Node.js 25 or newer is needed.** The separate process that reads documents can only be cut off from the network from that version on
- Restoring a backup copies its records into a new database, so nothing hidden in the file comes along
- "Verified" in a project file from somebody else becomes "reported"
- What belongs together in a proposal is accepted together. A part cannot leave while its wires stay

Fixed:

- Twenty-four high problems, found in eleven rounds of review by separate AI agents. Several of them came from the fixes of the round before. No person has audited the program. [What they were](docs/SECURITY.md#review-before-120-rc2)
- "I wouldn't remove the fan" no longer prepares the removal
- A weaker supply no longer keeps the limit of the old one
- "Is the voltage at the Pi 5 V?" is no longer read as 0 V
- After about twenty rounds of accepting, undoing and asking for the same thing again, no more proposals could be made. The same proposal now waits again. A long run found this
- AI clients have twenty places for proposals of their own and can no longer use up those of the owner
- Identical requests make one proposal, and a new project no longer takes the place of the one on the table

## 1.2.0-rc.1, 26 December 2026

A candidate, not the final version. You can now work in your own words. The table, the six engineers, your projects, all instruments and the 48 tools for AI clients stay.

New:

- **One line for everything.** Questions, problems, changes and ideas in ordinary sentences, with answers from the open project. [What you can say](docs/NATURAL_LANGUAGE.md)
- **Ideas become drafts.** What it should do, parts, planned wires, limits and open questions. Up to four ways to build it can be compared
- **Changes become proposals.** Add, remove, connect, replace, make smaller, use less power. You see the design now and with the change, and decide item by item
- **A proposal goes out of date** when something it was worked out from has changed. It cannot be accepted then, and can be worked out again
- **Small plans of real tools.** Every answer lists the tools that ran. No plan can approve a change, start a build or reach another project. [How it works](docs/WORKFLOWS.md)
- **A small memory for each project** that you can read, change and delete
- **Two more research sources without a key**, Electronics Stack Exchange and GitHub. A web search from a conversation runs only after a button that shows the words. [Sources](docs/RESEARCH_PROVIDERS.md)
- **Local models can be tried for real**, and the page says which AI is used, which is only prepared, and what each may do
- The engineers show the ten kinds of jobs that a conversation starts
- Eight new lessons
- With the keyboard, a second skip link leads straight to the conversation

Fixed:

- "1,000 ohm" and "€1,000" are no longer read as 1
- Names beside the drawing stay visible in narrow windows
- "Add to" a project no longer does nothing when it is pressed before the project is loaded
- The keyboard position is kept when a button switches itself off, as Undo does
- Questions typed on the Intelligence page, and ideas for a draft, are no longer copied into the titles of the activity log

Changed:

- The old question line on the workbench is replaced by the conversation
- The database has a new version. Older data is upgraded when you start, after a copy was made. An older ALCHEMAX cannot open it afterwards

## 1.1.0, 26 December 2026

ALCHEMAX no longer ends at its own parts list, and it shows the way. The table, the six engineers, your projects and the 39 tools from 1.0 stay.

New:

- **Component Intelligence.** Search the product lists of 14 makers, shops and registries, paste an address, or open a PDF. Every number keeps its wording, place and publisher, and only what you approve is saved. [How it works](docs/COMPONENT_INTELLIGENCE.md)
- **Exact models.** When a name fits several boards, you are asked, with ways to tell them apart. Nothing is guessed
- **Replace a part.** A comparison shows what is lost, what needs work and what nobody knows. It becomes a proposal, and undo opens it again
- **What a change affects.** Results that no longer fit the design are marked, and the difference is shown after each edit
- **What you own**, with condition, place, price and readings, import and export, what a project still needs, and what you could build
- **A guided start** that asks about your parts, limits and money, and compares boards
- **What to do next** and where the project stands, worked out from the project, without a percentage
- **Guided and Advanced.** Guided shows the most used instruments first. It never hides a warning
- **One search** that understands tasks, on `Cmd K` or `Ctrl K`
- The same actions on every selected part, and a supply that can be chosen wherever a part is seen
- 9 more tools for AI clients, and 2 more electrical rules, for plugs that do not fit and add-ons made for another computer

Corrected:

- The power budget said that a rail "fits" although the peak current of a part was unknown. It now says "at least" and "cannot be judged yet"
- A finding on the Electronics page needed two clicks to open
- The keyboard lost its place after many actions
- Parts in an imported project count as claims, not as verified
- All findings of a security review in three rounds. [Details](docs/SECURITY.md#review-before-11)

Not reached: a keyword search of the whole web that works dependably without your own key. Not proven: nothing has been built, flashed or measured on real hardware.

## 1.0.0, 26 December 2026

The Workbench and the engineers stay as they are. Everything around them goes further, from the first idea to the first reading on the bench. Your projects from 0.9 open unchanged.

New:

- **Proposals.** Rules, a local model or an AI client suggest changes. You see what each would do and accept or reject it by itself
- **Assembly guide** with parts, wires, warnings, readings and conditions. Only you can finish a step
- **Measurement notebook** with uncertainty, tolerance, import, and striking out instead of deleting
- **Stages** from requirements to extended use, and a plan for the Cyberdeck
- **Sourcing worksheet** for the quotes you collect
- **Your own circuits** in ngspice
- **Serial monitor** that only listens
- **Complete firmware images** for Raspberry Pi Pico boards, read back and built twice. Never flashed
- **OpenSCAD comparison** for enclosures
- **On the table:** arrange, hide and isolate parts, layers, pinned notes, undo, comparison of revisions, three more instruments, up to 120 parts
- **Backup and restore**, and project files that carry the assembly log and proposals
- 18 more parts, limits for single pins, and 6 more MCP tools. The first 33 keep their names and inputs
- Guides for getting started, assembly, measurement and moving your data

Corrected:

- **Electrical rules.** An audit found designs that passed although they were wrong, such as an LED with a resistor beside it, a level converter with its sides swapped, or two supplies joined. [All of them](docs/ELECTRICAL_AUDIT.md). Check your older designs again
- 13 values in the catalogue, most of them typical figures or damage limits that looked like operating limits
- Saving from a project page could be lost silently
- A slow answer from the server could replace a newer change on screen, and the next save then wrote the old state back
- Ten findings of a security review, among them a build sandbox that allowed too much. [Details](docs/SECURITY.md#review-before-10)

Changed:

- AI clients can no longer write files that steer a build, such as `platformio.ini`. They propose them
- KiCad jobs need a trusted project

Not proven: nothing has been built, flashed or measured on real hardware. [What is open](docs/RELEASE_READINESS.md#not-proven)

## 0.9.1, 26 December 2026

A new interface. The engine, the rules, the catalogue, your data and the 33 MCP tools stay the same, apart from the corrections below.

- The Workbench replaces the pixel facility. The invention lies on a table and can be pulled apart, turned and inspected
- Six perspectives on one project: Assembly, Exploded, Architecture, Electrical, Fabrication and Diagnostics
- Thirteen instruments that name the source of every value
- A question line that calculates answers from the project, and marks answers from a local model as unchecked
- The six engineers now live on the invention. They still work only for recorded jobs
- Living and Focus modes, a full-screen table, resizable panels and a layout remembered for each project
- Two fictional sample projects, to try the table with other inventions
- The other pages share the new design

Corrected:

- **A supply voltage wired straight to a signal pin was not reported.** 5 V on a 3.3 V GPIO pin passed the rules in 0.9.0 without an error. It is an error now. Check designs made with 0.9.0 again
- A server reply that was cut off could look like an empty project
- `npm run check` failed in a fresh clone
- Compiler logs on macOS showed part of a temporary path

## 0.9.0, 26 December 2026

First version.

- Pixel laboratory with eight rooms and six engineers, driven by recorded events, with replay
- Projects with eight stages, revisions, notes, a test plan, export and import
- Invention Studio that drafts a project from a sentence without a model
- 49 catalogue parts with sources and stated unknowns
- 22 electrical rules, power budgets and a wiring planner
- Firmware scaffolds, logic tests on this computer and adapters for PlatformIO, Arduino CLI and ESP-IDF
- KiCad schematic writer and adapters for ERC, DRC and Gerber export
- Enclosure builder with STL and OpenSCAD output
- Six simulation models, three of them with ngspice
- MCP server with 33 tools, and suggestions from Ollama
- CYBERDECK, Prototype Zero as the starter project

Not included: flashing, control of hardware, board layout, a public showcase.
