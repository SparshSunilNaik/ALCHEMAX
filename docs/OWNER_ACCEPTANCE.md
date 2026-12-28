# Trying it yourself

This is what to try first, in the order of a small invention. Every sentence was tried by a program against this version. What you see in a browser was looked at by a program too, and by no person before you.

Nothing here touches your Cyberdeck. Use the made-up examples, or start a new invention.

## Ten sentences

Write them on the Workbench, in the line at the bottom.

| # | Write | What happens | How well it works |
| --- | --- | --- | --- |
| 1 | I have an ESP32, an OLED display and two buttons. What can I build? | Five ideas. Nothing is created | Works |
| 2 | I have an ESP32, a small OLED display and two buttons. I want to build a desk gadget for under ₹2,000. | A draft with parts, wires, rule findings and a plan for every workbench. Press **Create this project** | Works. **"Design a small desk gadget using those components" does not**, because it does not carry over the parts of the message before. Say the whole idea in one message |
| 3 | Show me the wiring and calculate the power requirements. | The table of wires, and the power of each supply with what is unknown | Works |
| 4 | Create an enclosure with a removable lid. | A proposal with a box around the parts whose size is on record, and a screwed lid. It says which sizes are unknown | Works. The placement is rows on the floor: a start, not a layout |
| 5 | Generate firmware for the design. | It asks you to set the firmware up once on the Firmware page. After that: a small program as files to review | Works after that one step |
| 6 | Prepare a bill of materials and assembly guide. | What it needs, "at least X, with N prices unknown" against your budget, and assembly steps as a proposal | Works |
| 7 | Make the enclosure smaller without changing the display. | A proposal, and your condition answered | Works when the project has an enclosure |
| 8 | Tell me which parts of this invention are not yet verified. | A list by workbench | Works |
| 9 | Export the complete invention. | A pointer to **Fabrication, Export**, where one file with everything is saved | Works |
| 10 | What should I do next? | The next step, and what is open | Works |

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
