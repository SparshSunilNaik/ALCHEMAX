# Fabrication, bill of materials and order of assembly

The **Fabrication** page has three tabs besides the enclosure and the circuit board. All three work from the records of the design. None of them says that something can be made, bought or powered safely.

## Plan

A plan lists the pieces that somebody has to make: the base and the lid of the enclosure, panels, a mounting plate, brackets.

For each piece you choose:

| Field | Meaning |
| --- | --- |
| Method | 3D printing, laser-cut panel, hand-cut panel, bought enclosure, mounting plate, modular assembly |
| Material | Your own word. Empty means that nobody has decided |
| Made from | One of the files that this project exported, for example the solid of the base |
| Limits | What you state yourself, such as the bed size of your printer. ALCHEMAX adds none |
| Inspection | What to look at on the finished piece |

Screws, standoffs, cables, glue and filament go into **Hardware and consumables**. A price is only there when you enter one.

**Every change to the plan is a proposal.** You hand it in, and it waits under Proposals until you accept it. The same is true when an AI program or the conversation suggests one. A plan that was worked out for one enclosure is out of date when the enclosure changes.

### What "prepared for a first try" means

For each piece ALCHEMAX lists what exists, what is missing and what nobody has confirmed:

- A printed base or lid needs a solid that was computed **for the design as it is now**. A solid from an older state does not count.
- The file a piece names has to be among the exported files still.
- A piece without a material or without an inspection step is not prepared.
- Dimensions that are guesses and the gap between lid and base are listed as not confirmed.

"Prepared" is about records. **Whether your machine can make the piece, whether it fits and whether it is strong enough is not known until you try.** ALCHEMAX knows no machine and invents no tolerance.

## Bill of materials

One list of everything the build needs:

- every component with its exact part number, or "not chosen"
- what is on your shelf, from [your list of owned parts](COMPONENTS.md)
- wires, counted from the connections of the design. Length, thickness and plugs are not in the design
- screws for the board mounts, one for each mounting hole. Thread and length are not in the design
- material for each planned piece, and the hardware you entered
- library parts that could stand in. Nothing is said about their price or supply

### Prices

**ALCHEMAX never looks up a price, a stock level or an availability, and it places no order.** A price is one you entered under Sourcing or in the hardware list, and the list says who stands behind it. A price that an AI program suggested stays marked as a guess.

The total is the sum of the known prices, with the number of lines that have none: "At least INR 691.00, with 4 prices unknown." The budget is compared the same way. It only reads "within the budget" when every line has a price.

### Files

- **Save as CSV** writes the whole list. Unknown prices are empty cells, never a zero.
- **Save a worksheet for shops** writes what is still to find, with empty columns for supplier, quote, date, link, and whether you ordered and received it.

Text that begins with `=`, `+`, `-` or `@` gets a leading apostrophe, so that a spreadsheet does not run it as a formula.

## Order of assembly

ALCHEMAX builds a sequence from the design and gives every dependency its reason:

1. Look at the made pieces, before anything is mounted
2. Put the firmware on the board while its plug is free. ALCHEMAX loads nothing onto a board
3. Mount each board on its standoffs
4. Wire the parts, with every supply unplugged
5. Lay the wires so that nothing is pinched and no vent is covered
6. Check that every connector reaches its opening
7. Look for shorts
8. First power, with the lid off
9. Close the lid

Steps that the design has already are left alone and still count as dependencies. No steps are written for a supply above 24 V.

**The step for first power never says that the design is safe.** Its warning lists what nobody has verified: connections that were never compared with the data sheets, findings of the rules, parts without an exact model, currents that are guesses, and that nobody has measured the build.

The steps are a proposal. You accept the ones you want, and nothing ticks a step for you.

### Contradictions

The page names an order that contradicts itself:

- a step that comes before one it waits for
- mounting, wiring or checking an opening after the lid is closed
- wiring after the first power-up
- a step that is ticked while one it waits for is not

**Earlier** and **Later** move a step. A move that would create such a contradiction is refused with the reason, and the order stays as it was.

## In words

| You say | What happens |
| --- | --- |
| "Prepare a bill of materials and assembly guide." | The list in short, what is still to find, and the steps as a proposal |
| "What do I still need to buy?" | What is not on your shelf |
| "Print the enclosure in PETG." | Base and lid as planned pieces, as a proposal |
| "Make this cheaper without sacrificing the display." | Where the known money goes, which prices are unknown, and which part your condition protects. No change is proposed that cannot be justified |

A material that is not known by name is asked back.

## What this does not do

- No tolerances, no print settings, no cutting parameters
- No statement about strength, heat or whether a piece can be printed
- No prices, no stock, no orders
- No amount of material for a piece
- No routing of cables. The step only tells you what to look at
