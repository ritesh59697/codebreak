// Deploy CodebreakLedger from the desk account.
// The PQC precompile addresses come from @qorechain/evm and are checked against
// the chain's live active_static_precompiles list before deploying.
import fs from "node:fs";
import path from "node:path";
import { PRECOMPILE_ADDRESSES } from "@qorechain/evm";
import { account, NET } from "../lib/chain.mjs";
import { ensureWindow, wallet, pub, DEPLOYMENT_FILE } from "../lib/ledger.mjs";

const artifact = JSON.parse(fs.readFileSync(new URL("../../contracts/out/CodebreakLedger.sol/CodebreakLedger.json", import.meta.url), "utf8"));
const params = await (await fetch(`${NET.rest}/cosmos/evm/vm/v1/params`)).json();
const active = (params.params.active_static_precompiles ?? []).map((a) => a.toLowerCase());
const verify = PRECOMPILE_ADDRESSES.pqcVerify.toLowerCase();
const keys = PRECOMPILE_ADDRESSES.pqcKeyStatus.toLowerCase();
for (const [n, a] of [["pqcVerify", verify], ["pqcKeyStatus", keys]]) {
  if (!active.includes(a)) throw new Error(`${n} (${a}) is not in active_static_precompiles on ${NET.chainId}`);
}

const desk = await account("desk");
await ensureWindow(desk, 1);
const w = wallet(desk);
const hash = await w.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object, args: [verify, keys] });
const r = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
if (r.status !== "success" || !r.contractAddress) throw new Error(`deploy failed: ${hash}`);
fs.mkdirSync(path.dirname(DEPLOYMENT_FILE), { recursive: true });
const out = { network: NET.chainId, evmChainId: NET.evmChainId, ledger: r.contractAddress, deployTx: hash, fromBlock: r.blockNumber.toString(), pqcVerify: verify, pqcKeyStatus: keys, deployedAt: new Date().toISOString() };
fs.writeFileSync(DEPLOYMENT_FILE, JSON.stringify(out, null, 2) + "\n");
console.log(out);
