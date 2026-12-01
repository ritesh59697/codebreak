// CodebreakLedger on the QoreChain EVM: reads, desk writes, window upkeep.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, defineChain, http, parseAbi, parseAbiItem, toHex, hexToBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { NET, openWindow, windowStatus, waitFor } from "./chain.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DEPLOYMENT_FILE = path.join(ROOT, "deployments", `${NET.name}.json`);

export function deployment() {
  if (process.env.CODEBREAK_LEDGER) return { ledger: process.env.CODEBREAK_LEDGER, fromBlock: process.env.CODEBREAK_FROM_BLOCK ?? "0" };
  return JSON.parse(fs.readFileSync(DEPLOYMENT_FILE, "utf8"));
}

export const chain = defineChain({
  id: NET.evmChainId,
  name: `QoreChain ${NET.chainId}`,
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [NET.evmRpc] } },
});

export const pub = createPublicClient({ chain, transport: http(NET.evmRpc) });

export const ABI = parseAbi([
  "function trials(bytes32) view returns (address sponsor, address desk, uint32 subjects, uint32 broken, bool locked, string name)",
  "function envelopeHash(bytes32, uint32) view returns (bytes32)",
  "function investigatorSite(bytes32, address) view returns (uint16)",
  "function breaks(bytes32, uint32) view returns (address investigator, uint64 at, bytes32 resealedHash, string reason)",
  "function nonces(address) view returns (uint256)",
  "function breakMessage(bytes32 trial, uint32 subject, address investigator, string reason, uint256 nonce) view returns (bytes)",
  "function createTrial(bytes32 trial, string name, address desk)",
  "function enrolInvestigator(bytes32 trial, address investigator, uint16 site, string label)",
  "function postEnvelopes(bytes32 trial, uint32[] subjects, bytes[] envelopes)",
  "function lock(bytes32 trial)",
  "function breakCode(bytes32 trial, uint32 subject, address investigator, string reason, bytes signature, bytes resealed)",
  "error NotSponsor()", "error NotDesk()", "error TrialExists()", "error NoTrial()", "error Locked()", "error NotLocked()",
  "error EnvelopeExists(uint32 subject)", "error LengthMismatch()", "error EmptyEnvelope()", "error NoEnvelope()",
  "error NotInvestigator()", "error OtherSite()", "error BadSite()", "error AlreadyBroken()", "error NoPqKey()", "error PossessionNotProven()", "error BadSignature()",
]);

export const EV_SEALED = parseAbiItem("event EnvelopeSealed(bytes32 indexed trial, uint32 indexed subject, bytes32 envelopeHash, bytes envelope)");
export const EV_BROKEN = parseAbiItem("event CodeBroken(bytes32 indexed trial, uint32 indexed subject, address indexed investigator, string reason, bytes32 resealedHash, bytes resealed)");
export const EV_ENROLLED = parseAbiItem("event InvestigatorEnrolled(bytes32 indexed trial, address indexed investigator, uint16 site, string label)");

export function wallet(acc) {
  return createWalletClient({ chain, transport: http(NET.evmRpc), account: privateKeyToAccount(acc.u.privateKey) });
}

/** Make sure the account has a live EVM window with at least `need` transactions left. */
export async function ensureWindow(acc, need = 1, size = 10n) {
  const w = await windowStatus(acc);
  if (w.found && w.live && BigInt(w.remainingTxs) >= BigInt(need) && BigInt(w.remainingBlocks) > 20n) return null;
  const tx = await openWindow(acc, { maxTxs: size > BigInt(need) ? size : BigInt(need) });
  await waitFor(async () => { const s = await windowStatus(acc); return s.found && s.live; });
  return tx;
}

/** Send a contract write from `acc` and wait for success. */
export async function write(acc, functionName, args, gas) {
  await ensureWindow(acc, 1);
  const w = wallet(acc);
  const { ledger } = deployment();
  const hash = await w.writeContract({ address: ledger, abi: ABI, functionName, args, ...(gas ? { gas } : {}) });
  const r = await pub.waitForTransactionReceipt({ hash, timeout: 90_000 });
  if (r.status !== "success") throw new Error(`${functionName} reverted: ${hash}`);
  return { hash, blockNumber: r.blockNumber };
}

export async function read(functionName, args) {
  return pub.readContract({ address: deployment().ledger, abi: ABI, functionName, args });
}

/** Logs in chunks (public RPCs cap the block range). */
export async function logs(event, args, fromBlock) {
  const { ledger, fromBlock: deployedAt } = deployment();
  const start = BigInt(fromBlock ?? deployedAt ?? 0);
  const latest = await pub.getBlockNumber();
  const out = [];
  const step = BigInt(process.env.CODEBREAK_LOG_RANGE ?? 9000);
  for (let b = start; b <= latest; b += step) {
    const to = b + step - 1n > latest ? latest : b + step - 1n;
    out.push(...(await pub.getLogs({ address: ledger, event, args, fromBlock: b, toBlock: to })));
  }
  return out;
}

export { toHex, hexToBytes };
