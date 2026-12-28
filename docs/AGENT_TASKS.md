# Handing a task to another AI program

You describe what you want to know or change. A program with its own model does the work. ALCHEMAX gives it the facts and the tools, checks everything it does, and shows you each step. You decide about every change.

## In five steps

1. Open **Intelligence** and choose **Hand over a task**.
2. Write what it should do, choose the program, and choose what it may do besides reading this project.
3. Look at **what it reads first**. Nothing has left your computer up to here.
4. **Prepare the task**, then paste the line into a terminal. The program starts with the task. The local model has nothing to paste, and it and OpenCode with a local model start with **Start it here**.
5. Watch the steps, answer its questions, and decide about its proposals.

![A task that has read the project, calculated, made one proposal and now asks a question](images/task.png)

In this picture a test program plays the part of Codex, on a sample project.

## What is prepared

A folder of its own, outside of ALCHEMAX, that only your user can read. It holds a start file, the settings for this one task and a code. The folder is deleted when the task is over. The code is in none of the commands, because other programs can read those.

| Program | How it is held back |
| --- | --- |
| Claude Code | Restricted mode, only the ALCHEMAX server, no built-in tools. With "Look up parts" also its web search |
| Codex | Read-only sandbox, no shell tool, web search off. With "Look up parts" it is on. Servers from your own Codex settings are still loaded |
| OpenCode | A local model, everything refused except five tools |

ALCHEMAX never starts Claude Code or Codex. They would use your plan, and that is your decision each time.

## The local model as a worker

Choose **Local model** and nothing leaves this computer. A small model cannot handle fifty tools, so ALCHEMAX leads it: it names one step from a short list, ALCHEMAX checks and runs that step, and shows it a short result. It can search the library, read a part, add up the power, run the checks, see what is open, compare a replacement and propose it. It can pick only references of your project and parts that a search has really found, it has to compare before it proposes, and a part can only be replaced by the same kind of part.

These limits came from watching it fail. In trials on a made-up project `qwen3:4b` invented part numbers, said that no smaller display exists after one search with too many words, and proposed a display in place of a resistor. The first two are caught now, and the third is refused. What it writes at the end is still only its own words. Read the results of the tools beside it.

## What a task can reach

- One project. Other projects, the notebook and the places and prices of your parts stay closed.
- The tools of the task. Since 1.8 they include the tools of the workbenches that only look or work something out, and with "propose changes" the ones that hand in a proposal for mechanics, the bench, firmware, fabrication and the whole plan. [The list](AGENT_ENGINEERING.md) Changes go through proposals only. Nothing in the list can accept a proposal, tick a check, confirm a reading, run a build or use hardware.
- With "Look up parts": quotes from documents, handed in with their address. They count as not checked until ALCHEMAX has seen the words in the source, and as no specification until you approve the value. [More](RESEARCH_PROVIDERS.md)
- Its limits: tool calls, minutes, searches, proposals, stored results and the amount of text. A refused call counts too.

A program that was closed can come back with the same line until the time is used up. What it has used stays used.

## States

| State | Meaning |
| --- | --- |
| Waiting to be started | Prepared. Nobody has connected |
| Working | A program has connected with the code. "Connected now" is only shown while it really is |
| Waiting for your answer | It has asked something. The clock stands still |
| Paused, stopped | By you. Tools refuse from that moment. OpenCode started by ALCHEMAX cannot wait, so a pause ends its task |
| Finished, failed | It says so itself, or it ended |
| Ran out of time, interrupted | The time was used up, or ALCHEMAX was closed while it worked |

A task that is over never starts again.

## What it cannot promise

- A code decides who may work on a task. The name that a program gives itself is only a claim, and a different name is noted in the steps.
- Stopping a task closes its tools at once. A program that you started yourself keeps running until you close it.
- Keys, addresses and personal folders are taken out by patterns before anything is read. That cannot find every secret, so keep secrets out of projects.
