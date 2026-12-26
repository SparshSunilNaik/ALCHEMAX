# From a sentence to a decision

How ALCHEMAX turns what you type into engineering work, and why it is built this way. This file began as the audit for version 1.2.0. The first part says what was there on 26 December 2026. The second part is the design that followed from it.

## What was there

| Piece | File | What it does | Verdict |
| --- | --- | --- | --- |
| Question line | `src/web/table/Ask.tsx`, `src/core/command.ts` | Finds one of eight subjects by fixed patterns and calculates the answer from the project | Good answers, but each question starts from nothing. "It" and "the previous one" mean nothing to it, and the answers are gone after a reload |
| Wishes | `src/core/wish.ts` | Reads tasks such as "Can I use my Pi 3 instead of the Pi 5?" and offers a button that leads to the page for it | Reads replacement and ownership well. Every wish ends at another page |
| Drafts | `src/core/invention.ts` | Turns an idea into a structured project without a model | Reused. `src/core/idea.ts` reads the sentence for it, `src/core/ways.ts` drafts the same idea on other boards |
| Replacement | `src/core/replace.ts` | Works out every consequence of a new part and turns it into proposal items | Reused as it is |
| Proposals | `src/core/proposal.ts`, `Store.decideProposal` | Changes as data, decided item by item in one transaction, with a revision before and undo after | Reused as the only way to change a design. It does not notice when a part it speaks of was edited in the meantime, unless the item itself fails |
| Rules, budget, readiness, owned parts, learning topics | `src/core/checks.ts`, `budget.ts`, `readiness.ts`, `owned.ts`, `learn.ts` | Calculate from stored data | Reused. Learning topics never mention the project that is open |
| Jobs | `Engine.task` | Two at a time, twelve wait, each can be cancelled, each is recorded, engineers react to the records | Reused for every piece of real work |
| MCP tools | `src/mcp/tools.ts` | 48 tools with strict inputs and a permission each | Reused as the core of the tool registry. They have no output schema, no time limit of their own and no word about side effects |
| Local model | `src/server/ollama.ts` | Guided output with a schema, and every reply is validated | Reused. A wrong reply ends the attempt, there is no second try and nothing to fall back on |
| Research | `src/server/research/` | Lists of makers and shops searched on this computer, Wikidata, Marginalia, optional Brave and SearXNG | The lists are dependable. Marginalia answered none of eight searches without a key, so free keyword search was the open point of 1.1 |

Data on that day: one project, six revisions, database schema 5, a backup made and compared before the first change. Tests on the released commit: 560 unit tests passed and 7 need tools that are not installed, 311 browser tests passed in three engines.

## What was missing

1. No memory of the conversation, on screen or on disk.
2. No way to change a design by sentence except to replace a part.
3. No plan. A request that needs five steps was five requests.
4. No alternatives to choose between when something new is designed.
5. No explanation that uses the numbers of the open project.
6. No honest record of which tools ran for an answer.

## The design

```
sentence ─► reader ─► intents ─► references ─► plan ─► tools ─► result blocks ─► your decision
            rules,     strict      names become   steps    registry    text, tables,    proposal, revision,
            then a     schema      refs or a      with     with time   evidence         undo
            local                  question       limits   limits
            model
```

- **Reader** (`src/core/intent.ts`). Fixed rules read what is recognisable. Only when they do not understand a sentence is a local model asked, if there is one in Ollama and it is not switched off. The model fills in a form with a kind and the phrases from the sentence. It cannot name a part number, a tool or a command. Whatever does not match the form is thrown away.
- **References** (`src/core/refer.ts`). "This component", "the part I just added" and "my Raspberry Pi" become exact identifiers from the open project, from the conversation and from what is selected. Two candidates lead to a question, never to a guess.
- **Plan** (`src/core/plan.ts`). A plan is data: at most sixteen steps, each naming a registered tool, its input, what it waits for and whether the result is worth anything without it. There are no loops, because a step can only wait for earlier steps.
- **Registry** (`src/server/registry.ts`). The one list of what a plan may call. It contains the MCP tools and a few more. Each entry states its input, output, side effects, permission, time limit and the evidence it leaves.
- **Runner** (`src/server/orchestrator.ts`). Runs the plan, checks each input and output, retries only what is safe to repeat, stops at a time limit or when you cancel, and stores the state of every step.
- **Answers** (`src/core/talk.ts`). An answer is a list of blocks such as a comparison, a budget or a proposal. Sentences are written from results by rules. What a model wrote is always marked.
- **Conversation** (`src/server/threads.ts`, `src/server/talk.ts`). Keeps messages, plans and what "it" stands for, at most 200 messages in each of 40 conversations per project. It works on one request at a time in a conversation. After a restart, a request that was running is marked as interrupted, and an open question can still be answered. A button does only what its answer offered. An undo that was offered for an older state of the design is refused.
- **Ideas.** A described invention becomes a draft: what it should do, what the owner has, limits, budget, parts, planned wires, requirements and open questions. Only the exact board is asked for when the name fits several. A draft is kept with the conversation and is no project until its button is pressed.
- **Ways.** "What other ways are there to build this?" drafts the idea in full on up to four different boards and shows them side by side. A value that is not on record stays unknown, prices are not guessed, and no way is called the best.
- **Changes.** Leaving a part out, adding one, planning or removing wires, shrinking the enclosure and writing a requirement down are worked out in `src/core/change.ts`. The answer shows the design now and with the change, area by area, and what the change leaves open. Wires are planned from the pins on record only, and the answer says when nobody read those in a document. A part that hangs on one board moves to the other instead of joining both. Goals such as "smaller", "less power" or "cheaper" compare what is on record and say which figures are missing.
- **Out of date.** Each proposal keeps a fingerprint of the parts, wires, rails, sizes and library records it was worked out from (`src/core/basis.ts`). When one of them changes, the items that rest on it cannot be accepted any more, by the button, over HTTP or through MCP. The conversation offers to work the request out again. A change somewhere else does not disturb it.
- **Memory** (`src/server/memory.ts`). What the owner said about one project: preferences, limits, things decided against, open points. At most 100 lines, stored on this computer, never exported, never logged, never sent to a model. "Remember that ..." stores a line at once. A preference that is only mentioned is offered as a button. A line is never evidence and never a requirement by itself, and it is shown again when a change speaks of the same parts. Accepted and rejected changes, open questions and past work are read from the project and not stored twice. "What do you remember?" shows everything, and every line can be changed or deleted there.
- **References.** "This component" is what is picked on the table. "It", "that warning" and "the part I just added" come from the conversation and the project. "The second one" and "the smaller one" mean the list that was shown last. Where two things fit, ALCHEMAX asks. No price is on record, so "the cheaper one" is answered with a question.
- **Records** (`src/core/records.ts`). The parts list, the requirements, the assembly steps, the wiring and the evidence are shown as they are written down, with a link to the source or a button that opens the result. Asking to see them prepares nothing. Asking to write more of them ends in a proposal. A long proposal is folded in the conversation: fifteen wires are one line with one tick, and they can be opened and decided one by one.
- **Engineers.** A step that calculates, compares, searches or prepares a change runs as a job with a kind of its own, and the kind decides who does it: Volt adds up power and works out electrical repairs, Flux plans wires, Bolt works on the enclosure and the assembly, Chip plans firmware, Probe goes through the rules and compares before and after, Scout looks for parts. The job is in the activity log with its real start, end and outcome. Reading a record is no job, so nobody pretends to work. The six are pictures of jobs. They are not six models. The log holds the kind of work and never a word of the conversation.
- **Numbers and safety.** A question about safety or a voltage is read before anything else. The voltage is compared with the supply input on record, and no answer calls it safe. A number that can mean two things, or that the model cannot use, leads to a question and to no result (`src/core/numbers.ts`).
- **Decisions.** Nothing in a conversation changes a design. It ends in a proposal, a draft or a button, and the change goes through the same transaction as before.

### Six kinds of step

| Kind | Example | May change the design |
| --- | --- | --- |
| Read | Look at the parts of the project | No |
| Research | Look a part up in the lists of makers | No |
| Calculation | Power budget, rule check | No, it may store evidence |
| Suggestion | Ask the local model | No |
| Proposal | Work out a replacement | No, it waits for you |
| Approved | Accept, undo, create | Yes, and only from a button that you press |

### What stays as it was

The Invention Table, the six engineers, the instruments, all pages, the 48 MCP tools with their names and inputs, the proposal transaction, revisions, evidence and the database content.
