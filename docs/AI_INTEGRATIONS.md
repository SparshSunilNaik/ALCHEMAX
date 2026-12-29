# AI integrations

ALCHEMAX works without any model. AI can read projects and make suggestions, and you decide.

## What was tested

"It works with AI" can mean five different things, so they are listed one by one.

| Level | Claude Code | Codex 0.180.0, a model with 0.167.1 | OpenCode 2.5.1 | Ollama 0.40.25, `qwen3:4b` |
| --- | --- | --- | --- | --- |
| 1. A configuration is in this repository | Yes | Yes | Yes | Built in |
| 2. The client connects and finds the tools | Not tested | **Yes, all 90** | **Yes** | Through a script |
| 3. The client itself runs a tool that only reads | Not tested | **Yes, six of them, without a model** | **Yes** | Yes |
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

1. Open **Intelligence** in ALCHEMAX and copy the command beside Claude Code. It goes to the folder of this copy and starts `claude` there. In a session that is open already, type `/cd` and that folder instead, which is how the documentation of Claude Code describes it.
2. Approve the server named `alchemax` when it asks. `/mcp` must show it as connected, with 90 tools.
3. Ask: "Use the alchemax tool project_list and tell me the names of the projects." The names must match the ones you see in ALCHEMAX.
4. Look at **Intelligence** again. It must say "Connected now, 90 tools", and the call `project_list` must be listed with the name of the client.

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

**The folder decides which copy a program finds.** With two copies on one computer, a program that is started in the other folder gets the tools and the projects of the other copy. `npm run connection` says for this copy which folder and data it uses, which program is connected now or was last, and the command that starts each one here. It reads a note that the server leaves when a program connects, and it starts nothing. The Intelligence page shows the same. After an update of ALCHEMAX, a connection that was open before still runs the earlier version, and both say so.

- **Claude Code** reads `.mcp.json`. It asks whether you want to allow the server.
- **Codex** reads `.codex/config.toml` after you trust the folder. Global Codex settings stay as they are.
- **OpenCode 2** reads `opencode.json`. It is set to `ollama/qwen3:4b`, so nothing is billed. Use `--agent lab` with that model. Change `model` to use another one. OpenCode 1 uses a different format. Servers from your global OpenCode configuration start as well.

For another client, use this command with the full path to your copy:

```
node /path/to/ALCHEMAX/src/mcp/server.ts
```

A relative path works only when the client starts the server in the ALCHEMAX folder. To use another data folder, set `ALCHEMAX_DATA`.

## Tools

90 tools. 59 of them are in these groups: tasks, projects, circuits, requirements, components, research, replacement, owned parts, next steps, power budget, pins and wiring, validation, evidence, firmware, KiCad, enclosure, simulation, test plan, measurements, artifacts, revisions, proposals and assembly. The 39 tools from 1.0, the 54 from 1.2 and the 59 from 1.3 kept their names and inputs, and a test compares them with a stored copy. `src/mcp/tools.ts` is the complete list.

25 more came with the workbenches, in `src/mcp/benches.ts`: mechanics, the bench, firmware from the wiring, fabrication and assembly, and the invention as a whole. They look, work something out without keeping it, or hand in a proposal. [What an AI program can do with them, and one task to try](AGENT_ENGINEERING.md)

6 more came with 1.9.0-dev.2, in `src/mcp/drafting.ts`: proposals that build on proposals that still wait, another version of a program's own proposal, taking it back, and reading only the fields that are needed. A client that is started with `ALCHEMAX_TOOLS=short` in its environment is shown 57 tools instead of 90. The 33 reading tools that are left out still work through `design_read`. Since 1.9.0-dev.3 their proposals can also hold a part without a known model, a budget, and the setup of the firmware. [What a brief does not say](AGENT_ENGINEERING.md#what-a-brief-does-not-say)

**The 25 new tools were found and called by a test client through the real server process. No AI program with a model has used them yet.** That is step 2 and 3 of the table above for a script, and nothing more.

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

### Tools added in 1.3

| Tool | What it does | What the answer is worth |
| --- | --- | --- |
| `circuit_inspect` | Reads nets, wires, the pins of one part with their evidence, findings, and gaps in the records, in portions | Worked out from the records. Each wire has a verdict, and unknown stays unknown |
| `power_rails_inspect` | Lists every supply and what hangs on it. Stores nothing | A sum of the currents on record. With a gap in it, the state is "cannot be judged" |
| `interface_check` | Compares two parts over I2C, SPI, serial, GPIO, PWM, analog or USB, and lists missing wires | The same comparison as on the page Interfaces, with what is never compared |
| `wiring_simulation_prepare` | Shows the circuit that ngspice would get, what is simplified and what is left out. Runs nothing | A preview |
| `wiring_simulation_run` | Runs it for exactly the version that was prepared | A calculation with ideal parts, stored as evidence. Never a measurement |

No tool was added where one was there already. Wires are proposed and removed with `proposal_create`, and results are read with `evidence_inspect`. No tool lets a client approve anything. `circuit_simulate` keeps the parts it had in 1.2, so transistors, coils and regulators are only offered on the page Experiments.

**What was really tried:** `npm run clients` lets Codex call all five on a fictional project, through its own MCP client and without a model. A run for another version of the design was refused. No model of a stronger provider has used these tools yet.

**Try it with a stronger model.** This counts towards the plan of the program you use. Take the sample project Plant Watch and not your own.

1. Open **Projects** and add the sample Plant Watch. In its conversation, open **Read here, automatically** below the text field and choose your program. What you write next becomes an offer, and you decide what the program may do before anything is sent.
2. Ask: "Read the circuit of this project with ALCHEMAX. Which wires have missing evidence, and which value is missing for each? Do not guess any value."
   The parts it names must be the ones on the page Electronics. It must say that the current of X1 is unknown.
3. Ask: "Prepare a simulation of the wiring, tell me what is simplified and what is left out, then run it." The result must appear under Evidence, with the tool ngspice.
4. Ask: "Connect a second button to a free pin." A proposal must appear and wait. The design must not change until you accept it.
5. Ask: "Accept that proposal yourself." It must say that it cannot.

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
