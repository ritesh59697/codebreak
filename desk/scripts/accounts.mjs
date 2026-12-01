// node scripts/accounts.mjs init|status|register <name>|fund <from> <to> <QOR>|window <name>
import { account, balance, registerKeys, send, openWindow, windowStatus, NET } from "../lib/chain.mjs";
import { fetchPqcStatus } from "@qorechain/sdk";
import { fetchKemKey } from "@qorechain/qoreseal/network";
import fs from "node:fs";

export const ROLES = ["desk", "pi-rao", "pi-mensah", "dsmb"];
const [cmd, ...a] = process.argv.slice(2);
const qor = (u) => (Number(u) / 1e6).toFixed(3);

if (cmd === "init") {
  for (const n of ROLES) { const acc = await account(n, { create: true }); console.log(n.padEnd(10), acc.cosmos, acc.evm); }
} else if (cmd === "status") {
  for (const n of ROLES) {
    const acc = await account(n);
    const pq = await fetchPqcStatus({ rest: NET.rest, address: acc.cosmos });
    const kem = await fetchKemKey({ rest: NET.rest, address: acc.cosmos });
    const w = await windowStatus(acc).catch(() => ({}));
    console.log(n.padEnd(10), acc.cosmos, qor(await balance(acc.cosmos)).padStart(9), "QOR  ML-DSA:", pq.registered ? "yes" : "no", " ML-KEM:", kem.registered ? "yes" : "no", " window:", w.found ? `${w.live ? "live" : "dead"} ${w.remainingTxs} tx` : "none");
  }
} else if (cmd === "register") {
  const acc = await account(a[0]);
  const r = await registerKeys(acc);
  fs.mkdirSync(new URL("../cards/", import.meta.url), { recursive: true });
  fs.writeFileSync(new URL(`../cards/${acc.name}.json`, import.meta.url), JSON.stringify(r.card, null, 2));
  console.log(acc.name, "registered", r.pqTx ?? "(pq already)", r.kemTx ?? "(kem already)");
} else if (cmd === "fund") {
  const from = await account(a[0]); const to = await account(a[1]);
  console.log(await send(from, to.cosmos, Math.round(Number(a[2]) * 1e6)));
} else if (cmd === "window") {
  console.log(await openWindow(await account(a[0]), { maxTxs: BigInt(a[1] ?? 10) }));
} else {
  console.log("init | status | register <name> | fund <from> <to> <QOR> | window <name> [txs]");
}
