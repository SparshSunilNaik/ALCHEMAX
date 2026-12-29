# How the conversation reads a message

A message goes through five readers, in this order. The first that takes it whole answers. Whichever it is, the same rule holds: **a sentence prepares, and only a button decides.**

| # | Reader | What it takes | Needs a model |
| --- | --- | --- | --- |
| 1 | The whole message | One or several wishes, with conditions, facts and questions beside them. Everything it understands ends in one proposal | No |
| 2 | What leans on the message before | "make that 470 ohm", "the display too", "using those components" | No |
| 3 | The workbenches | One plain order from a short list for mechanics, firmware, fabrication and the bench, or several of them in one message | No |
| 4 | The local model, as a reader only | Several wishes of different kinds, or a wish for a workbench in words that no list knows | Yes, the one in Ollama on this computer |
| 5 | The older readers | Everything about parts, wires, power and questions, as before | No. A local model helps where they are unsure, as before |

## The whole message at once

"Move the button to IO18 and update the firmware, but keep SDA where it is" is one order with two parts and a condition. Until 1.9.0-dev.3 each reader took the piece that it knew. Now the message is read in four steps, all by fixed rules:

1. **Words become things of this design.** "The button", "SW1", "the data pin of the display" and "IO18" are looked up in the project. A word that fits several things stays open
2. **The message is cut into clauses.** Each one is a wish, a condition, a fact, a question or nothing that is known. A clause counts as a wish only when all of its words fit. What is left over is named and not guessed
3. **The wishes are worked out one after the other,** each on what the ones before leave behind, on a copy. So the program is written for the wire after its move. The result is **one** proposal, whose items name what they need
4. **The conditions are compared with the design before and after.** Kept, not proven, or broken. When one is broken, nothing is prepared, and the answer says by what

The answer lists what became of each clause, new errors and warnings of the rules, and what is out of date when you accept, such as a build step or a check.

| You write | What happens |
| --- | --- |
| Move a button to another suitable pin | You left the pin open, so a free one without a second duty is taken, with the reason and the others that fit |
| … and update the firmware | ALCHEMAX writes the files that it wrote before. **A program from somebody else keeps every line:** only the numbers in its pin file follow the wires. What else needs your hand is listed |
| What changes if I use the Raspberry Pi instead? | Several models have that name. Each is compared in short, none is guessed, and nothing is prepared |
| What assumptions still need verification? | The report of what nobody has verified |

It leaves a message to the other readers when it has more than six wishes or when a wish is not certain to be one: a question, a "what if", something taken back.

## A sentence that leans on the one before

Fixed rules, no model. The message right before is said again with one thing changed, and the answer begins with "With what you said before, I read this as: …", so that you see what was made of it.

| You write | After | It is read as |
| --- | --- | --- |
| no wait, make that 470 ohm | Replace R1 with a 1 kΩ resistor | Replace R1 with a 470 ohm resistor |
| actually make that 20 | Make the enclosure 10 mm wider | Make the enclosure 20 mm wider |
| the display too | Disconnect the sensor | Disconnect the display |
| Design a small desk gadget using those components. | I have an ESP32, an OLED display and two buttons. What can I build? | Both sentences together |

Also by fixed rules:

| You write | What happens |
| --- | --- |
| Actually, don't change the enclosure | The proposal that waits is prepared again without what touches the enclosure (or the wiring, or the firmware). The first one still waits, and is neither changed nor decided |
| …, keep everything else the same | Answered with what a proposal is: it lists every change, and nothing outside the list is touched. The wish beside it is carried out as usual |
| Show me what changed | The changes of the proposal that waits, one by one |
| Use the second one, the smaller one | A choice from the list that was shown right before |
| What changes if I use another display? | What rests on the present one on every workbench, then what could take its place |

**A message with wishes for different readers** is taken apart. "Move the button from IO19 to IO18 and plan a test of the 3.3 V rail" gives the test plan as a proposal, says "The rest of your message is read by itself", and then carries out the wire. This is for messages that the first reader leaves alone. A part that is no order of its own ("Assuming the board fits, …", "… is what Bob wants, …") makes the whole message no list of wishes, and then no workbench takes its part.

**"The display too" has to be the part and nothing else.** "I like the display too", "not the display too" and "but keep the display as well" are read by themselves and repeat no wish. **A pin is not changed by "make that":** after "Move SW1 to IO 18", "make that 5" is answered with a request to say the whole wish.

**When the design has changed** since the answer that a short sentence leans on, nothing is put together: "make that 20" is answered with a request to say the whole wish again.

It is only done when exactly one thing fits: one number in the sentence before, one part named before and one part named now. Otherwise nothing is put together, and the message is read by itself. It never reaches further back than one message, and never into another conversation or project. A question mark makes it a question and no correction. "Not the light, I meant the button" is a correction that the older readers know, and they say "Taken as a correction".

## The local model as a reader

The local model is asked only after the fixed readers have had the whole message and did not take it, neither whole nor in part. It is asked one thing: **which of the known operations does this message ask for?** It answers with a structured request, and it has 25 seconds. After that, and whenever its answer does not fit the form, the message is answered as if no model were there.

**What a model read is never prepared.** A review showed why: a model that is wrong made a prepared change out of "I refuse to remove the display". So the two kinds of operations are kept apart:

- **What only shows something is shown**: the wiring, the power, free pins, what the rules find, what comes next, readiness, what is not verified, what a part touches, where it is used, what to buy, what to measure, where the export is.
- **What would change the design is offered as a button**, labelled with the one sentence that the fixed readers know, such as "Move SW1 to IO18". Nothing is prepared. When you press it, that sentence is read by the fixed rules exactly like a sentence you type, through the same checks and gates, and no model is asked again. So a proposal exists only after you chose its sentence yourself.

The answer begins with "A model on this computer read your message like this", lists what it read, and says:

- **what was left out and why**: a number, a pin or a new part name that does not stand in your message (a number counts only when it stands by itself or with a length, so the 18 of IO18 is no 18 mm), a part that is not in this design, an operation that does not exist
- **your conditions**, which the fixed rules find, and never the model. Beside a sentence for the older readers a condition goes along and is weighed as always. A workbench cannot weigh one yet, and the answer says so
- **"Not read"**: the pieces of your message that none of the operations speaks of
- that a question or a thought gets no button at all, and that ordering, paying and flashing are never done

A "not", an "if" or an "unless" that is left in the wish is never given to the model.

## What was tried, and what it is worth

With the small model that is installed here (qwen3:4b), 15 messages of the writer's own were tried by hand, each with two or three wishes or in loose words. About 4 were read completely, about 5 in part with the rest named, and about 6 were not read by the model at all and went to the older readers. In one, the model added an operation that the message did not ask for; the rules found nothing to do for it. An answer takes 3 to 10 seconds, and the first one after a pause up to half a minute. **This is a trial by the one who built it, with a small model, and no measurement.** The measured results are in [Evaluation](EVALUATION.md), and they separate what fixed rules did from what a model read.

What does not work: "Replace the display" without saying with what (it asks), a question about whether the enclosure has to change (it is named and not answered), and a message in which a workbench reader takes the last wish and passes over the first ("put the light on IO16 and build me the code" answers about the firmware only, and prepares nothing).

A larger model would read more. Nothing in this design depends on which model it is: it may only choose among things that you could have typed.
