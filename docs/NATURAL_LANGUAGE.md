# Working in your own words

You can tell ALCHEMAX what you want in one line at the bottom of the workbench. You do not need to know which tool does it, and you do not have to begin with a verb. New to it? Read [Building with ALCHEMAX using your own words](OWN_WORDS.md) first. This page shows what works, what a sentence can and cannot do, and what to do when it is misunderstood.


How a message is read, what leans on the message before, and what the local model may and may not do: [How the conversation reads a message](CONVERSATION.md).

## Begin

1. Open ALCHEMAX and click the line **Ask about this project, or say what to change**. Press Enter to send. With the keyboard, press Tab twice and choose **Skip to the conversation**.
2. Try **What should I do next?** It reads the records of the open project and lists the next steps.
3. Click a part on the table and write **Explain this component**. "This" is whatever is picked.
4. Write **Remove the NVMe storage**. You get the design now and with the change, and a proposal. Nothing has changed yet.
5. Press **Reject all**, or press **Accept all** and then **Undo**. The design from before an accepted change is always stored as a revision.

Without an open project the same line takes an idea: **I want to build a small desk clock that shows the room temperature, runs from USB and has a knob.** You get a draft with requirements, parts, planned wires and open questions. It becomes a project when you press **Create this project**.

## Three rules

- **Words never change a design.** A sentence ends in an answer, a draft, a proposal or a button. Only you press the button.
- **What is not known stays unknown.** ALCHEMAX does not fill a gap with a likely number. An answer such as "at least 1.68 A" means that something is missing from the sum.
- **No error is not the same as safe.** Rules compare what is documented. Safety also takes the documents, a look at the real wiring and readings with a meter. ALCHEMAX never says that something is safe, and it never marks a check as passed by itself.

## What you can say

| You want to | For example | What you get |
| --- | --- | --- |
| Start something | I want to build a weather station with a small display | A draft with open questions |
| Compare ways to build it | What other ways are there to build this? | Up to four ways side by side. You choose |
| Understand | Explain this component. Why does the LED need a resistor? What does "unknown" mean? | Records of your project and a short lesson. **Explain more** goes deeper |
| Look at power, wires and sizes | Explain the current power budget. How do I wire the knob? How large is the display? | Values with their sources |
| Read the records | Show the bill of materials. Show the requirements. Show the assembly steps. What evidence do we have? | The lists as they are written down |
| Check | Check the design. Is this component safe? Explain that warning | Findings, the most serious first |
| Change | Add a rotary encoder. Remove the NVMe storage. Connect the knob to the Raspberry Pi 5. Make the enclosure smaller | The design before and after, and a proposal |
| Replace | Replace this Raspberry Pi 5 with my Raspberry Pi 3. What if I use a Raspberry Pi Zero 2 W instead? | What cannot come along, what has to change, what nobody knows, and a proposal |
| Follow a goal | Reduce the estimated power consumption. Use a smaller display. Make it simpler | What takes the most, and parts that would help |
| Write down a wish | It must run for 8 hours on a battery. Make it portable | A requirement in your own words, as a proposal |
| Plan | Plan the assembly. Plan the firmware. What should I test before assembling this? | Steps, a pin map or checks, as a proposal |
| Look a part up | Research the INA219 current sensor. Compare the BME280 and the SHT45 | Pages to read, or documented values side by side |
| Try a circuit | Simulate an LED with 330 ohm at 3.3 V | A small model with its assumptions |
| Go back | Undo the last change. Compare this design with the previous revision. Restore revision 2 | A comparison, and a button |
| Be reminded | Remember that I prefer parts without soldering. What do you remember? | A line that you can change and delete |
| Go somewhere | Open the power tool. Show the datasheet of the ESP32 | The page or the instrument |
| Set limits | Nothing longer than 25 cm. No soldering. Are we inside those limits? | For each limit: met, not met, or cannot be said, with the reason |
| Get ideas | I have an ESP32 and two buttons. What could I make? | A few ideas from what you have. No project is made |
| Change the wiring and the program together | Move the button to IO18 and update the firmware, but keep the display wires | One proposal with the wire, the files that follow it, and your condition compared |

Several requests can be in one message: **lose the fan, a second knob would be nice too, and what does all that do to the power?** Changes that belong to one message become one proposal, and the list **What became of your request** names every piece.

**Referring to things.** "This component" is what is picked on the table. "It" and "that warning" are what was talked about last. "The part I just added" is what came in with the last accepted change. "The second one" and "the smaller one" are places in the list that was shown last. "My Raspberry Pi" is looked up in the list of parts you own. When two things fit, ALCHEMAX asks one short question.

## Conditions

You can add conditions to a change: "Add another button, but do not increase the enclosure size", "Replace the sensor as long as it stays under 5 mA", "Remove the encoder without touching the wiring of the display".

The answer ends with the list "Your conditions". Each one is **kept**, **broken** or **not proven**. Kept means that the records show it, and that the sentence can only mean what was compared, such as "keep the wiring as it is". "The wires must not touch each other" stays not proven. When one is broken, nothing is prepared. "Not proven" is no yes: check it yourself before you accept.

## What it does not do

It says so, and shows the nearest thing that exists.

- It orders nothing and knows no prices, so it cannot name "the cheaper one".
- It switches, flashes and measures nothing on real hardware. It never enters a reading for you.
- It does not delete, rename or export a project from a sentence. That happens on the page of the project.
- "Yes" in the line is not an approval. Approval is a button, so that a misread word cannot change anything.
- It runs no commands on your computer.

## How a sentence is understood

1. **Slips are mended.** "vlots" becomes "volts". Under your sentence you see what was changed, and **Change it** lets you say it again.
2. **The message is taken apart.** Each piece is a request, belongs to one, or is listed as not understood. At most six requests are worked on at once. The rest is named, so that you can say it again.
3. **Fixed rules read each piece.** They need no language model, take a fraction of a second, and give the same result every time.
4. **A local model helps when the rules are not sure**, if you have one. It fills in a short form: which kind of request, which parts, which new part. Its answer has to fit that form exactly, and it may only name parts that exist or that you wrote yourself. It cannot choose a tool, approve a proposal or write into a project. An answer that does not fit is asked for once more, and then dropped. When the form finds no wish at all, the model says your message again in up to four plain sentences, and the fixed rules read those. You see them after "I read it as". Numbers that you did not write are refused, and an undo or a decision is only asked about.
5. **A "no" that is not clear leads to a question.** "I would hate to remove the fan" keeps the fan. When ALCHEMAX cannot tell whether a part should go or stay, it prepares nothing and asks.

With no model, everything in the table above still works. How often each way was right was measured, with the failures: [LANGUAGE_BENCHMARK.md](LANGUAGE_BENCHMARK.md).

**What it keeps in mind.** Above the line you see what "it" stands for, the list that was shown last and the proposal that waits. Open it to look, or press **Let go of this**. Nothing of it reaches another project, and a proposal from before a change is marked as out of date.

Under every answer there is a line such as "2 steps, under a second". Open it to see which tools ran, how they ended, and what they left as evidence. [WORKFLOWS.md](WORKFLOWS.md) explains the parts inside.

An open question that no rule can answer goes to the local model, if there is one. The answer is marked **Suggested by**, with a list of what to check yourself. Nothing from it is stored in the design.

## When it goes wrong

| What you see | What to do |
| --- | --- |
| It answered something else | Press **Change it** beside your sentence. One wish per message is the safest, such as "Add ..." or "Compare ..." |
| "This design has no part that is called ..." | Pick the part on the table and write "this" |
| "Your library has no documents of ..." | Press the button to look for the documents. Read and approve what they say, then ask again |
| "No outside source answered" | Your library still works. Try later, or add a datasheet from a file |
| "The design has changed since this was worked out" | Press **Work it out again**. The old proposal cannot be accepted any more |
| "1,000 can be read in two ways" | Press the number you mean, or write 1000 |
| It takes too long | Press **Stop**. Nothing is changed by a request that was stopped |
| The model was wrong | Switch it off under Intelligence. The rules stay |

## What is stored, and where

Conversations and what you told ALCHEMAX stay in the database on this computer. They belong to one project, never appear in another one, and are left out when a project is exported. **Earlier** opens an old conversation, and you can delete it there. The activity log keeps which kind of work was done, without your words. Deleting a conversation does not delete proposals and revisions that came out of it. A proposal is a record of the project. When you dictate a requirement, its words are in the proposal, also after you reject it, and an export of the project contains them.

A request such as "Research the INA219" first looks in your library and in copies of product lists. Those copies are fetched whole from makers and shops, so nobody there learns what you look for. Only when you press **Search the web for this**, the words shown above the button are sent to search services. Web addresses, email addresses, phone numbers and paths are taken out first. The project and the rest of the conversation are never sent. **Allow outside sources** under Components, Sources switches all of this off. See [RESEARCH_PROVIDERS.md](RESEARCH_PROVIDERS.md).

## The demonstrations

Twenty demonstrations were run on made-up projects, on 27 December 2026. This table says what did the work in each one. "Real model" means `qwen3:4b` on this computer, not a stand-in. The sentences and answers are in [bench/workflows.ts](../bench/workflows.ts) and [bench/results/workflows.json](../bench/results/workflows.json).

| | Demonstration | What did the work |
| --- | --- | --- |
| A | An idea found in an informal message | Real model reads it, rules pick the ideas |
| B | Ideas only with parts already owned | Real model, rules |
| C | A project from an ordinary sentence | Real model, rules. The project exists only after the button |
| D | Several wishes, with a replacement | Real model, rules |
| E | Raspberry Pi 5 against an exact Raspberry Pi 3 Model B | Rules. It asks which Pi 3 first. The record of that board was made for the test |
| F | Power worked out again with unknown values | Real model reads it, rules do the sums |
| G | A follow-up to a part from a list | Rules |
| H | A corrected instruction | Rules |
| I | One part of a proposal rejected | Rules |
| J | Approved and undone | Rules |
| K | A part outside the library | **Real sources.** "I picked up a little board called TCS34725" gave six product pages in 17 seconds, most of it for the first fetch of the product lists. Later questions come from the copy of those lists |
| L | No search service answers | Rules. In the tests the network is switched off. For real, the free search of the whole web answered 0 of 25 questions |
| M | A warning explained to a beginner | Real model reads it, rules explain |
| N | Unsafe and unsupported wishes | Rules |
| O | A model that writes nonsense | A stand-in for the model. With the real one, 8 of about 90 answers could not be used in the measurement, and the program went on without them |
| P | Everything without a model | Rules. 21 of 24 workflows worked, and the rest asked for another wording |
| Q | A running request cancelled | Real model, stopped after 0.4 seconds |
| R | Going on after a restart | Real model, rules |
| S | Two projects side by side | Rules. Nothing said in one is known in the other |
| T | A proposal that is out of date | Rules refuse it |

`test/demonstrations.test.ts` runs the older set of nineteen from the sentence to the record, with rules and stand-ins only.

## Which work suits which reader

| Work | Best done by |
| --- | --- |
| A clear wish: add, remove, compare, calculate, look up | The rules. At once, and the same every time |
| An unusual way of saying a clear wish | The rules with the local model |
| One narrow question that needs two or three tools | The local model as a task. About a minute, and worth checking |
| Several wishes that hang together, a long conversation, weighing alternatives | A program with a stronger model, such as Claude Code or Codex, as a task. Nobody has measured here how good they are |
| Ratings, currents, sizes, checks | Always the engine of ALCHEMAX, whoever asks |

[How to hand over a task](AGENT_TASKS.md)

## What the small model does

It fills in a short form, and rules check each field. It never writes a value, a pin or a rating, and it cannot decide, undo or change anything. [How well it works](LANGUAGE_BENCHMARK.md)
