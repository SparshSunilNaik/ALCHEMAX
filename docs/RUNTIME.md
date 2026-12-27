# What ALCHEMAX needs to run

**Node.js 26**, the long-term version since 28 October 2026. Node.js 25 also works, but it gets no more updates since June 2026. Node.js 24 does not work.

## Why not Node.js 24

ALCHEMAX reads documents from the web, solves circuits and builds cases in a closed process. That process can read the program and nothing else, write nothing, start nothing and reach no network. A datasheet from a stranger can therefore not send anything home, even if it finds a fault in the reader.

The lock is Node's own permission model, `--permission`. It covers the network [only since version 25](https://nodejs.org/docs/latest-v26.x/api/cli.html#--allow-net). The same small program was tried under both versions on 27 December 2026:

| Version | A connection from inside the closed process |
| --- | --- |
| 24.24.0 | Goes through |
| 26.15.1 | Blocked, `ERR_ACCESS_DENIED` |

Everything else runs under 24. Of 1,723 unit tests, 1,684 passed and 39 failed, and each of the 39 uses the closed process. ALCHEMAX refuses that work there instead of doing it unprotected, and `npm start` says so at once. A second lock only for 24 would have to be built differently for each operating system, and nobody could promise that it is as tight.

A test tries to connect, to write and to start a program from inside the lock, so a later version of Node that changes this is noticed.

Node calls the network part "active development". It has done its work in every version tried here, and the test above watches it.

## Other parts

| Part | Version | Needed |
| --- | --- | --- |
| Browser | A current Chrome, Edge, Firefox or Safari | Yes |
| Ollama with a chat model | Tried with qwen3:4b | No. Without it, fixed rules read what you write |
| KiCad, OpenSCAD, compilers | See Settings, which says what it has found | No |

Tried on macOS with Apple silicon only. Windows and Linux are untested.
