# AI integrations

ALCHEMAX works without any model. AI can read projects and make suggestions, and you decide.

## What was tested

"It works with AI" can mean five different things, so they are listed one by one.

| Level | Claude Code | Codex 0.167.1 | OpenCode 2.5.1 | Ollama 0.40.25, `qwen3:4b` |
| --- | --- | --- | --- | --- |
| 1. A configuration is in this repository | Yes | Yes | Yes | Built in |
| 2. The client connects and finds the tools | Not tested | **Yes, all 54** | **Yes** | Through a script |
| 3. The client itself runs a tool that only reads | Not tested | **Yes, without a model** | **Yes** | Yes |
| 4. A model chooses and calls a tool | Not tested | With the local model: it read the task. Its own models could be billed and were not asked | **Yes, with the `lab` agent** | Yes |
| 5. A model finishes a small task | Not tested | With the local model: 0 of 2 | **2 of 3** in two minutes each, and [2 of 3 as a task](DEMONSTRATIONS.md) | Yes, 3 of 3 |

Run `npm run clients` to repeat levels 2 and 3. It asks the clients and no model, so nothing can be billed. Each client gets an empty home, a fictional project and none of your logins.

**OpenCode with all tools at once does not work with a small model.** Ollama reads 4,096 tokens by default. The descriptions of all tools do not fit, so the request arrived cut off, and `qwen3:4b` invented three project names. ALCHEMAX does not change the settings of Ollama. Instead, `opencode.json` has an agent named `lab` with three tools that only read:

```
opencode run --agent lab "What is the highest supply voltage of the part with id ds18b20-to92?"
```

One answer took 30 to 35 seconds. The third task, finding a real-time clock, was not finished after two minutes: the model searched twice and gave no answer. The normal agent of OpenCode is unchanged and suits a larger model.

### Try Claude Code yourself

Claude Code was not tested, because a session counts towards your plan. It takes about five minutes:

1. Open a terminal in the ALCHEMAX folder and start `claude`.
2. Approve the server named `alchemax` when it asks. `/mcp` must show it as connected, with 54 tools.
3. Ask: "Use the alchemax tool project_list and tell me the names of the projects." The names must match the ones you see in ALCHEMAX.
4. Open **Intelligence** in ALCHEMAX. The call `project_list` must be listed with the name of the client.

To be sure that it only reads, switch off "Add suggestions" and "Run build tools" under **Intelligence** first.

### The local model

`npm run local-model` gives a model three small tasks on a temporary, fictional project: find a project, look up a rating, add a requirement. Whether a task is finished is read from the calls and the database, not from what the model says about itself. It uses a model you already have and downloads nothing.

| How `qwen3:4b` was asked | Finished | Time for each task |
| --- | --- | --- |
| Guided: the output is limited to a valid call or an answer | 3 of 3 | 5 to 10 s |
| Its own tool format, with thinking | 2 of 3 | 42 to 74 s |
| Its own tool format, thinking switched off | 0 of 3 | It wrote its thoughts down instead of calling a tool |
| Through OpenCode, or with five tools at once (0.9) | 0 | It called nothing before the time limit |

These are single runs on one computer. They show that small, narrow tasks are possible. They do not show that a model this size can design hardware.

## Set up

Run `npm install` first. Start each client inside the ALCHEMAX folder.

- **Claude Code** reads `.mcp.json`. It asks whether you want to allow the server.
- **Codex** reads `.codex/config.toml` after you trust the folder. Global Codex settings stay as they are.
- **OpenCode 2** reads `opencode.json`. It is set to `ollama/qwen3:4b`, so nothing is billed. Use `--agent lab` with that model. Change `model` to use another one. OpenCode 1 uses a different format. Servers from your global OpenCode configuration start as well.

For another client, use this command with the full path to your copy:

```
node /path/to/ALCHEMAX/src/mcp/server.ts
```

A relative path works only when the client starts the server in the ALCHEMAX folder. To use another data folder, set `ALCHEMAX_DATA`.

## Tools

54 tools in these groups: tasks, projects, requirements, components, research, replacement, owned parts, next steps, power budget, pins and wiring, validation, evidence, firmware, KiCad, enclosure, simulation, test plan, measurements, artifacts, revisions, proposals and assembly. The 39 tools from 1.0 kept their names and inputs. `src/mcp/tools.ts` is the complete list.

- There is no tool for shell commands, flashing, deleting projects or changing permissions.
- A measurement from an AI client is a note until you confirm it.
- An AI client cannot pass a check, finish an assembly step, close a stage or decide a proposal.
- It cannot write files that steer a build, such as `platformio.ini`. It can propose them.
- The preferred way to change a design is `proposal_create`. You see each change before it happens and decide one by one.
- It cannot approve a specification, save a part or replace one.
- It can only open web addresses that the product lists contain, that ALCHEMAX knows for an exact model, or that are linked from a document under review. Otherwise a model that was tricked by a page could carry your data out inside an address.
- Its searches use the copied product lists. The words are not sent to a search service.
- It never sees where you keep your parts or what you paid.
- Each call is recorded under Intelligence with the client's name and result.

### Tools added in 1.1

| Tool | What the answer is worth |
| --- | --- |
| `component_identify` | A rule. Lists the models when a name fits several, and tells the client to ask you |
| `research_search` | Search results, not checked |
| `research_document_add`, `research_inspect` | Statements read from documents, with wording and place. Not approved |
| `replacement_inspect` | Calculated from stored data. Changes nothing |
| `replacement_propose` | A proposal that waits for you |
| `owned_inspect` | Written down by you |
| `missing_parts_inspect`, `project_next_steps` | Calculated from stored data |

The real server process was started and a scripted client called the new tools. It read the official page of the Raspberry Pi 3 Model B, received 24 statements, all of them not approved, and was refused an address that was not listed. No outside AI client has used the new tools yet.

## In the conversation

The line at the bottom of the workbench works without a model. Fixed rules read a sentence first, and they do all the work on a project. If you have Ollama and choose a model under Intelligence, it helps in two places only:

| Place | What it may do | What stops it |
| --- | --- | --- |
| A sentence that no rule fits | Sort it into one of the known kinds of request, by filling in a small form | The form is checked. Parts it names must be words you wrote. It cannot choose undo, restore, a decision or what is remembered. It can open a page or show what is remembered, which changes nothing |
| A question that no rule can answer | Write an answer, marked **Suggested by**, with what to check yourself | Nothing from it is stored in the design. The answer stays in the conversation |

**To set it up:** start Ollama and open **Intelligence**. The first model that you already have is used without a setting, and you can name another one or switch it off. Press **Try it** to see what it is worth: ALCHEMAX sends it four sentences with a known meaning. A model that gets half of them wrong is no longer chosen by itself. ALCHEMAX never downloads a model and never calls a paid service.

| Real run with `qwen3:4b`, 26 December 2026 | Result |
| --- | --- |
| Four unclear sentences, three times | 3 of 4 sorted correctly each time, 1.5 to 2.5 s each |
| "Is there enough juice for all of it?" | Led to the power budget |
| "Tell me why the sky is blue" | A fair answer in 7 to 9 s, marked as unchecked |

The six engineers are not six models. They are drawn when a recorded job runs, whatever does the work. When another program works on a task, the engineer whose kind of work it is shows it with the name of the program: "Codex read a part". That name comes from the task that you made and not from what the program says about itself. Click an engineer to see who asked, which tool ran, what came out and what waits for your decision.

Claude Code, Codex and OpenCode are clients: you start them, and they call ALCHEMAX. ALCHEMAX cannot start or ask them, and the page under Intelligence says so.

## Local model

Under Intelligence you can ask a question or have the model suggest what is missing. ALCHEMAX talks only to Ollama on this computer and never downloads a model. Another port can be set with `ALCHEMAX_OLLAMA_PORT`.

It can also point at specifications that the fixed rules missed in a document. It has to quote the exact words. A quote that is not in the document, or that does not contain a fitting value, is thrown away. In a real run with a fictional board, `qwen3:4b` found the right line in 5 s, one of its three answers was thrown away, and one true quote was attached to the wrong property. That is why its pointers always wait for you.

Small models make mistakes. During the test, `qwen3:4b` proposed a temperature sensor for the processor, although the Raspberry Pi already reports its own temperature. Read each suggestion before you accept it.
