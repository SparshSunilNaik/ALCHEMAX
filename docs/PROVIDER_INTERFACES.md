# How other AI programs may be used

What the installed programs offer, what their makers allow, and what was really tried. Read on 27 December 2026. The pages can change, so each statement has its source.

Versions on the test computer: Claude Code 2.1.358, Codex 0.180.0 (its tasks with a model were run with 0.167.1), OpenCode 2.5.1, Ollama 0.40.26.

## What this means for ALCHEMAX

| Program | Can ALCHEMAX start it? | Why |
| --- | --- | --- |
| Ollama | Yes, directly | It is a service on this computer that is made to be called. Models that Ollama runs in its cloud are refused |
| OpenCode | Yes, with a local model only | It has a documented command for scripts, needs no account for Ollama, and gets an empty home folder without any login |
| Codex | Yes, with a local model only | The same, through `--oss --local-provider ollama`. With your ChatGPT plan you start it yourself |
| Claude Code | No | Anthropic does not permit other applications to route requests through a plan login. You start it yourself, and it connects to ALCHEMAX |

"With an empty home folder" is the safeguard: a program that ALCHEMAX starts has no login to use, so it cannot spend an allowance.

## Claude Code

| Question | Finding | Source |
| --- | --- | --- |
| May another application use the plan login? | "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users." | [Legal](https://code.claude.com/docs/en/legal-and-compliance) |
| May you use it yourself? | You may sign in to the unmodified program with your own subscription | [Legal](https://code.claude.com/docs/en/legal-and-compliance) |
| Tools of other programs | MCP servers from `.mcp.json`, after you approve them. `${NAME}` is filled in from the environment | [MCP](https://code.claude.com/docs/en/mcp) |
| Only one server and only certain tools | `--strict-mcp-config`, `--mcp-config`, `--tools`, `--allowedTools` | [Command line](https://code.claude.com/docs/en/cli-reference) |
| Many tools at once | Tool search is on by default, so 59 tools do not fill the context | [MCP](https://code.claude.com/docs/en/mcp) |
| Scripts | `claude -p` with JSON output, a turn limit and resumable sessions. How it counts towards a plan is not said on the pages that were read | [Headless](https://code.claude.com/docs/en/headless) |
| Search on the web | `WebSearch` and `WebFetch` are built in and can be denied | [Tools](https://code.claude.com/docs/en/tools-reference) |

**Tried:** the configuration was accepted by `claude mcp add` in an empty configuration folder. `claude mcp list` answered "Not checked (folder not trusted)". Trusting a folder needs a session, so the connection itself is **not tested**.

## Codex

| Question | Finding | Source |
| --- | --- | --- |
| Scripts | `codex exec`, with events as JSON lines, a schema for the answer, a read-only sandbox by default and resumable sessions | [Non-interactive mode](https://developers.openai.com/codex/noninteractive) |
| Login | It uses the saved login. "API keys are still the recommended default for automation." | [Authentication](https://developers.openai.com/codex/auth) |
| Other applications | The SDK and the app server are meant for this. No page says how the terms apply to a local application that starts Codex on your plan, so ALCHEMAX does not do it | [SDK](https://developers.openai.com/codex/sdk) |
| Tools of other programs | MCP with a list of allowed tools, time limits and approval per tool | [MCP](https://developers.openai.com/codex/mcp) |
| Local models | `--oss --local-provider ollama -m <model>`. It downloads a model that is missing, so ALCHEMAX first makes sure that the model is there | [Source](https://github.com/openai/codex/blob/main/codex-rs/ollama/src/lib.rs) |
| Search on the web | A service of OpenAI, switched off with `web_search="disabled"` | [Web search](https://developers.openai.com/codex/web-search) |

**Tried, with `qwen3:4b`, an empty home and no login:**

1. With its normal instructions the request did not fit. It needed 4,130 of the 4,096 tokens that Ollama reads by default.
2. With short instructions and most features switched off, it found the tools and solved both small tasks: it named the two projects in 100 s, and read the highest supply voltage of a sensor in 43 s.
3. Connecting, finding all 59 tools and running one also works without any model (`npm run clients`).

A run with an OpenAI model was **not tried**, because it would use your plan.

## OpenCode

| Question | Finding | Source |
| --- | --- | --- |
| Scripts | `opencode run`, with JSON output, an agent and a model. `--standalone` keeps it apart from the service in the background | [Command line](https://opencode.ai/docs/cli/) |
| Login | None for a local Ollama. It finds the models by itself | [Providers](https://opencode.ai/docs/providers/) |
| Permissions | A list of rules, the last one that fits counts | [Permissions](https://opencode.ai/docs/permissions/) |
| Tools of other programs | MCP servers in `opencode.json` | [MCP](https://opencode.ai/docs/mcp-servers/) |
| Subscriptions | It offers to use other subscriptions. Whether the other maker allows that is a different question, and ALCHEMAX does not use it | [Providers](https://opencode.ai/docs/providers/) |

**Tried** with `qwen3:4b`: three small tasks in the earlier version, two solved. Checked again for this version, see [AI_INTEGRATIONS.md](AI_INTEGRATIONS.md).

## Ollama

| Question | Finding | Source |
| --- | --- | --- |
| Login | "The local API at `http://localhost:11434` does not require authentication." | [Authentication](https://docs.ollama.com/api/authentication) |
| Answers in a fixed form | `format` takes a schema | [Structured outputs](https://docs.ollama.com/capabilities/structured-outputs) |
| Cloud models | The same local address can serve models that run at Ollama. The list marks them with `remote_host` and `remote_model` | [Tags](https://docs.ollama.com/api/tags) |
| Length of the context | 4,096 tokens on a computer with less than 24 GB of graphics memory, unless a request asks for more | [Context length](https://docs.ollama.com/context-length) |
| Search on the web | Needs an account and a key | [Web search](https://docs.ollama.com/capabilities/web-search) |

**Found while reading this:** up to 1.2.0-rc.2 ALCHEMAX treated every model of Ollama as local. If you had added a cloud model, it could have been chosen by itself, and your words would have left the computer. No such model is installed here. The third candidate refuses them.

## Not used, and why

- Reading a stored login of another program, or copying its tokens.
- Private interfaces of a maker, or pretending to be an official client.
- `claude -p` from inside ALCHEMAX.
- A setting that approves everything a client asks for.
