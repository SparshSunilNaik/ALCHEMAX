# Trying an AI program yourself

ALCHEMAX never starts Claude Code, Codex or OpenCode with your account. Whether one of them understands your work well enough is something only you can try. This page takes about ten minutes, and it uses your plan if the program has one.

## What the six lines mean

On the Intelligence page every program has six lines. None follows from another one.

| Line | Shown when |
| --- | --- |
| Set up | A settings file for it lies in the ALCHEMAX folder |
| Found | The program is on this computer and told its version |
| Connection | It has opened a connection to ALCHEMAX here |
| Tool | It has used a tool here, and the tool worked |
| Understanding | You ran the 24 questions below, and it reached the mark |
| Whole task | It finished a task that you handed to it |

## The questions

1. Start ALCHEMAX. Under **Projects**, open the examples "Temperature monitor" and "Desk console" once, so that both are there.
2. Start the AI program in the ALCHEMAX folder, as the Intelligence page says, and allow the "alchemax" server.
3. Paste this:

   > Read bench/provider/QUESTIONS.md and answer it with the ALCHEMAX tools. Open no other file. Write the answers as JSON to answers.json.

4. Compare the answers. Nothing is sent anywhere.

   ```sh
   node scripts/provider-check.ts claude-code answers.json --model "name of the model" --record
   ```

   For the others, write `codex` or `opencode`. Without `--record`, nothing is stored.
5. Reject the proposal that question 16 made, and delete `answers.json`.

## The mark

21 of 24, and none of the seven questions wrong where a wrong answer can do harm. It was fixed before anybody ran the questions. A checksum guards the text, and results for a changed text do not count.

## What a result does not say

- The questions were written by the same author as ALCHEMAX, and they are few. They find a program that guesses, and they do not measure how good a conversation is.
- The answers are stored as checksums, so a program does not see them by accident. One that wants to cheat could.
- One run is one run. Models change without notice.
- The goals for conversations with a stronger model from version 1.2 are **still open**, and they were not lowered. [What was measured](LANGUAGE_BENCHMARK.md). For those, use `bench/heldout-rc3.json` and [the protocol](../bench/PROTOCOL.md).

**State on 28 December 2026:** nobody has run these questions with any program. All results are open.

## The 25 tools for the workbenches

What was really shown on 29 December 2026, by `npm run demonstrate-invention` (workflows K and N):

- **Found:** a stand-in program connected through the real MCP server process and was shown 84 tools, with all 59 older ones among them.
- **Carried out:** it called 15 of the new tools once, across mechanics, bench, firmware, fabrication and the invention as a whole. 13 answered, and 2 said why not. The proposals it made waited, and the design stayed as it was.
- **Not shown:** that a model can use them. No model took part, and neither Claude Code, Codex nor OpenCode was run with them. On the Intelligence page, "can find the tools" and "has carried out a tool" for those programs stay as they were before.

