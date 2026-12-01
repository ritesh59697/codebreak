import test from "node:test";
import assert from "node:assert/strict";
import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { deriveUnifiedAccount } from "@qorechain/sdk";
import { classicalKeyFromPrivate } from "@qorechain/qoresign";
import {
  deriveSealKeys, signRecipientCard, verifyRecipientCard, seal, open,
} from "@qorechain/qoreseal";
import {
  trialConfig, trialId, subjectNumber, subjectLabel, RELEASE_PURPOSE,
} from "../lib/codebreak.mjs";
import breakHandler from "../lib/break-handler.mjs";

const CHAIN_ID = "qorechain-diana";

async function makeParty() {
  const mnemonic = generateMnemonic(wordlist, 256);
  const u = await deriveUnifiedAccount(mnemonic, 0);
  const classical = classicalKeyFromPrivate(Uint8Array.from(Buffer.from(u.privateKey.replace(/^0x/, ""), "hex")), "eth_secp256k1");
  const sealKeys = deriveSealKeys({ mnemonic, index: 0 });
  const card = signRecipientCard({ chainId: CHAIN_ID, address: u.cosmos, keys: sealKeys, classicalKey: classical, pqKey: u.pqc });
  return { cosmos: u.cosmos, pq: u.pqc, seal: sealKeys, card };
}

test("trialConfig and subject numbering helpers", () => {
  const cfg = trialConfig("cbk-301");
  assert.equal(cfg.id, "CBK-301");
  assert.equal(cfg.sites.length, 2);
  assert.match(trialId(cfg), /^0x[0-9a-f]{64}$/);
  assert.equal(subjectNumber("02", 17), 2017);
  assert.equal(subjectLabel(2017), "02-017");
  assert.equal(RELEASE_PURPOSE(cfg), "codebreak-release/v1");
});

test("ML-KEM-1024 arm sealing, PI refusal, re-seal, and tamper detection", async () => {
  const cfg = trialConfig("cbk-301");
  const desk = await makeParty();
  const dsmb = await makeParty();
  const pi = await makeParty();

  verifyRecipientCard({
    card: pi.card,
    chainId: CHAIN_ID,
    address: pi.cosmos,
    pqPublicKey: pi.pq.publicKey,
    mlkemPublicKey: pi.seal.mlkemPublicKey,
  });

  assert.throws(() => verifyRecipientCard({
    card: pi.card,
    chainId: CHAIN_ID,
    address: desk.cosmos,
    pqPublicKey: desk.pq.publicKey,
    mlkemPublicKey: desk.seal.mlkemPublicKey,
  }));

  const payload = new TextEncoder().encode(JSON.stringify({
    trial: cfg.id,
    subject: "02-017",
    arm: "B",
    treatment: "Zentrava 10 mg",
  }));

  const armEnvelope = seal({
    chainId: CHAIN_ID,
    purpose: cfg.purpose,
    recipients: [
      { mlkemPublicKey: desk.seal.mlkemPublicKey, x25519PublicKey: desk.seal.x25519PublicKey },
      { mlkemPublicKey: dsmb.seal.mlkemPublicKey, x25519PublicKey: dsmb.seal.x25519PublicKey },
    ],
    plaintext: payload,
  });

  // PI cannot open the initial arm envelope
  assert.throws(() => open({ chainId: CHAIN_ID, purpose: cfg.purpose, envelope: armEnvelope, keys: pi.seal }));

  // Desk and DSMB can open it
  const openedByDesk = open({ chainId: CHAIN_ID, purpose: cfg.purpose, envelope: armEnvelope, keys: desk.seal });
  const openedByDsmb = open({ chainId: CHAIN_ID, purpose: cfg.purpose, envelope: armEnvelope, keys: dsmb.seal });
  assert.deepEqual(openedByDesk, payload);
  assert.deepEqual(openedByDsmb, payload);

  // Desk re-seals one subject's arm to the PI with release purpose
  const releaseEnvelope = seal({
    chainId: CHAIN_ID,
    purpose: RELEASE_PURPOSE(cfg),
    recipients: [
      { mlkemPublicKey: pi.seal.mlkemPublicKey, x25519PublicKey: pi.seal.x25519PublicKey },
    ],
    plaintext: openedByDesk,
  });

  assert.deepEqual(open({ chainId: CHAIN_ID, purpose: RELEASE_PURPOSE(cfg), envelope: releaseEnvelope, keys: pi.seal }), payload);
  assert.throws(() => open({ chainId: CHAIN_ID, purpose: cfg.purpose, envelope: releaseEnvelope, keys: pi.seal }));

  // 1-bit tamper must fail authenticated decryption
  const tampered = releaseEnvelope.slice();
  tampered[tampered.length - 10] ^= 0x01;
  assert.throws(() => open({ chainId: CHAIN_ID, purpose: RELEASE_PURPOSE(cfg), envelope: tampered, keys: pi.seal }));
});

test("POST /api/break rejects malformed requests before hitting chain", async () => {
  const call = async (method, body) => {
    let status = 200;
    let jsonBody = null;
    const res = {
      status(code) { status = code; return res; },
      json(obj) { jsonBody = obj; },
    };
    await breakHandler({ method, body }, res);
    return { status, json: jsonBody };
  };

  assert.equal((await call("GET", {})).status, 405);
  assert.equal((await call("POST", { subject: 0 })).status, 400);
  assert.equal((await call("POST", { subject: 2001, reason: "" })).status, 400);
  assert.equal((await call("POST", { subject: 2001, reason: "Anaphylaxis", investigator: "bad" })).status, 400);
  assert.equal((await call("POST", { subject: 2001, reason: "Anaphylaxis", investigator: "0x" + "11".repeat(20), signature: "nope" })).status, 400);
  assert.equal((await call("POST", { subject: 2001, reason: "Anaphylaxis", investigator: "0x" + "11".repeat(20), signature: "0x1234" })).status, 400);
});
