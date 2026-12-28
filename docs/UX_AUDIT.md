# Usability audit

The first part is the audit for version 1.1. [Version 1.2](#version-12-working-in-your-own-words) and [version 1.3](#version-13-the-circuit-page) have their own parts at the end.

This audit was made before any work on version 1.1 began, on version 1.0.0 (`f98d39f`), in a real browser with throwaway data. It was done by the developer of the software, by walking through the interface and by reading its source. It is a design review. Nobody was observed while using ALCHEMAX, so nothing here is user research.

A step is one click, one keyboard shortcut or one filled field. Looking at something is free. A journey that ends without a result is called a dead end, however few steps it took.

## Six ways of looking at it

| Who | What they meet in 1.0.0 |
| --- | --- |
| A software engineer who never built hardware | Ten page names of equal weight, sixteen instrument names in a row, and no hint where to begin. "Rail", "Pinout" and "Sourcing" appear before anything explains them. |
| Somebody with a first idea | The Invention Studio works, but it never asks what they already own, what must not change or what they can spend, unless they think of writing it down. |
| Somebody who replaces a part | There is no way to do it. The part has to be removed, which also removes its wires, and everything is entered again. |
| Somebody who tries to understand a warning | Good. The counter on the table opens the findings, and each one says why it matters and what to do. |
| Somebody who looks for a datasheet | They get 67 parts. Everything else has to be found elsewhere, read elsewhere and typed in, and the page number is lost on the way. |
| Somebody who returns after three days | They see the table as they left it. Nothing says what they were doing or what comes next. |

## Findings, most serious first

| # | Finding | Why it matters | Planned answer |
| --- | --- | --- | --- |
| 1 | The library ends at 67 parts, and a search beyond it is a dead end. | Most real projects contain a part that is not listed. | Component Intelligence: search outside sources, read documents, review, save |
| 2 | A search for "Raspberry Pi 3 Model B" answers with a 15 W power supply, because its words contain "3" and "B". | A wrong answer that looks confident is worse than none. | Rank by identity. Say clearly when the exact part is not here |
| 3 | No part can be replaced. Removing one deletes its wires after a one-line question that does not list them. | This is the most common change in a real project, and the riskiest. | A replacement proposal that lists every effect |
| 4 | Nothing records what a person owns. | "What can I build with what I have" cannot be asked. | Owned Components |
| 5 | A part added by hand has no source for any number. | Its values look like any others later on. | Every value keeps its document, page and wording |
| 6 | No screen names the next useful action. | After a break, the first minutes go into finding the thread again. | Readiness and next steps, worked out from the project |
| 7 | The search box finds names only. A question such as "Can I use my Pi 3 instead of the Pi 5?" gets "Nothing matches". | The owner thinks in tasks, not in page names. | One search that understands tasks |
| 8 | What can be done to a part is spread over the inspector, five pages and the instrument row. Adding a part and putting it on a supply rail takes two pages. | Each page is fine. The way between them has to be known. | The same actions on every selected part |
| 9 | All sixteen instruments and every figure are shown to everybody. | It is too much for a first project, and right for the tenth. | Guided and Advanced, on the same data |
| 10 | The Studio treats every idea alike and does not ask about owned parts, limits or money. | Decisions are made for the user that the user could have made. | A guided start that can be skipped |
| 11 | "Components" opens on an arbitrary first part. | It suggests that something was selected. | Start with the search and with useful next steps |

## What works and must stay

The table, its views and annotations. The six engineers. Findings that explain themselves. Origin marks on every value. Proposals that change nothing before they are accepted. Undo. Horizontal navigation. The dark graphite look.

## Journeys before the changes

| | Journey | Steps in 1.0.0 | Result |
| --- | --- | --- | --- |
| A | Create a project from an idea | 4 | Works, without asking about owned parts or limits |
| B | Search a part that is not in the library | 2 | Dead end, with a misleading hit |
| C | Identify the exact variant | none | Not possible |
| D | Review its documents and specifications | none | Not possible |
| E | Bring in a part that is not listed | 13, plus reading the datasheet elsewhere | Works, but no number keeps its source |
| F | Add it to the owned parts | none | Not possible |
| G | Add it to a project, on a supply rail | 7 | Works, over two pages |
| H | Replace a part of the project | 12, then every wire again | Only by removing and adding |
| I | See which calculations and connections a change affects | none | Only by comparing two revisions afterwards |
| J | Understand a warning | 2 | Works well |
| K | Recover from a failed search | none | No search to recover from |
| L | Work without any outside service | 0 | Everything is local |
| M | Come back and find the next action | 5 or more tabs to read | No answer given |
| N | Do a full task with the keyboard | works | Search and commands, parts, dialogs |
| O | Work in a smaller window | works | The navigation scrolls sideways |

## Journeys after the changes

The steps were counted by a script that clicks through the finished pages. It uses a made-up internet, so that waiting for a real site does not matter. H, J and N were also walked by hand or by a test, as described below the table.

| | Journey | 1.0.0 | 1.1 | What it takes now |
| --- | --- | --- | --- | --- |
| A | Create a project from an idea | 4 | 4 | The purpose names the project, an unknown sensor becomes an open part, and a board called "my old Raspberry Pi" stays open instead of becoming the newest model |
| B | Search a part that is not in the library | dead end | 3 | Results from makers and shops, with their publisher |
| C | Identify the exact variant | not possible | 3 | The question which model it is, with ways to tell them apart |
| D | Review its documents and specifications | not possible | 4 | Read two documents, approve the clear statements, confirm the part. Pins take 2 more, a disagreement between documents 1 more |
| E | Bring in a part that is not listed | 13 | 8 from the start, 1 after D | Every number keeps its page and its wording |
| F | Add it to the owned parts | not possible | 5 | Works with an unknown model |
| G | Add it to a project, with its supply | 7 | 4 | All on one page |
| H | Replace a part of the project | 12, then every wire again | 5 to the list of changes, 6 with accepting, 7 with undoing | For a part that is in the library |
| I | See what a change affects | not possible | 0 | It is the comparison itself |
| J | Understand a warning | 2 | 2 on the table, 1 on Electronics | |
| K | Recover from a failed search | no search | 1 after the message | The page offers fewer words, an address, a file or entering the part by hand |
| L | Work without any outside service | 0 | 0, or 6 to switch the sources off and search the lists kept here | |
| M | Come back and find the next action | 5 or more | 0 | "What to do next" is on the table |
| N | Do a full task with the keyboard | works | works | From the search to the comparison, a test checks that the focus is never lost |
| O | Work in a smaller window | works | works | At 390 and 1024 px wide, a test checks the replacement for sideways scrolling |

## The walkthrough

Before the release, a separate AI agent played a software engineer who is new to hardware and owns "a Raspberry Pi 3". It used the program in a browser, reached every goal at least in part and wrote down what stood in its way. This is an expert review by a machine. It is not research with people, and nobody new to hardware has used version 1.1 yet.

It found five serious problems. All of them are fixed:

1. **An unknown peak current was shown as a number, and the budget said "Fits".** It now says "at least" or "unknown", and "Cannot be judged yet" while a peak or a limit is missing.
2. **A finding on the Electronics page opened only on the second click.** One click is enough.
3. **An undone proposal still said "Accepted".** It is open again after the undo.
4. **"Settled" stood next to things that were not.** A finding that only changed is called "Still open", and a project without a connected pin no longer counts as done.
5. **The keyboard lost its place after almost every action.** It now stays in the row or goes to the heading of the section, and a list of results is one stop with arrow keys inside.

Of fourteen medium problems, these are fixed too: labels that called everything "Verified spec", a missed power socket, the lost purpose of an idea, a search that forgot the name, a step bar that ran ahead, no way from a new part to its supply, changes that made no sense alone, a warning that stayed after the decision, the button "Correct", phrases that promised too much, searching with the sources off, "ESP32" accepted as one exact part, sideways scrolling, and confirmations that pushed people to vouch for things they cannot judge.

What stays open:

- Adding the same owned part twice makes two entries. Raise the quantity instead.
- A part that is added later is not drawn in the project map until somebody adds a block for it.
- Settings shows two separate controls, one for explanations and one for how much is shown, and both have a level called "Advanced".
- "Maker" is worked out from the address of a page. Read the page for values that matter.
- The walkthrough did not cover screen readers, touch, firmware, fabrication or the local model.

## Version 1.2: working in your own words

Version 1.2 adds one line for everything. The question for this audit was whether somebody can get something done without knowing which tool does it. It was tried in three ways: about 110 sentences a beginner might write were sorted by the rules and read one by one, the nineteen demonstrations in [NATURAL_LANGUAGE.md](NATURAL_LANGUAGE.md) were run from the sentence to the record, and pages were looked at in a browser at 1920, 1440, 1024 and 800 pixels. This is a review by the AI that wrote the program. No person has used this version yet.

What was wrong, and is fixed:

1. **A noun decided instead of the verb.** "Research the INA219 current sensor" and "Add a power switch" were answered with the power budget. The verb at the beginning now decides. A test holds the sentences.
2. **Six of sixteen everyday requests got the answer to another question.** Among them were the bill of materials, the requirements and the evidence. They have answers of their own now.
3. **A replacement gave numbers instead of names.** It said that two things cannot come along. It now says which, and what has to be changed or looked at.
4. **"Work it out again" was squeezed to one letter in each line.**
5. **Requests that cannot be done got a vague answer.** Ordering, prices, flashing, renaming and deleting now get a plain no and the nearest thing that exists.
6. **"Why does the LED need a resistor?" had no answer without a model.** There are two new lessons.
7. **The web search was built, but no answer offered it.** After the product lists there is now a button, with the exact words that would be sent.
8. **Names beside the drawing were left out in a narrow window.** They now stay down to a drawing 600 pixels wide.
9. **With the keyboard, the line was 73 presses of Tab away.** A second skip link leads there in two.
10. **After Undo, the keyboard position was lost.** When a button switches itself off, its neighbour now takes over.
11. **"Add to" a project could do nothing.** On a busy computer the button was there before the project was loaded, and a press was lost without a word. It now waits. This was older than 1.2.

What stays open:

- The rules know many ways of saying something, not all. A sentence that begins with the verb works best.
- In a window 800 pixels wide, the conversation covers the drawing until it is hidden.
- "Add a servo" also offers a motor driver and a gear motor, because their records mention servos.
- An engineer is drawn at a part of the kind that fits the job, not always at the very part.
- Everything is in English.
- Screen readers and touch have not been tried by hand.

## Second candidate of 1.2: ordinary words

The question this time was whether somebody has to think like ALCHEMAX to be understood. It was measured with conversations that others wrote ([LANGUAGE_BENCHMARK.md](LANGUAGE_BENCHMARK.md)), and looked at in a browser at 1440, 1280 and 390 pixels. This too is a review by the AI that wrote the program. Nobody who is new to hardware has used it.

What was wrong, and is fixed:

1. **A sentence had to begin with the verb.** "The little screen is boring, what else is there?" now leads to other displays.
2. **The first suggestions were the same for every project.** They now come from the open project, and a test holds that each of them is understood.
3. **A mistyped message had to be written again.** **Change it** brings it back into the line.
4. **Nobody could see what "it" meant.** The line **In mind** says so.
5. **A part of a message could vanish without a word.** Every piece is now answered or named.
6. **The page with the origin of values looked empty.** The values were there and could not be seen. A picture showed it, no test had.
7. **Captions of two engineers side by side covered each other.**
8. **Leaving out one wire of a removal and taking it back left the removal unticked.** The list now remembers what only went along, and says how many items that are.
9. **The parts page named two services and asked four.** It now names every one that receives the words.

What stays open:

- The rules alone understand less than half of the sentences that others wrote. With a small local model it is clearly more, and each such answer takes a second or more.
- A sentence can be understood wrongly without any sign of doubt. The title of each answer says what was understood, so read it before you accept anything.
- In a window 800 pixels wide, the conversation covers the drawing until it is hidden.
- Everything is in English.
- Screen readers and touch have not been tried by hand.

## Third candidate of 1.2: choosing who helps

The question was whether somebody can tell who does the work, where their words go, and how to stop it. It was looked at in a browser by the AI that wrote it, with a made-up project. No other person has tried it.

What the pages say now:

| Question | Where the answer stands |
| --- | --- |
| Is this program only installed, or has it really worked here? | Beside each name: "Prepared, not used here yet" or "Has used a tool here", with the day |
| Where do my words go, and does it cost something? | One line for each entry: it stays on this computer, or it goes to the maker and uses your plan |
| What will the other program read? | Shown part by part before a task can be prepared, and again after each change of a permission |
| What is it doing? | Each real tool call, with the time. Nothing is shown that was not recorded |
| Is the result right? | "Nobody has checked it", with a link to the proposal that waits |
| Who reads my messages? | One line in the conversation, which opens the choice. Choosing alone sends nothing |

One fault was found by a browser test in Firefox under load: the page moves once when the list of programs arrives, so a very early click can miss. The test now waits for the list. The page still moves.

What stays open:

- Preparing a task for Claude Code or Codex needs a terminal. That is on purpose, because ALCHEMAX does not start programs that use your plan.
- A small local model needs minutes for a small task and does not always finish.
- The Intelligence page is long, and it has two places for the local model: one for reading your messages, and one at the end for asking it directly.
- Screen readers and touch have not been tried by hand.

## Version 1.3: the circuit page

This review was done from real screenshots of every view of the Electronics page, at 1366 and at 390 pixels, with a made-up device that has three supplies, a made-up temperature monitor, and the Cyberdeck starter.

| What was seen | What was done |
|---|---|
| A wire from the first to the third column ran straight through the box in the middle, at the height of one of its pins. It looked connected there. Six wires in four of the examples were drawn like this. | Wires go around parts they do not belong to. A test checks it for all examples, both older samples and the Cyberdeck, as delivered and after tidying. |
| A wire that was picked with the keyboard got a box around it that covered the pin names. | The wire itself lights up. |
| The page had no way to ask a question. The conversation was one page away. | A line for questions stands above the views, with up to three questions that fit what is picked. A test checks that the reader knows every one of them. |
| From the circuit there was no way to the same part or wire on the Invention Table. | "Show it on the table" and "Edit it in the circuit" lead both ways, for parts and wires. |
| The connection table said "Missing evidence" in many rows and not what is missing. | Each row names the first reason and how many more there are. |
| On a narrow screen that column was cut off. | Signal, net and basis are left out there. They are shown when a wire is picked. |
| The lesson about voltage areas said that it is open whether a display fits, while its wires were fully compared. | The lesson uses the documented limit of the pins. A test keeps both in agreement. |
| "12 V input, 12 V" and "Heat: at least 0 W" said nothing. | The voltage is not repeated, and unknown heat is called unknown. |
| Two empty views led nowhere. | "Simulate" leads to the small circuits and the examples, "Compare revisions" to the history. |
| While the effect of a proposal was still worked out, the page grew and moved the buttons below it. A click on "Reject" could miss. | "Reject" waits like "Accept" until the effect is shown. When it cannot be worked out, rejecting stays possible. The browser test that showed it passed 120 times in a row afterwards. |
| The way of an example filled the whole first screen of a phone. | It takes one line per step there. |

Still open: on the Invention Table, the thin lines from labels to parts can cross when many small parts stand close together. The diagram does not avoid that two wires share the same line for a short piece. Picking one of them tells them apart.

## Second build of 1.3: what is not known has to be easy to see

No page was added and nothing was moved. These screens were looked at on a desktop, and the page about programs on a phone as well.

| What was seen | What is there now |
| --- | --- |
| "Your conditions" stood at the end of an answer, below the first screen, although it answers half of the sentence. | It stands first, right under what was said. |
| Of two conditions in one sentence, only the first had an answer. | Every one has its own: kept, broken or not proven. |
| Six lines for each AI program filled the page three times. | One line says what is shown and what is not. The six lines open below it. |
| A proposal did not say which design it was made for. | "It was made for the design as it is now", or how often the design has changed since, and that the effect is worked out for the design of today. |
| A supply with too much voltage was stored without a word when it was picked by hand. | A question names both voltages and offers to leave the design as it was. This is from checkpoint 4 and was looked at here. |
