# What each provider can do

Made from `src/core/capabilities.ts` with `npm run matrix`. Please change that file and not this page.

"tried" was really run. "read" is what the maker writes, and nobody tried it for this version. Without a word it is so because ALCHEMAX is built that way. Nothing is concluded from the name of a model.

| Ability | Fixed rules | Local model | Claude Code | Codex | OpenCode |
| --- | --- | --- | --- | --- | --- |
| Plain language | partly, tried | partly, tried | yes, read | yes, read | partly, tried |
| Conversation | partly, tried | partly, tried | yes, read | yes, read | yes, read |
| Fixed form | yes | yes, tried | yes, read | yes, read | no |
| Tools | yes | partly, tried | yes, read | yes, tried | partly, tried |
| Live progress | yes | no | partly | partly | yes, tried |
| Continuing | yes | no | yes, read | yes, read | yes, read |
| Stopping | yes | yes, tried | no | no | yes |
| Web search | partly | no | yes, read | yes, read | partly, read |
| Files | no | no | yes, read | yes, read | yes, read |
| Offline | yes | yes, tried | no, read | partly, tried | yes, tried |
| Usage | yes | yes, tried | partly, read | partly, read | partly, tried |
| Limits | yes | yes | yes, read | yes, read | yes, tried |

## Fixed rules

Reads sentences with rules and works everything out from your records. The same words and the same project give the same answer.

Part of ALCHEMAX. Everything stays on this computer. Costs nothing. Room for text: No limit that matters.

| Ability | What that means | Known from |
| --- | --- | --- |
| Plain language | partly. Common wishes and questions in English. Long messages and unusual words often go wrong | Tried |
| Conversation | partly. "It", "the second one" and short corrections | Tried |
| Fixed form | yes. Its result is a form | Built that way |
| Tools | yes. Plans from a fixed list of tools | Built that way |
| Live progress | yes. Every step is shown when it happens | Built that way |
| Continuing | yes. The conversation is kept | Built that way |
| Stopping | yes. At any step | Built that way |
| Web search | partly. Product lists of makers and pages of parts, no search of the whole web | Built that way |
| Files | no. Only the records of the project | Built that way |
| Offline | yes. Except for looking up parts | Built that way |
| Usage | yes. It costs nothing | Built that way |
| Limits | yes. It can prepare changes and never decide | Built that way |

## Local model

A language model that Ollama runs on this computer. It helps when the rules are not sure.

ALCHEMAX asks it directly. Everything stays on this computer. Costs nothing. Room for text: ALCHEMAX asks for 8,192 tokens and sends less.

| Ability | What that means | Known from |
| --- | --- | --- |
| Plain language | partly. Better than rules with unusual words, and still often wrong with a small model | Tried |
| Conversation | partly. It is told what was said before, in a few words | Tried |
| Fixed form | yes. Checked after every answer. An answer beside the form is thrown away | Tried |
| Tools | partly. One step at a time from a short list. See the results for each model | Tried |
| Live progress | no. ALCHEMAX waits for the whole form, because half a form cannot be checked | Built that way |
| Continuing | no. Every request stands alone. ALCHEMAX keeps the thread | Built that way |
| Stopping | yes. It stops at once | Tried |
| Web search | no. It has no access to the web | Built that way |
| Files | no. It sees only what a request contains | Built that way |
| Offline | yes. It runs on this computer | Tried |
| Usage | yes. Tokens and time are counted | Tried |
| Limits | yes. It returns a form and can start nothing | Built that way |

## Claude Code

The program of Anthropic. You start it with a task that ALCHEMAX has prepared.

You start it, and it connects to ALCHEMAX. What it reads goes to its maker. Uses the allowance of your plan. Room for text: Large. ALCHEMAX still sends only what a task needs.

| Ability | What that means | Known from |
| --- | --- | --- |
| Plain language | yes. Built around a large language model | [Its maker says so, not tried](https://code.claude.com/docs/en/overview) |
| Conversation | yes. Sessions with many turns | [Its maker says so, not tried](https://code.claude.com/docs/en/overview) |
| Fixed form | yes. With a schema, in its mode for scripts | [Its maker says so, not tried](https://code.claude.com/docs/en/headless) |
| Tools | yes. Through MCP | [Its maker says so, not tried](https://code.claude.com/docs/en/mcp) |
| Live progress | partly. You see each ALCHEMAX tool it calls, and nothing else of its work | Built that way |
| Continuing | yes. In your terminal | [Its maker says so, not tried](https://code.claude.com/docs/en/cli-reference) |
| Stopping | no. You start it and you stop it. ALCHEMAX can only close the task, and then its tools refuse | Built that way |
| Web search | yes. Search and fetch are built in. The prepared task switches them on only if you allow it | [Its maker says so, not tried](https://code.claude.com/docs/en/tools-reference) |
| Files | yes. The prepared task switches this off | [Its maker says so, not tried](https://code.claude.com/docs/en/tools-reference) |
| Offline | no. It needs the service of Anthropic | [Its maker says so, not tried](https://code.claude.com/docs/en/overview) |
| Usage | partly. In your terminal. ALCHEMAX counts only the tool calls | [Its maker says so, not tried](https://code.claude.com/docs/en/costs) |
| Limits | yes. Allowed tools and one single server | [Its maker says so, not tried](https://code.claude.com/docs/en/cli-reference) |

- **It connects: not shown** (version 2.1.358, 2026-12-27). Not tried. The configuration was accepted, and the connection needs a session of yours.

## Codex

The program of OpenAI. You start it with a task that ALCHEMAX has prepared.

You start it, and it connects to ALCHEMAX. What it reads goes to its maker. Uses the allowance of your plan. Room for text: Large with a model of OpenAI, 4,096 tokens with the usual settings of Ollama.

| Ability | What that means | Known from |
| --- | --- | --- |
| Plain language | yes. Built around a large language model | [Its maker says so, not tried](https://developers.openai.com/codex/) |
| Conversation | yes. Sessions with many turns | [Its maker says so, not tried](https://developers.openai.com/codex/) |
| Fixed form | yes. With a schema, in its mode for scripts | [Its maker says so, not tried](https://developers.openai.com/codex/noninteractive) |
| Tools | yes. It finds and calls the tools. With a small local model it solved two small tasks | Tried |
| Live progress | partly. You see each ALCHEMAX tool it calls, and nothing else of its work | Built that way |
| Continuing | yes. In your terminal | [Its maker says so, not tried](https://developers.openai.com/codex/noninteractive) |
| Stopping | no. You start it and you stop it. ALCHEMAX can only close the task, and then its tools refuse | Built that way |
| Web search | yes. A service of OpenAI. The prepared task switches it on only if you allow it | [Its maker says so, not tried](https://developers.openai.com/codex/web-search) |
| Files | yes. The prepared task keeps it to reading | [Its maker says so, not tried](https://developers.openai.com/codex/) |
| Offline | partly. Only with a local model | Tried |
| Usage | partly. In your terminal. ALCHEMAX counts only the tool calls | [Its maker says so, not tried](https://developers.openai.com/codex/noninteractive) |
| Limits | yes. Allowed tools and a sandbox | [Its maker says so, not tried](https://developers.openai.com/codex/mcp) |

- **It runs a tool: worked** (version 0.180.0, 2026-12-29). It found all 90 tools and ran six of them, without a model.
- **Its model chooses a tool: worked** (version 0.167.1, 2026-12-27). With qwen3:4b on this kind of computer it solved 2 of 2 small tasks, in 100 and 43 seconds. As a task from ALCHEMAX the same small model read it and gave no result, twice. No model of OpenAI was asked.

## OpenCode

An open program that works with many models. ALCHEMAX prepares it for your local model.

You start it, and it connects to ALCHEMAX. ALCHEMAX starts it for one task. Where the words go depends on the model you gave it. So does the cost. Room for text: With the usual settings of Ollama 4,096 tokens, which the descriptions of all tools do not fit.

| Ability | What that means | Known from |
| --- | --- | --- |
| Plain language | partly. As good as the model you give it | Tried |
| Conversation | yes. Sessions with many turns | [Its maker says so, not tried](https://opencode.ai/docs/cli/) |
| Fixed form | no. ALCHEMAX gets text and the tool calls | Built that way |
| Tools | partly. With a small local model it solves small tasks when it gets few tools | Tried |
| Live progress | yes. Steps and tool calls while it works | Tried |
| Continuing | yes. In your terminal. ALCHEMAX does not use it | [Its maker says so, not tried](https://opencode.ai/docs/cli/) |
| Stopping | yes. ALCHEMAX ends what it has started itself | Built that way |
| Web search | partly. With permission. The prepared task switches it off | [Its maker says so, not tried](https://opencode.ai/docs/permissions/) |
| Files | yes. The prepared task switches this off | [Its maker says so, not tried](https://opencode.ai/docs/permissions/) |
| Offline | yes. With a local model | Tried |
| Usage | partly. Tokens are reported at the end | Tried |
| Limits | yes. Everything is refused except the tools that are named | Tried |

- **Its model chooses a tool: worked** (version 2.5.1, 2026-12-27). With qwen3:4b it solved 2 of 3 small tasks. As a task from ALCHEMAX it finished 2 of 3, in two and a half to three and a half minutes, and the other one ran out of time.
