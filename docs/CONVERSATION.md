# How the conversation reads a message

A message goes through four readers, in this order. The first that takes it whole answers. Whichever it is, the same rule holds: **a sentence prepares, and only a button decides.**

| # | Reader | What it takes | Needs a model |
| --- | --- | --- | --- |
| 1 | What leans on the message before | "make that 470 ohm", "the display too", "using those components" | No |
| 2 | The workbenches | One plain order from a short list for mechanics, firmware, fabrication and the bench, or several of them in one message | No |
| 3 | The local model, as a reader only | Several wishes of different kinds, or a wish for a workbench in words that no list knows | Yes, the one in Ollama on this computer |
| 4 | The older readers | Everything about parts, wires, power and questions, as before | No. A local model helps where they are unsure, as before |

## A sentence that leans on the one before

Fixed rules, no model. The message right before is said again with one thing changed, and the answer begins with "With what you said before, I read this as: …", so that you see what was made of it.

| You write | After | It is read as |
| --- | --- | --- |
| no wait, make that 470 ohm | Replace R1 with a 1 kΩ resistor | Replace R1 with a 470 ohm resistor |
| actually make that 20 | Make the enclosure 10 mm wider | Make the enclosure 20 mm wider |
| the display too | Disconnect the sensor | Disconnect the display |
| Design a small desk gadget using those components. | I have an ESP32, an OLED display and two buttons. What can I build? | Both sentences together |

It is only done when exactly one thing fits: one number in the sentence before, one part named before and one part named now. Otherwise nothing is put together, and the message is read by itself. It never reaches further back than one message, and never into another conversation or project. A question mark makes it a question and no correction. "Not the light, I meant the button" is a correction that the older readers know, and they say "Taken as a correction".

## The local model as a reader

When no fixed reader takes a message whole, and the message has several wishes, speaks of a workbench, or leans on what was said, the local model is asked one thing: **which of the known operations does this message ask for?** It answers with a structured request: an objective, a list of operations from a closed list of about thirty, and what is missing. `src/core/request.ts` holds the list.

The model decides nothing. What it returns is treated like this:

- **Each operation becomes the one sentence that the fixed readers know**, such as "Move SW1 to IO18" or "Make the enclosure 6 mm taller", and that sentence goes through the same readers, rules, checks and gates as if you had typed it. The answer shows these sentences first, under "How your message was read", and names the model.
- **A number, a pin or the name of a new part has to stand in your message.** The model cannot bring its own. An operation with an invented value is left out, and the list says why.
- **A part has to be in this design.** A reference that the design does not have is left out.
- **What a condition is, the fixed rules decide**, as everywhere else. Conditions are taken out before the model sees the wish, and they are weighed against the design as it would be: kept, broken, or not established. A broken condition prepares nothing.
- **A "not", an "if" or an "unless" that is left in the wish is never given to the model.** A model cannot turn "don't" into "do".
- **A question or a thought prepares nothing**, whatever the model makes of it. Only operations that show something are carried out then.
- **Ordering, paying and flashing are never done.** The words are named, and that part is left out.
- **Anything that does not fit the form is not used at all**: an operation that is not on the list, an extra field, text in place of the form, no answer. Then the message goes on to the older readers as if no model were there.

Several wishes for the workbenches become one proposal. A wish for the older readers (a wire, a part) becomes a proposal of its own, so a message can end in two proposals.

## What was tried, and what it is worth

With the small model that is installed here (qwen3:4b), 15 messages of the writer's own were tried by hand, each with two or three wishes or in loose words. About 4 were read completely, about 5 in part with the rest named, and about 6 were not read by the model at all and went to the older readers. In one, the model added an operation that the message did not ask for; the rules found nothing to do for it. An answer takes 3 to 10 seconds, and the first one after a pause up to half a minute. **This is a trial by the one who built it, with a small model, and no measurement.** The measured results are in [Evaluation](EVALUATION.md), and they separate what fixed rules did from what a model read.

What does not work: "Replace the display" without saying with what (it asks), a question about whether the enclosure has to change (it is named and not answered), and a message in which a workbench reader takes the last wish and passes over the first ("put the light on IO16 and build me the code" answers about the firmware only, and prepares nothing).

A larger model would read more. Nothing in this design depends on which model it is: it may only choose among things that you could have typed.
