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
| Logic tests | On macOS: no network, no writing outside their folder, no reading of your home folder |
| AI clients | A fixed list of tools, no shell tool, rate limits, permissions and a log. Everything they write is marked as an AI suggestion |
| Runaway requests | Limits on writes, jobs, windows and request size |
| Editing history | The database refuses changes to events, evidence and revisions |

## Hardware

ALCHEMAX has no code that flashes, erases, opens a serial port or drives an output. The device list is read-only.

## AI permissions

Under Settings you control what MCP clients may do.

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
- Logic tests are sandboxed on macOS only.
- PlatformIO, Arduino CLI and ESP-IDF run with your normal rights and may fetch packages.
- Deleting a project deletes its evidence. Event entries remain, with the project's name.
- `data/` is not encrypted.

## Checks

```
npm audit
npm run scan
node scripts/scan-public.ts --history
```

The scan looks for keys, email addresses, home folder paths and device identifiers in every tracked file. With `--history` it reads all commits too.

## Reporting a problem

Use the repository's private security advisory form on GitHub, if it is enabled. Do not put secrets into a public issue.
