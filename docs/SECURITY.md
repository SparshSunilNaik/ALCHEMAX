# Security

ALCHEMAX runs on your computer for one person. It is not built to be a shared or public server.

## What it protects against

| Threat | Protection |
| --- | --- |
| Other computers on the network | The server listens on 127.0.0.1 only. No setting changes that |
| Another website in your browser | A session key in an `HttpOnly`, `SameSite=Strict` cookie, plus checks of `Origin`, `Sec-Fetch-Site` and a request marker |
| A hostile name that points to 127.0.0.1 | Requests with an unknown `Host` header are refused |
| Script inside a project, part or model answer | React escapes text, and the content policy allows no inline script, no `eval` and no outside address. Artifacts are always downloads |
| A project file from someone else | Size limits, schema validation, checksums and path checks. Its evidence is history only. Building is blocked until you trust the project |
| Paths that lead out of a project | Every path is resolved and checked, including symbolic links |
| Build tools | Programs start from a fixed list, without a shell, with limits on time and output |
| Logic tests, the Pico build and OpenSCAD | On macOS they run in a closed sandbox: everything is refused except system folders, their own folder and the program itself. No network, no other programs |
| An AI client that changes how a build runs | It cannot write build files such as `platformio.ini` or `CMakeLists.txt`. It can only propose them |
| A crafted build log | Lines are cut before they are searched, so a log cannot block the server |
| A backup from someone else | `npm run restore -- <backup> <folder> --untrusted` removes trust and AI permissions. Folder names from the database are checked |
| AI clients | A fixed list of tools, no shell tool, rate limits, permissions and a log. Everything they write is marked as an AI suggestion |
| Runaway requests | Limits on writes, jobs, windows and request size |
| Editing history | The database refuses changes to events, evidence and revisions |

## Hardware

ALCHEMAX has no code that flashes, erases or drives an output. The device list is read-only.

The serial monitor opens a port only when you ask, after a note about resets. The port is opened read-only, so ALCHEMAX cannot send anything. Opening a port can still restart a board, because the operating system raises the DTR line. AI clients have no tool for it.

## AI permissions

Under Intelligence you control what MCP clients may do.

| Permission | Default | Covers |
| --- | --- | --- |
| Read | always on | projects, parts, evidence |
| Suggest | on | proposals, calculations, files in the project folder |
| Run build tools | off | firmware builds, KiCad checks |

Text in projects and files is data. A model can still be misled by it, which is why its output is never treated as checked.

## Known limits

- Any program running under your user account can read `data/`, including `session-token`. ALCHEMAX does not protect you from your own account.
- Browsers send cookies to every port on the same address. Another web server that you run on 127.0.0.1 and open in the same browser could receive the session cookie. To replace the key: stop ALCHEMAX, delete `data/session-token`, start again.
- The link in the terminal contains the session key. Do not share or screenshot it.
- The sandbox exists on macOS only. Elsewhere, every compiler needs a trusted project.
- PlatformIO, Arduino CLI, ESP-IDF and KiCad run with your normal rights and may fetch packages.
- Deleting a project deletes its evidence. Event entries remain, with the project's name.
- `data/` is not encrypted.

## Review before 1.0

A second AI agent, which had not written the code, reviewed it against the threats above. It found nothing critical. It reported ten problems, and all ten are fixed. Each has a test in `test/security.test.ts` or beside the code it concerns.

| Problem | Severity |
| --- | --- |
| The build sandbox allowed everything it did not name | Medium, possibly high |
| An AI client could change build files that later run with your rights | Medium |
| A crafted linker message could block the server for hours | Medium |
| Going back to an old revision of an imported project brought its passed checks along | Medium |
| A restored backup was trusted completely | Low |
| A serial port was chosen by its position in a list | Low |
| A leftover background program could hold a job slot | Low |
| KiCad opened files from untrusted projects | Low |
| The trust prompt did not show build files, and hidden folders depended on spelling | Low |
| Without a sandbox, one compiler accepted untrusted projects | Low |

**No person has audited ALCHEMAX.** This review, like the program, was made by AI. The sandbox was tested with harmless attempts to read, write, connect and signal. Nobody tried to break out of it with real attack code.

Ollama is a separate program with its own network setting. If it listens on more than 127.0.0.1, others on your network can use your models. ALCHEMAX does not change that.

## Checks

```
npm audit
npm run scan
node scripts/scan-public.ts --history
```

The scan looks for keys, email addresses, home folder paths and device identifiers in every tracked file. With `--history` it reads all commits too.

## Reporting a problem

Use the repository's private security advisory form on GitHub, if it is enabled. Do not put secrets into a public issue.
