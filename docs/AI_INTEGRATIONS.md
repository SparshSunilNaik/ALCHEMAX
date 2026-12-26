# AI integrations

ALCHEMAX works without any model. AI can read projects and make suggestions, and you decide.

## Tested

| Client | What was tested | Result |
| --- | --- | --- |
| MCP over stdio | Real client and server processes, beside a running app | Works: 33 tools, permissions, limits, log |
| Codex 0.167.1 | Tool discovery with the project configuration, in a trusted folder | 33 tools found. No model was asked, because that could be billed |
| OpenCode 2.5.1 | Connection and tool discovery with the project configuration | 33 tools found. **The task given to `qwen3:4b` failed**: it called no tool before the time limit |
| Ollama 0.40.25, `qwen3:4b` | One question, and one request for suggestions on the Cyberdeck | Both worked. Six suggestions arrived, all marked as AI suggestions |
| `qwen3:4b` with five of the MCP tools, without a client | The same task, directly through Ollama | **Failed.** It wrote about the tools and called none |
| Claude Code | Only the configuration file | **Not tested.** It would have needed a nested session |

Finding the tools does not prove that a model uses them. **So far, no language model has completed a task through ALCHEMAX's tools.** The tools themselves were tested with a scripted client.

In OpenCode, `qwen3:4b` used thousands of tokens on thinking, first for a session title and then for the task. The three attempts took up to four minutes. For real work, expect to need a larger model.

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

33 tools in these groups: projects, requirements, components, power budget, pins and wiring, validation, evidence, firmware, KiCad, enclosure, simulation, test plan, measurements, artifacts and revisions. `src/mcp/tools.ts` is the complete list.

- There is no tool for shell commands, flashing, deleting projects or changing permissions.
- A measurement from an AI client is a note until you confirm it.
- An AI client cannot pass a check in the test plan.
- Each call is recorded under Intelligence with the client's name and result.

## Local model

Under Intelligence you can ask a question or have the model suggest what is missing. ALCHEMAX talks only to Ollama on this computer and never downloads a model. Another port can be set with `ALCHEMAX_OLLAMA_PORT`.

Small models make mistakes. During the test, `qwen3:4b` proposed a temperature sensor for the processor, although the Raspberry Pi already reports its own temperature. Read each suggestion before you accept it.
