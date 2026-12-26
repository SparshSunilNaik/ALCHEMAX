# Usability audit for version 1.1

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

The same table with the results of version 1.1 is at the end of this document once they have been measured.
