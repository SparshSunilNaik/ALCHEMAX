# Using Claude Code, Codex, OpenCode and Ollama with ALCHEMAX

You need none of them. Fixed rules read what you write, and all calculations work without a model. A model helps when a sentence is unusual, or when a larger question should be worked on.

## Which one for what

| You want | Take | What leaves this computer | What it costs |
| --- | --- | --- | --- |
| Quick changes, power, checks, undo | Fixed rules, already there | Nothing | Nothing |
| Unusual sentences understood better | Ollama with a small model | Nothing | Nothing |
| A small, clear task on one project | Ollama as a worker | Nothing | Nothing. About a minute for each task |
| A larger question with research and proposals | Claude Code or Codex | What the task may read goes to the maker of the program | It counts towards your plan with that maker |
| The same with a model on this computer | OpenCode with Ollama | Nothing | Nothing. Small models often do not finish |

## Ollama

1. Start Ollama. ALCHEMAX uses a chat model that you already have and downloads none.
2. Open **Intelligence** and press **Try it**. Four sentences with a known meaning show what the model is worth.
3. In the conversation, choose who reads: automatic, fixed rules, or a named model. The choice can count for one conversation or for all.

## Hand over one task

This is the best way to use Claude Code, Codex and OpenCode. The program sees one project, a few tools and a time limit.

1. **Intelligence**, then **Hand over a task**.
2. Write the task, choose the program and what it may do.
3. Read **what it reads first**. Then **Prepare the task**.
4. Paste the line into a terminal. ALCHEMAX does not start Claude Code or Codex for you.
5. Watch the steps, answer questions, and decide about proposals with the buttons.

## Connect a program for free use

Start `claude`, `codex` or `opencode` inside the ALCHEMAX folder. The settings for the server are in the repository, and each program asks before it uses them. It can then read all projects and make proposals, so a task is the narrower choice. Under **Intelligence** you can switch off suggestions and build tools.

## Check it yourself with Claude Code

This uses a little of your plan, which is why it was not done for you. It takes about five minutes.

1. Make a project to play with: **Projects**, then copy a design. Leave your real one alone.
2. Hand over this task to Claude Code: "Add up the power on every rail and propose one improvement."
3. Paste the line into a terminal.
4. The task must change from "Waiting to be started" to "Working", and each step must appear with its tool.
5. One proposal must wait for you. The design must be unchanged until you accept it.
6. Reject the proposal, or accept it and press **Undo**.
7. Hand over a second task, press **Stop** while it works, and ask the program to go on. ALCHEMAX must refuse.

If step 4 does not happen, type `/mcp` in Claude Code. The server `alchemax` must be shown as connected.

## Rules that hold for all of them

- Nothing they write changes a design. They propose, and you decide.
- What they say about a part is a claim. It becomes a specification only when ALCHEMAX has seen the words in the source and you approve the value.
- Ratings, sums and simulations come from ALCHEMAX and its sources, never from a model.
- A program is shown as connected only while it is.

More: [trying one yourself, with 24 questions](PROVIDER_CHECK.md), [what each program can do](PROVIDER_MATRIX.md), [handing over a task](AGENT_TASKS.md), [setting up](AI_INTEGRATIONS.md), [all tools](TOOLS.md).
