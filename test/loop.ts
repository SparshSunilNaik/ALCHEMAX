// Helper of recovery.test.ts: decides and undoes without a pause until it is killed. It works only on the folder it is given.
import { Engine } from '../src/server/engine.ts';
const [dir, id] = process.argv.slice(2) as [string, string]; const e = new Engine(dir);
for (;;) {
  if (!e.store.project(id).doc.parts.some((p) => p.ref === 'FAN1' && p.status !== 'rejected')) { e.store.undo(id, e.store.project(id).version); }
  const open = e.store.proposals(id, true)[0]; const pid = open?.id ?? ((await e.proposeChange(id, { do: 'remove', refs: ['FAN1'] })).result as { proposalId: string }).proposalId; const pr = e.store.proposal(id, pid);
  e.store.decideProposal(id, pid, e.store.project(id).version, pr.items.filter((i) => !pr.decisions[i.id]).map((i) => i.id), []); process.stdout.write('done\n');
}
