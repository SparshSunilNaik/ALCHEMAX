# Trying it yourself

This is what to try first, in the order of a small invention. Every sentence was tried by a program against this version. What you see in a browser was looked at by a program too, and by no person before you.

Nothing here touches your Cyberdeck. Use the made-up examples, or start a new invention.

## Ten sentences

Write them on the Workbench, in the line at the bottom.

| # | Write | What happens | How well it works |
| --- | --- | --- | --- |
| 1 | I have an ESP32, an OLED display and two buttons. What can I build? | Five ideas. Nothing is created | Works |
| 2 | Design a small desk gadget using those components. | "Those components" are the parts of the message before. A draft with parts, wires, rule findings and a plan for every workbench. Press **Create this project** | Works, right after sentence 1 |
| 3 | Show me the wiring. | The table of wires | Works |
| 4 | Make an enclosure with a removable lid. | A mechanical proposal. With an enclosure in the draft, the lid gets four screws. Without one, a box around the parts whose size is on record | Works. A screw post can run into a part, and then accepting needs a tick |
| 5 | Generate firmware for it. | A small program from the wiring, as files to review. Where the firmware is not set up yet, one button sets it up and goes on | Works. It says when no compiler for the board is on this computer |
| 6 | Make the enclosure smaller without changing the display. | A proposal, and your condition answered | Works when the project has an enclosure |
| 7 | What changes if I use another display? | What rests on the present display on every workbench, worked out on a copy, and then the displays of your library that could take its place | Works. It answers for any other display, because none is named |
| 8 | Prepare the bill of materials and assembly guide. | What it needs, "at least X, with N prices unknown", and assembly steps as a proposal | Works |
| 9 | Tell me which engineering assumptions remain unverified. | A list by workbench. A supply whose highest voltage is not on record is named there, part by part | Works |
| 10 | Export the complete invention. | A pointer to **Fabrication, Export**, where one file with everything is saved | Works |

These ten are run as a test with every change, word for word, in one conversation and without a language model (`test/ten.test.ts`). None of them changes the design.

## Five more things

1. Choose **Example: sensor box (fictional)** at the top right and open **Mechanical**. Pick the display, move it with the arrow keys, and look at what the checks say before you store anything.
2. In the same project, write: **Make the lid removable and keep the enclosure below 250 millimetres wide**. Two wishes, one proposal. Accepting the lid needs a tick, because a screw post would run through a part.
3. Choose **Example E: Temperature monitor (fictional)** and write: **Move the button from IO19 to IO18**. Then: **Move the button to another pin**. It asks, and does not choose for you.
4. Open **Experiments, Telemetry** and start a made-up session. It is labelled as made-up everywhere, and it cannot become a reading.
5. Open the project under **Projects**, tab **Readiness**: thirteen stages, without a percentage.

## What will disappoint you

- **The conversation understands a short list of sentences for each workbench.** In two tests with 120 sentences that nobody had seen, 48 and then 76 were handled as a careful engineer would expect. Follow-ups and several wishes in one message mostly fail. [The numbers](EVALUATION.md)
- A sentence for a workbench has to be one plain order. "Maybe make the enclosure wider" and "Make it wider if the board fits" prepare nothing, on purpose.
- The six engineers show a note for the new workbenches only when something was really made. Most of the time they do what they did before.
- Firmware is compiled for the Raspberry Pi Pico only, because no other compiler is on this computer.

## What nobody has checked

- No circuit, housing or program made here was ever built, printed, powered or measured.
- No person has reviewed the electrical rules, the mechanical checks or the security. AI reviewers have, three times this night, and found something each time. [What they found](SECURITY_REVIEW_1_3_DEV2.md)
- Before you connect real parts: compare every value with its data sheet, measure your boards with callipers, and have somebody with experience look at anything that carries more than a USB supply.

## If something is wrong

Your own installation is untouched: `cd ~/Documents/alchemax && npm start` (stop the new one first, or give one of them another port with `ALCHEMAX_PORT=4748`). Your data from before this night is also in `Documents/alchemax-backups/before-olympus-2026-12-28`.
