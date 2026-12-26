# AI integrations

ALCHEMAX works without any model. AI can read projects and make suggestions, and you decide.

## What was tested

"It works with AI" can mean five different things, so they are listed one by one.

| Level | Claude Code | Codex 0.167.1 | OpenCode 2.5.1 | Ollama 0.40.25, `qwen3:4b` |
| --- | --- | --- | --- | --- |
| 1. A configuration is in this repository | Yes | Yes | Yes | Built in |
| 2. The client finds the tools | Not tested | Yes, 39 | It connects. It does not show how many it found | Through a script |
| 3. A tool runs over the protocol | Script only | Script only | Script only | Yes |
| 4. A model chooses and calls a tool | Not tested | Not tested | **Failed** | Yes |
| 5. A model finishes a small task | Not tested | Not tested | **Failed** | Yes, 3 of 3 |

Claude Code would have needed a nested session, and a question to Codex could have been billed, so neither was asked anything. Level 3 was tested with a scripted client that starts the real server as a separate program. The OpenCode task was tried with 0.9 and not repeated. If `opencode mcp list` says that no server is configured, ask again a few seconds later: the first answer comes before the server has started.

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
- **OpenCode 2** reads `opencode.json`. It is set to `ollama/qwen3:4b`, so nothing is billed, but that model was not able to use the tools in the test. Change `model` to use another one. OpenCode 1 uses a different format. Servers from your global OpenCode configuration start as well.

For another client, use this command with the full path to your copy:

```
node /path/to/ALCHEMAX/src/mcp/server.ts
```

A relative path works only when the client starts the server in the ALCHEMAX folder. To use another data folder, set `ALCHEMAX_DATA`.

## Tools

39 tools in these groups: projects, requirements, components, power budget, pins and wiring, validation, evidence, firmware, KiCad, enclosure, simulation, test plan, measurements, artifacts, revisions, proposals and assembly. The 33 tools from 0.9 kept their names and inputs. `src/mcp/tools.ts` is the complete list.

- There is no tool for shell commands, flashing, deleting projects or changing permissions.
- A measurement from an AI client is a note until you confirm it.
- An AI client cannot pass a check, finish an assembly step, close a stage or decide a proposal.
- It cannot write files that steer a build, such as `platformio.ini`. It can propose them.
- The preferred way to change a design is `proposal_create`. You see each change before it happens and decide one by one.
- Each call is recorded under Intelligence with the client's name and result.

## Local model

Under Intelligence you can ask a question or have the model suggest what is missing. ALCHEMAX talks only to Ollama on this computer and never downloads a model. Another port can be set with `ALCHEMAX_OLLAMA_PORT`.

Small models make mistakes. During the test, `qwen3:4b` proposed a temperature sensor for the processor, although the Raspberry Pi already reports its own temperature. Read each suggestion before you accept it.
