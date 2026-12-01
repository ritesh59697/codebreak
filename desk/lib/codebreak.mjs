// Codebreak domain logic: trial config, sealing arms, the desk's break service.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { keccak256, toBytes, toHex, hexToBytes, getAddress } from "viem";
import { open, verifyRecipientCard, envelopeToText } from "@qorechain/qoreseal";
import { fetchKemKey, sealToAddresses } from "@qorechain/qoreseal/network";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { pqVerify, parseAddress } from "@qorechain/qoresign";
import { NET } from "./chain.mjs";
import { read, write, logs, EV_SEALED } from "./ledger.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function trialConfig(file) {
  file = file && /^[a-z0-9-]{1,32}$/.test(file) ? file : process.env.CODEBREAK_TRIAL ?? "cbk-301";
  return JSON.parse(fs.readFileSync(path.join(ROOT, "trials", `${file}.json`), "utf8"));
}

export const trialId = (cfg) => keccak256(toBytes(cfg.id));
export const subjectNumber = (siteCode, n) => Number(siteCode) * 1000 + n;
export const subjectLabel = (num) => `${String(Math.floor(num / 1000)).padStart(2, "0")}-${String(num % 1000).padStart(3, "0")}`;
export const RELEASE_PURPOSE = (cfg) => cfg.purpose.replace("arm", "release");
export const evmOf = (cosmos) => getAddress(parseAddress(cosmos).hex);

/** Seal one subject's arm to the desk and the DSMB. */
export async function sealArm(cfg, { subject, arm, kit, recipients }) {
  const plaintext = new TextEncoder().encode(JSON.stringify({ trial: cfg.id, subject: subjectLabel(subject), arm: arm.code, treatment: arm.label, detail: arm.detail, kit }));
  return sealToAddresses({ rest: NET.rest, chainId: NET.chainId, purpose: cfg.purpose, recipients, plaintext });
}

export async function envelopeOf(cfg, subject) {
  const found = await logs(EV_SEALED, { trial: trialId(cfg), subject });
  if (!found.length) throw new Error(`no envelope for subject ${subjectLabel(subject)}`);
  return hexToBytes(found.at(-1).args.envelope);
}

/** Check a break request off chain first, exactly as the contract will. */
export async function checkRequest(cfg, req) {
  const trial = trialId(cfg);
  const investigator = getAddress(req.investigator);
  const [, , , , locked] = await read("trials", [trial]);
  if (!locked) throw httpError(409, "trial is not locked yet");
  const site = Number(await read("investigatorSite", [trial, investigator]));
  if (!site) throw httpError(403, "not an enrolled investigator for this trial");
  if (Math.floor(req.subject / 1000) !== site) throw httpError(403, `subject ${subjectLabel(req.subject)} is not at this investigator's site`);
  const b = await read("breaks", [trial, req.subject]);
  if (b[1] !== 0n) throw httpError(409, `subject ${subjectLabel(req.subject)} was already unblinded`);
  const cosmos = parseAddress(investigator).bech32;
  const pq = await fetchPqKeyStatus({ rest: NET.rest, address: cosmos });
  if (!pq.registered || !pq.publicKey) throw httpError(403, "investigator has no ML-DSA-87 key on chain");
  const nonce = await read("nonces", [investigator]);
  const message = await read("breakMessage", [trial, req.subject, investigator, req.reason, nonce]);
  if (!pqVerify(pq.publicKey, hexToBytes(message), hexToBytes(req.signature))) throw httpError(401, "ML-DSA-87 signature does not match the investigator's registered key");
  // The card binds the investigator's X25519 key to the ML-KEM key on chain.
  const kem = await fetchKemKey({ rest: NET.rest, address: cosmos });
  if (!kem.registered) throw httpError(403, "investigator has no ML-KEM-1024 key on chain");
  try {
    verifyRecipientCard({ card: req.card, chainId: NET.chainId, address: cosmos, pqPublicKey: pq.publicKey, mlkemPublicKey: kem.publicKey });
  } catch (e) {
    throw httpError(401, `recipient card refused: ${e.message}`);
  }
  return { trial, investigator, cosmos, nonce };
}

/** The desk's job: open the subject's envelope, re-seal it to the investigator, record the break. */
export async function serveBreak(cfg, desk, req) {
  const steps = [];
  const { trial, investigator, cosmos } = await checkRequest(cfg, req);
  steps.push("signature, enrolment and recipient card checked");
  const env = await envelopeOf(cfg, req.subject);
  const arm = open({ chainId: NET.chainId, purpose: cfg.purpose, envelope: env, keys: desk.seal });
  steps.push("desk opened the subject's envelope");
  const resealed = await sealToAddresses({ rest: NET.rest, chainId: NET.chainId, purpose: RELEASE_PURPOSE(cfg), recipients: [{ address: cosmos, card: req.card }], plaintext: arm });
  steps.push("re-sealed to the investigator's ML-KEM-1024 key");
  const tx = await write(desk, "breakCode", [trial, req.subject, investigator, req.reason, req.signature, toHex(resealed)]);
  steps.push("break recorded on chain (pqcVerify passed)");
  return { tx: tx.hash, block: tx.blockNumber.toString(), resealed: envelopeToText(resealed), steps };
}

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
