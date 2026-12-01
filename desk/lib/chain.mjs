// Chain helpers for the Codebreak desk: accounts, native-lane transactions,
// key registration (ML-DSA-87 + ML-KEM-1024), recipient cards, EVM windows.
// Testnet only. Endpoints and chain ids come from the SDK's network preset;
// QORE_REST_URL / QORE_RPC_URL / QORE_EVM_RPC override them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { StargateClient } from "@cosmjs/stargate";
import {
  EthNativeSigner, getNetwork, deriveUnifiedAccount, fetchPqcStatus, isRegisteredPqcKey,
  signProofOfPossession, buildRegisterPqcKeyMsg, openEvmWindowMsg, fetchEvmWindow, pqcMsg,
} from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";
import { classicalKeyFromPrivate } from "@qorechain/qoresign";
import { deriveSealKeys, signRecipientCard, toHex } from "@qorechain/qoreseal";
import { fetchKemKey } from "@qorechain/qoreseal/network";

const NET_NAME = process.env.QORE_NETWORK ?? "testnet";
const preset = getNetwork(NET_NAME);
export const NET = {
  name: NET_NAME,
  chainId: preset.chainId,
  rest: process.env.QORE_REST_URL?.trim() || preset.endpoints.rest,
  rpc: process.env.QORE_RPC_URL?.trim() || preset.endpoints.rpc,
  evmRpc: process.env.QORE_EVM_RPC?.trim() || preset.endpoints.evmRpc,
  evmChainId: preset.evmChainId,
  denom: preset.coin.base,
};

const KEYDIR = process.env.CODEBREAK_KEYS ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".keys");

export function keyFile(name) {
  if (!/^[a-z0-9-]{1,24}$/.test(name ?? "")) throw new Error(`bad account name: ${name}`);
  return path.join(KEYDIR, `${name}.json`);
}

/** Create (once) and load a named account. Mnemonic stays on disk, never printed. */
export async function account(name, { create = false } = {}) {
  const envName = `CODEBREAK_${name.toUpperCase().replace(/-/g, "_")}_MNEMONIC`;
  if (process.env[envName]) return fromMnemonic(name, process.env[envName].trim(), Number(process.env[`${envName}_KEM_INDEX`] ?? 0));
  const f = keyFile(name);
  if (!fs.existsSync(f)) {
    if (!create) throw new Error(`no account "${name}" (run: node scripts/accounts.mjs init)`);
    fs.mkdirSync(KEYDIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(f, JSON.stringify({ mnemonic: generateMnemonic(wordlist, 256), kemIndex: 0 }), { mode: 0o600 });
  }
  const saved = JSON.parse(fs.readFileSync(f, "utf8"));
  return fromMnemonic(name, saved.mnemonic, saved.kemIndex ?? 0);
}

export async function fromMnemonic(name, mnemonic, kemIndex = 0) {
  const u = await deriveUnifiedAccount(mnemonic, 0);
  const classical = classicalKeyFromPrivate(hexBytes(u.privateKey), "eth_secp256k1");
  const seal = deriveSealKeys({ mnemonic, index: kemIndex });
  return { name, u, cosmos: u.cosmos, evm: u.evm, classical, pq: u.pqc, seal, kemIndex };
}

export function hexBytes(h) {
  return Uint8Array.from(Buffer.from(h.replace(/^0x/, ""), "hex"));
}

async function getJson(p) {
  const r = await fetch(`${NET.rest}${p}`);
  return r.ok ? r.json() : null;
}

export async function balance(address) {
  const b = await getJson(`/cosmos/bank/v1beta1/balances/${address}/by_denom?denom=${NET.denom}`);
  return BigInt(b?.balance?.amount ?? 0);
}

async function accountSequence(address) {
  const body = await getJson(`/cosmos/auth/v1beta1/accounts/${address}`);
  if (!body) throw new Error(`${address} does not exist on chain yet: send it some QOR first`);
  const a = body.account?.base_account ?? body.account ?? {};
  return { accountNumber: BigInt(a.account_number ?? "0"), sequence: BigInt(a.sequence ?? "0") };
}

const FEE = { amount: [{ denom: NET.denom, amount: "100000" }], gas: "800000" };

/** Sign and broadcast native-lane messages; waits for inclusion. */
export async function broadcast(acc, messages, mode = "hybrid", memo = "") {
  const { accountNumber, sequence } = await accountSequence(acc.cosmos);
  const signer = new EthNativeSigner(acc.u, { signMode: mode, rest: NET.rest });
  const transport = await StargateClient.connect(NET.rpc);
  try {
    const res = await signer.signAndBroadcast(transport, { chainId: NET.chainId, accountNumber, sequence, fee: FEE, messages, memo });
    if (res.code !== 0) throw new Error(`refused (${res.code}): ${res.rawLog}`);
    return res.transactionHash;
  } finally {
    transport.disconnect();
  }
}

export async function send(from, toCosmos, uqor) {
  return broadcast(from, [{
    typeUrl: "/cosmos.bank.v1beta1.MsgSend",
    value: { fromAddress: from.cosmos, toAddress: toCosmos, amount: [{ denom: NET.denom, amount: String(uqor) }] },
  }]);
}

/** Register the ML-DSA-87 key (once) and the ML-KEM-1024 key; return the signed recipient card. */
export async function registerKeys(acc) {
  const out = {};
  const pqc = await fetchPqcStatus({ rest: NET.rest, address: acc.cosmos });
  if (!pqc.registered) {
    const proofOfPossession = signProofOfPossession({ chainId: NET.chainId, account: acc.cosmos, keypair: acc.pq });
    out.pqTx = await broadcast(acc, [buildRegisterPqcKeyMsg(acc.cosmos, { pqcKeypair: acc.pq, proofOfPossession })], "classical");
    await waitFor(async () => (await fetchPqcStatus({ rest: NET.rest, address: acc.cosmos })).registered);
  } else if (isRegisteredPqcKey(pqc, acc.pq.publicKey) === false) {
    throw new Error(`${acc.name}: a different ML-DSA-87 key is registered`);
  }
  const kem = await fetchKemKey({ rest: NET.rest, address: acc.cosmos });
  if (!(kem.registered && toHex(kem.publicKey) === toHex(acc.seal.mlkemPublicKey))) {
    const m = pqcMsg.registerKemKey({ sender: acc.cosmos, publicKey: acc.seal.mlkemPublicKey });
    out.kemTx = await broadcast(acc, [m]);
    await waitFor(async () => {
      const k = await fetchKemKey({ rest: NET.rest, address: acc.cosmos });
      return k.registered && toHex(k.publicKey) === toHex(acc.seal.mlkemPublicKey);
    });
  }
  out.card = card(acc);
  return out;
}

export function card(acc) {
  return signRecipientCard({ chainId: NET.chainId, address: acc.cosmos, keys: acc.seal, classicalKey: acc.classical, pqKey: acc.pq });
}

/** Open an EVM authorisation window sized for `maxTxs` transactions of up to `gas` gas. */
export async function openWindow(acc, { blocks = 600n, maxTxs = 5n, gas = 3_000_000n, feeCap = 250_000_000_000n } = {}) {
  const perTx = evmWindowCost({ gas, maxFeePerGas: feeCap });
  const msg = openEvmWindowMsg({ sender: acc.cosmos, blocks, maxTxs, maxValue: perTx * maxTxs });
  return broadcast(acc, [msg]);
}

export async function windowStatus(acc) {
  return fetchEvmWindow({ rest: NET.rest, address: acc.cosmos });
}

export async function waitFor(fn, tries = 40, ms = 1500) {
  for (let i = 0; i < tries; i++) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, ms));
  }
  throw new Error("timed out waiting for the chain");
}
