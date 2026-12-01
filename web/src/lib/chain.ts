// Browser-side chain access: endpoints from the @qorechain/sdk preset, reads via viem,
// investigator keys derived in the browser. Nothing secret leaves the page except
// the ML-DSA-87 signature and the public recipient card.
import { getNetwork, deriveUnifiedAccount } from "@qorechain/sdk";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { classicalKeyFromPrivate, pqSign, pqKeyFromSeed } from "@qorechain/qoresign";
import {
  deriveSealKeys, signRecipientCard, verifyRecipientCard, parseEnvelope, open, envelopeFromText, envelopeToText, toHex as sealHex,
} from "@qorechain/qoreseal";
import { fetchKemKey } from "@qorechain/qoreseal/network";
import {
  createPublicClient, defineChain, http, parseAbi, parseAbiItem, keccak256, toBytes, hexToBytes, toHex, getAddress,
  encodeFunctionData, decodeErrorResult, BaseError, ContractFunctionRevertedError,
} from "viem";
import deployment from "../../../deployments/testnet.json";
import trial from "../../../trials/cbk-301.json";

const preset = getNetwork("testnet");
export const NET = {
  chainId: preset.chainId,
  evmChainId: preset.evmChainId as number,
  rest: import.meta.env.VITE_QORE_REST_URL || preset.endpoints.rest,
  evmRpc: import.meta.env.VITE_QORE_EVM_RPC_URL || preset.endpoints.evmRpc,
};
export const EXPLORER = import.meta.env.VITE_EXPLORER_URL || "https://explore.qore.network";
export const LEDGER = getAddress(deployment.ledger);
export const DEPLOYMENT = deployment;
export const TRIAL = trial;
export const TRIAL_ID = keccak256(toBytes(trial.id));
export const RELEASE_PURPOSE = trial.purpose.replace("arm", "release");

const chain = defineChain({
  id: NET.evmChainId,
  name: "QoreChain diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [NET.evmRpc] } },
});
export const pub = createPublicClient({ chain, transport: http(NET.evmRpc) });

export const ABI = parseAbi([
  "function trials(bytes32) view returns (address sponsor, address desk, uint32 subjects, uint32 broken, bool locked, string name)",
  "function investigatorSite(bytes32, address) view returns (uint16)",
  "function breaks(bytes32, uint32) view returns (address investigator, uint64 at, bytes32 resealedHash, string reason)",
  "function nonces(address) view returns (uint256)",
  "function breakMessage(bytes32 trial, uint32 subject, address investigator, string reason, uint256 nonce) view returns (bytes)",
  "function breakCode(bytes32 trial, uint32 subject, address investigator, string reason, bytes signature, bytes resealed)",
  "error NotSponsor()", "error NotDesk()", "error TrialExists()", "error NoTrial()", "error Locked()", "error NotLocked()",
  "error EnvelopeExists(uint32 subject)", "error LengthMismatch()", "error EmptyEnvelope()", "error NoEnvelope()",
  "error NotInvestigator()", "error OtherSite()", "error BadSite()", "error AlreadyBroken()", "error NoPqKey()",
  "error PossessionNotProven()", "error BadSignature()",
]);
const EV_SEALED = parseAbiItem("event EnvelopeSealed(bytes32 indexed trial, uint32 indexed subject, bytes32 envelopeHash, bytes envelope)");
const EV_BROKEN = parseAbiItem("event CodeBroken(bytes32 indexed trial, uint32 indexed subject, address indexed investigator, string reason, bytes32 resealedHash, bytes resealed)");

export const subjectLabel = (n: number) => `${String(Math.floor(n / 1000)).padStart(2, "0")}-${String(n % 1000).padStart(3, "0")}`;

async function allLogs<T extends typeof EV_SEALED | typeof EV_BROKEN>(event: T, args?: Record<string, unknown>) {
  const latest = await pub.getBlockNumber();
  const step = BigInt(import.meta.env.VITE_LOG_RANGE || 9000);
  const out = [];
  for (let b = BigInt(deployment.fromBlock); b <= latest; b += step) {
    const to = b + step - 1n > latest ? latest : b + step - 1n;
    out.push(...(await pub.getLogs({ address: LEDGER, event, args, fromBlock: b, toBlock: to } as never)));
  }
  return out as unknown as { args: Record<string, unknown>; transactionHash: `0x${string}`; blockNumber: bigint }[];
}

export type Envelope = { subject: number; hash: string; bytes: Uint8Array; tx: string };
export type BreakRec = { subject: number; investigator: string; reason: string; tx: string; resealed: Uint8Array; block: bigint; at?: number };

export async function loadTrial() {
  const [t, sealed, broken] = await Promise.all([
    pub.readContract({ address: LEDGER, abi: ABI, functionName: "trials", args: [TRIAL_ID] }),
    allLogs(EV_SEALED, { trial: TRIAL_ID }),
    allLogs(EV_BROKEN, { trial: TRIAL_ID }),
  ]);
  const envelopes: Envelope[] = sealed.map((l) => ({
    subject: Number(l.args.subject), hash: l.args.envelopeHash as string, bytes: hexToBytes(l.args.envelope as `0x${string}`), tx: l.transactionHash,
  }));
  const breaks: BreakRec[] = broken.map((l) => ({
    subject: Number(l.args.subject), investigator: l.args.investigator as string, reason: l.args.reason as string,
    tx: l.transactionHash, resealed: hexToBytes(l.args.resealed as `0x${string}`), block: l.blockNumber,
  }));
  await Promise.all(breaks.map(async (b) => {
    const r = await pub.readContract({ address: LEDGER, abi: ABI, functionName: "breaks", args: [TRIAL_ID, b.subject] });
    b.at = Number(r[1]) * 1000;
  }));
  return { desk: t[1], subjects: t[2], broken: t[3], locked: t[4], envelopes, breaks };
}

export type Investigator = Awaited<ReturnType<typeof loadInvestigator>>;

export async function loadInvestigator(entry: { mnemonic: string; displayName: string; name: string; site: string }) {
  const u = await deriveUnifiedAccount(entry.mnemonic, 0);
  const classical = classicalKeyFromPrivate(hexToBytes(u.privateKey as `0x${string}`), "eth_secp256k1");
  const seal = deriveSealKeys({ mnemonic: entry.mnemonic, index: 0 });
  const card = signRecipientCard({ chainId: NET.chainId, address: u.cosmos, keys: seal, classicalKey: classical, pqKey: u.pqc });
  return { ...entry, cosmos: u.cosmos, evm: getAddress(u.evm), pq: u.pqc, seal, card };
}

export async function keyStatus(inv: Investigator) {
  const [pq, kem, site] = await Promise.all([
    fetchPqKeyStatus({ rest: NET.rest, address: inv.cosmos }),
    fetchKemKey({ rest: NET.rest, address: inv.cosmos }),
    pub.readContract({ address: LEDGER, abi: ABI, functionName: "investigatorSite", args: [TRIAL_ID, inv.evm] }),
  ]);
  let cardValid = false;
  if (pq.registered && pq.publicKey && kem.registered && kem.publicKey) {
    try {
      verifyRecipientCard({
        card: inv.card, chainId: NET.chainId, address: inv.cosmos, pqPublicKey: pq.publicKey, mlkemPublicKey: kem.publicKey,
      });
      cardValid = true;
    } catch {
      cardValid = false;
    }
  }
  return {
    pq: pq.registered, pqBytes: pq.publicKey?.length ?? 0, pqProven: Boolean(pq.possessionProven),
    pqMine: pq.publicKey ? sealHex(pq.publicKey) === sealHex(inv.pq.publicKey) : false,
    kem: kem.registered, kemBytes: kem.publicKey?.length ?? 0,
    kemMine: kem.publicKey ? sealHex(kem.publicKey) === sealHex(inv.seal.mlkemPublicKey) : false,
    cardValid,
    site: Number(site),
  };
}

export function inspectEnvelope(bytes: Uint8Array) {
  const parsed = parseEnvelope(bytes);
  const armored = envelopeToText(bytes);
  return {
    version: parsed.version,
    mode: parsed.mode,
    bytes: bytes.length,
    ciphertextBytes: parsed.ciphertext.length,
    recipients: parsed.entries.map((e, i) => ({
      index: i + 1,
      hint: `0x${sealHex(e.hint)}`,
      mlkemBytes: e.mlkemCiphertext.length,
      x25519Bytes: e.x25519Ciphertext?.length ?? 0,
    })),
    armoredPreview: `${armored.slice(0, 72)}…${armored.slice(-18)}`,
  };
}

/** Try to open a sealed code-break envelope with this investigator's keys. */
export function tryOpen(inv: Investigator, bytes: Uint8Array, purpose: string) {
  try {
    const pt = open({ chainId: NET.chainId, purpose, envelope: bytes, keys: inv.seal });
    return { ok: true as const, arm: JSON.parse(new TextDecoder().decode(pt)) };
  } catch (e) {
    return { ok: false as const, code: (e as { code?: string }).code ?? "CANNOT_OPEN", message: (e as Error).message };
  }
}

export function openResealed(inv: Investigator, armored: string) {
  return tryOpen(inv, envelopeFromText(armored.trim()), RELEASE_PURPOSE);
}

/** The exact bytes the contract will check, read from the contract itself. */
export async function breakMessage(inv: Investigator, subject: number, reason: string) {
  const nonce = await pub.readContract({ address: LEDGER, abi: ABI, functionName: "nonces", args: [inv.evm] });
  const msg = await pub.readContract({ address: LEDGER, abi: ABI, functionName: "breakMessage", args: [TRIAL_ID, subject, inv.evm, reason, nonce] });
  return { nonce, msg: hexToBytes(msg) };
}

export function signBreak(secretKey: Uint8Array, msg: Uint8Array) {
  return toHex(pqSign(secretKey, msg));
}

/** A key the chain has never seen: for the forged-request demo. */
export function strangerKey() {
  return pqKeyFromSeed(crypto.getRandomValues(new Uint8Array(32)));
}

export async function requestBreak(body: Record<string, unknown>) {
  const r = await fetch("/api/break", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok) throw Object.assign(new Error(j.error ?? `HTTP ${r.status}`), { status: r.status });
  return j as { tx: string; block: string; resealed: string; steps: string[] };
}

/** Ask the contract itself (eth_call from the desk) what it would do with this request. */
export async function simulateBreak(desk: `0x${string}`, subject: number, inv: string, reason: string, signature: `0x${string}`, resealed: `0x${string}` = "0x01") {
  try {
    await pub.call({
      account: desk, to: LEDGER,
      data: encodeFunctionData({ abi: ABI, functionName: "breakCode", args: [TRIAL_ID, subject, getAddress(inv), reason, signature, resealed] }),
    });
    return { reverted: false as const };
  } catch (e) {
    if (e instanceof BaseError) {
      const rev = e.walk((x) => x instanceof ContractFunctionRevertedError);
      if (rev instanceof ContractFunctionRevertedError) return { reverted: true as const, error: rev.data?.errorName ?? rev.shortMessage };
      const data = (e.walk((x) => typeof (x as { data?: unknown }).data === "string") as { data?: string } | null)?.data;
      if (data && data.startsWith("0x")) {
        try {
          const decoded = decodeErrorResult({ abi: ABI, data: data as `0x${string}` });
          return { reverted: true as const, error: decoded.errorName };
        } catch { /* fall through */ }
      }
      return { reverted: true as const, error: data ?? e.shortMessage };
    }
    return { reverted: true as const, error: String(e) };
  }
}

export function tamper(bytes: Uint8Array) {
  const c = bytes.slice();
  c[c.length - 20] ^= 0x01;
  return c;
}

export const short = (s: string, a = 8, b = 6) => (s.length > a + b + 1 ? `${s.slice(0, a)}…${s.slice(-b)}` : s);
export const txUrl = (h: string) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a: string) => `${EXPLORER}/address/${a}`;
export { hexToBytes };
