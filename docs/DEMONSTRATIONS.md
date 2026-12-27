# Twenty-four demonstrations of 1.2.0-rc.3

`npm run demonstrate` starts a real ALCHEMAX with an empty data folder of its own, makes two made-up projects and goes through all of this in about ten seconds. With `npm run demonstrate -- --model` the local model takes part, which takes about a minute and a half. Your own data is not opened, and nothing leaves this computer.

It was run both ways on 27 December 2026, with `qwen3:4b`. All 24 worked. R runs only without a model and E only with one.

The last column says what was real. **Stand-in** means a small program that connects through the real MCP server process in the same way as Claude Code, Codex and OpenCode do, but has no intelligence behind it. It shows that the limits hold, and says nothing about how well those programs work.

| | Demonstration | What came out | What did the work |
| --- | --- | --- | --- |
| A | An invention from "I want to build something cool using my ESP32, an OLED and a few buttons" | Ideas or a draft. No project until the button | Rules. In the second run the real local model read it |
| B | What can be built with the parts that are there | Ideas from the parts list | Rules |
| C | Choosing who reads the conversation | The choice counts for this conversation. A program that cannot be asked is refused | Interface |
| D | What each program can do | Five entries, each with what is proven on this computer | Interface |
| E | A task for the local model | It used four tools in 34 seconds and then asked a question | **Real local model** |
| F | Power and checks without any model | Numbers and findings | Rules, calculation |
| G | Handing a task to another program | Prepared, and "connected" only after a program had really connected | Stand-in |
| H | Finding the tools | 54 on an open connection, 30 within the task | Stand-in. **Real Codex** also found all 54 and ran one, without a model |
| I | Only what the task needs | Seven sections, and a list of what was left out. No word of the other project | Stand-in |
| J | A proposal from another program | It waits. The design is unchanged | Stand-in |
| K | The decision | One more version, by a button of the owner | Interface |
| L | A change that is not allowed | Refused. No tool accepts anything | Stand-in |
| M | "I want to replace the Pi 5 with a Raspberry Pi Zero 2 W, remove the storage and see what that does to the power" | One proposal for both changes, and the power before and after | Rules. In the second run the real local model read it |
| N | "How much current does it draw?" after a question about the display | "It" is the display | Rules |
| O | "Actually, forget the fan change. What else ...?" | Nothing was accepted, the fan stays, the question is answered | Rules, or the real local model |
| P | Evidence from another program | Stored as "Not checked" | Stand-in, made-up source |
| Q | Evidence that is none | Refused: a file on the disk, an inexact model, a day in the future, a bare number | Stand-in |
| R | No model there | Says so, and answers the next question by rules | Rules, real server |
| S | Stopping a task | The next call is refused | Stand-in |
| T | ALCHEMAX is killed and starts again | Same design, and the connected program goes on | Real processes |
| U | A proposal from before a change | Refused, with both versions named | Stand-in |
| V | Another project | Refused, and not even its name is shown | Stand-in |
| W | A limit that is used up | Refused after three calls | Stand-in |
| X | The Invention Table | Served with all parts. Its looks and handling are tested in three browsers | Browser tests |

No demonstration used outside research. What real sources give is in the [guide to your own words](NATURAL_LANGUAGE.md#the-demonstrations) and in [RESEARCH_PROVIDERS.md](RESEARCH_PROVIDERS.md).

## What only you can do

Claude Code and Codex with their own models count towards your plans, so they were not started. [AI_INTEGRATIONS.md](AI_INTEGRATIONS.md) has the steps, about five minutes for each.

## Real programs, with the small model of this computer

| Program | Task | What came out |
| --- | --- | --- |
| OpenCode 2.5.1 | "What is the peak current of the main 5 V rail, and is the supply strong enough for it?" Three runs on 27 December 2026 | Two finished, after 148 and 214 seconds. The peak of 4.479 A was right and came from the tool, and both unknown parts were named. In the last run the model worked out a limit of 5.4 A for the supply by itself, while the record says 5 A. One run ended at its limit of four minutes |
| Codex 0.167.1 | The same, two runs | It connected with the prepared line and read the task. No result after 206 and 230 seconds |

So the way from ALCHEMAX to a program and back works with both. How good the answers are depends on the model, and `qwen3:4b` is a weak one for this. The wrong limit shows why ALCHEMAX marks such a text as unchecked.
