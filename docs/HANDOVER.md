# Handover

## Start and stop

```
npm install
npm start
```

Open `http://127.0.0.1:4747`. Stop with `Ctrl+C`. If the browser says that ALCHEMAX is locked, open the link printed in the terminal.

## Everyday use

1. Start ALCHEMAX with `npm start` in its folder and open the page. After an update, run `npm install` and `npm run build` first.
2. Say one thing at a time. "Move the button to IO18" is understood far more often than a message with several wishes and conditions. When something is not understood, nothing is prepared, and the answer says which words were the reason.
3. Read a proposal before you accept it. Nothing in a design changes until you do. The parts of the answer named "Your conditions" and "What it leaves open" are the ones to look at.
4. For larger wishes, connect an AI program. **Intelligence** shows the command that starts it in this folder, and "Connected now, 90 tools" when it has worked. It can only propose. This has not been tried with Claude Code yet, so look closely the first time.
5. Make a copy now and then with `npm run backup`.
6. A result that says "not checked" or "unknown" means just that. No answer here replaces measuring, or somebody who knows electronics.

When something annoys you, write down the sentence you typed and what you expected. That is the most useful thing for the next version.

## Your first hour

1. On the Workbench, click the line at the bottom and write **What should I do next?** Half a sentence is enough, and several wishes fit in one message. [A short guide](OWN_WORDS.md).
2. Open **Settings** and choose how detailed the explanations should be.
3. Follow [the walk through the Cyberdeck](CYBERDECK.md).
4. On the Workbench, pull the Cyberdeck apart, pick a part, and open **Rules** below the table.
5. Accept, change or reject its requirements. They are all still proposals.
6. Under **Components, What you own**, write down the parts you have. Leave the exact model open if you do not know it.
7. Write **Replace this Raspberry Pi 5 with my Raspberry Pi 3**. It asks which exact model you have. Follow the steps up to the comparison. Nothing changes until you accept a proposal.
8. Open **Intelligence**. It shows which AI programs are on this computer and what each may do. Hand over a small task to the local model and watch it. [The short guide](AI_PROGRAMS_GUIDE.md).
9. Open **Projects, Learn with an example** and add the LED indicator. [Your first circuit with ALCHEMAX.](FIRST_CIRCUIT.md) leads you through it in ten minutes.
10. Write **I want to build a small box with a button that lights an LED**. You get a draft. It becomes a project when you press the button.

## Where things are

| Thing | Place |
| --- | --- |
| Your projects, evidence and settings | `data/` |
| Session key | `data/session-token` |
| Component catalogue | `catalog/` |
| Parts you added, research, what you own | `data/alchemax.db` |
| Copied product lists and read documents | `data/cache/` (can be deleted) |
| Keys for search services | `data/provider-keys.json` |
| Electrical rules | `src/core/checks.ts`. Paths and currents: `reach.ts`, `load.ts`. Verdicts: `verdict.ts` |
| The model of a circuit that every view reads | `src/core/electrical.ts` |
| From the wiring to the simulator | `src/core/lift.ts`, `src/core/circuit.ts` |
| Practice circuits | `starters/examples.ts` |
| Evaluation of the electronics | `bench/electronics.ts` |
| Tools for AI clients | `src/mcp/tools.ts` |
| Cyberdeck starter | `starters/cyberdeck.ts` |
| Drawing of the table | `src/core/scene.ts`, `src/web/table/` |
| Engineers | `src/web/crew/` |
| Table layout | In your browser, for each project |
| Conversations, memory, drafts | `data/alchemax.db` |
| Rules that read a sentence | `src/core/plain.ts`, `src/core/intent.ts` |
| Words that say no | `src/core/forbid.ts` |
| The form a local model fills in | `src/core/sort.ts` |
| Language benchmark and its results | `bench/` |
| Tasks for other programs, their limits and what they may see | `src/server/sessions.ts`, `src/server/permit.ts`, `src/server/context.ts` |
| What each AI program can do | `src/core/capabilities.ts` |
| Plans, tools and their limits | `src/core/planner.ts`, `src/server/registry.ts` |

**Back up:** `npm run backup`, or Settings. [Restore](PORTABILITY.md). **Start over:** stop it and move `data/` somewhere else.

## Common problems

| Problem | What to do |
| --- | --- |
| "Port 4747 is in use" | ALCHEMAX may already be running. Open the address, or set `ALCHEMAX_PORT` |
| "ALCHEMAX is locked" | Open the link from the terminal once in this browser |
| A tool is missing after you installed it | Settings, then "Look again". Restart ALCHEMAX if it was added to `PATH` |
| "This data was written by a newer ALCHEMAX" | Update the program. Your data is unchanged |
| A sentence was misunderstood | Press **Change it** and say it another way, with one wish per message. [More](NATURAL_LANGUAGE.md#when-it-goes-wrong) |
| "It" means the wrong part | Open **In mind** above the line and press **Let go of this** |
| ALCHEMAX does not start after an update of Node | It needs Node.js 25 or newer, best 26. [Why](RUNTIME.md) |
| "The design has changed since this was worked out" | Press **Work it out again** |
| The table looks wrong or a panel is lost | **Layout, Reset the layout** |
| A task stays at "Waiting to be started" | Paste its line into a terminal. ALCHEMAX does not start Claude Code or Codex |
| A program says that the design has changed | It has to read the project again. That is on purpose |
| An AI client finds no tools | Start it inside the ALCHEMAX folder, or use the full path to `src/mcp/server.ts` |

## Before you build anything

- **No design made here has been built or measured.** That includes the Cyberdeck.
- Do not add a battery to Prototype Zero. A lithium battery needs a protected pack, a suitable charger, a fuse and an experienced reviewer.
- Do not open mains equipment. Use an approved supply.
- Never connect 5 V to a GPIO pin of a Raspberry Pi or an ESP32.
- Unplug everything before you touch a display or PCIe ribbon cable.
- Before first power: with the supply unplugged, check that 5 V and ground are not shorted. Then use a current-limited supply if you can.
- Compare each part in your hand with its datasheet. Boards with the same name can have different pins.
- Do not run a motor, servo or fan from a GPIO pin.
- Six values in the Cyberdeck are unknown. See [CYBERDECK.md](CYBERDECK.md#the-six-unknowns).

## Decisions made for you

- Dark theme only
- Data in the program folder, ignored by git
- AI clients may make suggestions, but may not run build tools
- No prices in the catalogue, because none were checked
- The Cyberdeck starts without a battery, and its front panel uses USB only
- The front panel uses an ESP32-DevKitC V4
- The Pico firmware image is built twice, and never flashed
- Schematics are written in KiCad format, but board layout stays in KiCad
- The public showcase was postponed
- A sentence never approves anything, not even "yes". Approval is a button
- Fixed rules read a sentence before any model does, so the same words lead to the same result
- When it is not clear whether a part should go or stay, ALCHEMAX asks and prepares nothing
- A message that asks for a change and forbids it as well prepares nothing
- Claude Code and Codex are never started for you, because they use your plan
- What another program may read is chosen for each task, and it sees no other project
- Changes from one message become one proposal, and you can accept a part of it
- What belongs together in a proposal can only be accepted together
- If you have a model in Ollama, it is used for unclear sentences and open questions. One setting under Intelligence turns that off
- A web search from the conversation needs a press on a button that shows the words
- Conversations stay on this computer and are left out of exported projects
- The table is an SVG illustration, not a 3D engine, so it stays light and can be used with a keyboard
- The old `room` label stays in stored events, so your history remains readable
- A supply wired straight to a signal pin is now an error
- New installations and existing ones start in the Guided level. One click shows everything
- The Cyberdeck keeps its Raspberry Pi 5 until you accept something else
- The serial monitor can only listen
- A wire that you draw is a wish until you accept it. It never counts as "these pins fit"
- A confirmed incompatibility has to be read and ticked before a change that brings it in can be accepted
- "Reviewed" on a wire goes away as soon as something around it changes
- A damage limit from a data sheet is kept as a note, and never used as a working value
- Chips are not simulated. You choose what one of their pins does, or it is left out by name
- AI clients propose changes, and cannot write files that steer a build
- Restoring a backup never overwrites anything by itself
- Outside sources are on, because a search without them finds only the library. One switch under **Components, Sources** turns them off
- A keyword search on the parts page also asks the search services that are set up. The tick box beside it names every one of them, and stops them

Decided in 1.3.0-dev.2:

- A number that cannot be proven is not filled in, even when it is probably right. You read the line and type it in
- A supply current is only read when its own line says that the part is at work
- A figure without an origin counts as a guess. It can warn and never clears
- A program and a proposal can bring no confirmed incompatibility into a design without you having read it
- An old result opens its check again when something it stands on has changed, also when you know that it does not matter. That costs one press
- A battery counts with its full voltage in every rule about too much voltage
- Tests were put together only where the same fault was still found afterwards

Decided in the night towards 2.0 (1.8.0-dev.1), without asking you:

- The four new workbenches are areas of the same design, and each changes only through a proposal or your own edit on its page
- Other programs cannot propose in the new areas. The 59 tools for them are unchanged
- A workbench takes a sentence only when it is one plain order. A hedge, a question or a condition prepares nothing
- A project made from a draft starts with one waiting proposal that holds the plan for all workbenches
- No real serial port is opened by the laboratory. A made-up device stands in, and its values can never become readings
- Firmware is written from the wiring and compiled only where a compiler is installed, which is the Raspberry Pi Pico
- No price, stock or availability is looked up
- A supply whose highest voltage is not on record leaves the check open for parts with little room. Only a short list of whole names of regulated equipment passes
- Three high findings about batteries behind a switch, labelled supply pins and board pins were left open instead of being patched a seventh time
- The version is called a development build and not a candidate, because the measured understanding is under the goal
- It was not merged into `main`. [Why, and how to do it](OLYMPUS_STATUS.md#why-it-is-not-on-main)
- "Did you mean …?" uses the embedding model in your Ollama, on this computer only, and not when local models are switched off

Decided for 1.9.0-dev.5:

- You decided that the exercise with Claude Code waits until you use it. It is written down everywhere as not verified
- When a project has several pin files and the program does not say for certain which one it takes, none is changed
- "Everything else stays" is called "not proven" rather than kept as soon as something that nobody named is touched, also when it is only the program on record
- The 96 new requests are kept packed, so that they are still unseen when a model is measured with them

Decided for 1.9.0-dev.4, without asking you:

- When one word of a message with several wishes cannot be placed, and it could hold a condition, nothing is prepared. A wish left undone is better than a wrong one
- A condition that breaks stops the whole proposal, also the wishes that have nothing to do with it
- In a program that ALCHEMAX did not write, only the numbers in the pin file follow the wiring. Every other place is named and left to you
- A reason beside a wish ("the light is too bright") is named as a reason. Words such as "important" or "fragile" count as a condition and stop the message
- A wire between two named pins that breaks a rule is refused with the reason, and no longer prepared with a warning
- "A suitable pin" gets the plainest free one, and the answer names the others
- After a disappointing first measurement the wording was worked on once more and measured with a new set. [Both results](EVALUATION.md)

Decided for 1.9.0-dev.3, without asking you:

- A program that adds an open part whose name the library knows is told so, and not stopped
- While a wired part has no documented pins, no rule about wires says "passed". It says "not checked" and names the part, also in older designs
- A budget in another currency is refused while prices are entered. No exchange rate is used
- The Raspberry Pi 3 is suggested as a main board only to somebody who names it or owns one. For a new build the suggestions are what they were

Decided for 1.9.0-dev.2, without asking you:

- You decide about proposals from the bottom up. One that rests on another cannot be accepted before it, and it can be rejected at any time
- A program can take back only what it made itself. The older proposals from before this version belong to no program, so only you can decide about them
- A program that sends a file without saying which version it replaces gets the present one, and it is told when that file holds changes of yours. The page says so as well, and a copy of yours is kept
- A size that is larger than the board in the library is a question and no warning when the library says that something sticks out of the board
- "Accept" and "Reject" wait until everything above them is worked out

Decided in the final ascent (1.9.0-dev.1), without asking you:

- How high a supply can get is one model. A switch, a resistor and a diode hand the full voltage on, and a printed voltage on a pin proves nothing
- Your Cyberdeck therefore shows five open questions about its 5.1 V supply, until the supply names the part that makes it
- Other programs get 25 tools for the workbenches. What they propose is an AI suggestion in every field, and they have to say which state of the design they read
- What a local model reads is offered as buttons and never prepared
- The model is asked only when the fixed readers did not take a message
- With two displays in a design, "another display" is asked about and no longer taken as the first
- After three looks at the supply model with findings each time, it was left with its open points written on screen, and not patched further
- The version is called a development build, and it was not merged into `main`

## Your first steps with real hardware

1. Open the Cyberdeck, then **Requirements**. Accept, change or reject each one.
2. Choose a concept under **Architecture**.
3. Get prices and enter them under **Sourcing**. Start with the Pi, its supply, the cooler and a multimeter.
4. Follow **Assembly** from step 2. Boot the Pi alone, with nothing else connected.
5. Record the four baseline readings of step 3. They are the first real evidence in the project.
6. Only then add the display.

## What is still open

See [RELEASE_READINESS.md](RELEASE_READINESS.md) and [ROADMAP.md](ROADMAP.md).
