# Other agent systems

No adapter for another agent system ships with this version, and none is simulated. ALCHEMAX does not depend on any. This page describes the place where one can be added.

## Two ways in

1. **MCP.** A system that can use MCP can connect today, with the same permissions and limits as other AI clients. See [AI_INTEGRATIONS.md](AI_INTEGRATIONS.md).
2. **An adapter.** `src/server/harness.ts` defines a small interface:

```ts
interface HarnessAdapter {
  id: string; name: string;
  probe(signal: AbortSignal): Promise<{ ok: boolean; detail: string }>;
  notify?(event: LabEvent): void | Promise<void>;
}
```

`probe` reports whether the other system is there. `notify` receives stored events. Pass a `Harnesses` object with your adapter to `startApp` in `scripts/start.ts`.

## Rules for adapters

- `probe` has 1.5 seconds. It must not start, configure or change the other system.
- An adapter that is slow, absent or broken is shown as offline. It cannot stop ALCHEMAX.
- An adapter gets no write access. To change a project it uses the MCP tools.

Tests cover adapters that are ready, refusing, too slow and crashing.

## Possible uses

| System | What it could do |
| --- | --- |
| Universal Brain | Keep lessons and decisions from finished projects |
| ORACLE | Research parts and documents |
| GENESIS | Turn an accepted design into a software plan |
| ATLAS | Show projects in a wider overview |
| AEGIS | Review permissions and the call log |
| HIVE | Divide larger design work |
| FORGE | Build and test firmware elsewhere |

These are ideas based on names and the original brief. None of the systems was examined.
