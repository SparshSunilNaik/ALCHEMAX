# Building Your First Invention with ALCHEMAX

This guide takes one small idea from a sentence to a plan that you can build from. It uses a made-up desk gadget. **Nothing in it builds, powers or measures anything for you.** ALCHEMAX works out plans from records, and you decide every change with a button.

Version 1.7.0-dev.1 is a development build. Some steps below are marked "not yet", because they are.

## 1. Describe the idea

Open the **Workbench** and write into the field at the bottom, in your own words. Say what it does, what you have, and what it may cost, in one message:

> I have an ESP32, a small OLED display and two buttons. I want to build a desk gadget for under ₹2,000.

You get a draft: what was understood, the parts, the wires that could be planned, and what the rules say about them. A draft is no project. It becomes one when you press **Create this project**.

- If you only ask "What can I build?", you get ideas to choose from.
- "Design a gadget using those components" in a second message does not work yet: the parts from the message before are not carried over. Put the idea and the parts into one message.

## 2. Look at the whole plan before you decide

The draft card shows a plan for every workbench, each part folded, with what you must not pass over shown beside it:

| Part of the plan | What it says | Where it comes from |
| --- | --- | --- |
| Where the parts could sit | A body for every part and a box around them | Sizes from the library with their source. A missing size stays unknown |
| What the firmware has to do | The pins the program has to serve, and what is proven for this kind of board | The wiring and the pin records |
| What it needs and what it costs | What is missing on your shelf, and "at least X, with N prices unknown" | Your list of owned parts and the prices you entered. ALCHEMAX looks up no price |
| How it goes together | Steps with a reason for every "this before that" | Wiring, mounts and enclosure |
| What to measure first | The first readings and a test plan for each supply | The planned voltages. Nothing was measured |
| What is still missing | The questions that block something | The design itself |

## 3. Write down what you own

**Components, Owned** is your shelf. The draft offers a button for the parts you named. A part on the shelf is marked in the bill of materials, so you see what really has to be bought.

## 4. Find out about a part that is missing or unclear

"ESP32" is a family, and the exact board decides pins and size. Open **Components**, search for the board, and read its record: every number says where it comes from. For a part that is not in the library, **Research** reads a data sheet that you give it. It shows each value with its line in the document, and nothing counts until you approve it. **Compare every value with the page it names.**

## 5. Review the architecture

Open the project, then **Architecture**. It shows the blocks and what joins them, and the other ways the idea could be built. Accept, change or reject. "Show other ways to build it" in the conversation compares main boards.

## 6. Inspect the connections

**Electronics** shows every wire, pin by pin. All of them start as provisional. Press **Check the design** and read each finding. You can also ask and change in words:

- "Show me the wiring and calculate the power requirements."
- "Move the button from IO19 to IO18."
- "Which pins are still unused?"

An error from the rules is a reason to stop. "No error" only means that the rules found none in what is on record.

## 7. Inspect the enclosure

**Mechanical** shows the box and the parts from above, from the front and from the side, drawn from numbers. Move a part with the arrow keys, and watch what the checks say: a part outside the box, two parts in the same place, a connector without an opening. In words:

- "Make the lid removable."
- "Make the enclosure 20 millimetres wider."
- "Keep the enclosure below 250 millimetres wide."

The drawing shows where things are meant to be. **It proves no fit.** Measure your real parts with callipers, and print one corner first.

## 8. Prepare the firmware

**Firmware** lists what each wired pin is for. "Generate firmware for the design" proposes a small program from the wiring, as files that you review. The table on that page says, for each kind of board, what is really there: a template, a compiler on this computer, a build that ran. **"Hardware execution verified" never says yes**, because ALCHEMAX puts no program on a board. You do that by hand.

## 9. Review fabrication and assembly

"Prepare a bill of materials and assembly guide" gives the list of what is needed and a proposal with the assembly steps. **Fabrication** has both as tabs, and two files to take to a shop. Prices are the ones you type in. A step is only ever marked as done by you.

## 10. Prepare measurements

"What should I measure first?" lists the first readings. "Plan a test of the 3.3 V rail" proposes a test plan with expected values. Under **Experiments** you enter what you read on your multimeter. A calculated, simulated or made-up value can never stand in for a reading, and the page labels each of them.

## 11. Export

**Projects** exports a project as one file that ALCHEMAX can read again on another computer. **Fabrication** saves the model files and the lists. One package with everything in it is not there yet.

## When you need more than this program

Ask somebody who knows, or stop, when:

- anything touches mains voltage, a bare lithium cell, a battery pack that you build yourself, or more than 24 V. ALCHEMAX plans none of these
- something gets warm, smells or makes a noise at the first power-up. Switch off at once
- the design carries a person, heats something, or runs unattended
- a rule finding says "unknown" about a part that the rest depends on

And always: a plan that passed every check here has still never been built. Only your own readings on the real circuit say what is there. No electrical engineer and no security expert has reviewed ALCHEMAX.
