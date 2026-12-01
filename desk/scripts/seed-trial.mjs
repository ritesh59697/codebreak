// Create a trial, enrol its investigators, seal every subject's arm to the
// desk and the DSMB, post the envelopes, lock randomisation.
// Randomisation: permuted blocks (cfg.blockSize) per site, from crypto randomness.
// The allocation list itself is never written anywhere but the sealed envelopes.
import crypto from "node:crypto";
import fs from "node:fs";
import { account, card } from "../lib/chain.mjs";
import { read, write } from "../lib/ledger.mjs";
import { trialConfig, trialId, subjectNumber, subjectLabel, sealArm } from "../lib/codebreak.mjs";
import { envelopeToText } from "@qorechain/qoreseal";

const cfg = trialConfig(process.argv[2]);
const T = trialId(cfg);
const desk = await account("desk");
const batch = Number(process.env.CODEBREAK_BATCH ?? 5);

const t = await read("trials", [T]);
if (t[0] === "0x0000000000000000000000000000000000000000") {
  console.log("create", cfg.id, (await write(desk, "createTrial", [T, cfg.id, desk.evm])).hash);
}
for (const s of cfg.sites) {
  const pi = await account(s.investigator);
  if (!Number(await read("investigatorSite", [T, pi.evm]))) console.log("enrol", s.investigator, (await write(desk, "enrolInvestigator", [T, pi.evm, Number(s.code), `${s.name} · ${s.displayName}`])).hash);
}

const recipients = await Promise.all(cfg.sealedTo.map(async (n) => { const a = await account(n); return { address: a.cosmos, card: card(a) }; }));

function permutedBlocks(n, arms, size) {
  const out = [];
  while (out.length < n) {
    const block = Array.from({ length: size }, (_, i) => arms[i % arms.length]);
    for (let i = block.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [block[i], block[j]] = [block[j], block[i]]; }
    out.push(...block);
  }
  return out.slice(0, n);
}

const pending = [];
for (const s of cfg.sites) {
  const alloc = permutedBlocks(s.subjects, cfg.arms, cfg.blockSize);
  for (let i = 0; i < s.subjects; i++) {
    const subject = subjectNumber(s.code, i + 1);
    if ((await read("envelopeHash", [T, subject])) !== "0x" + "0".repeat(64)) continue;
    const kit = `K-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    pending.push({ subject, env: await sealArm(cfg, { subject, arm: alloc[i], kit, recipients }) });
  }
}
console.log(`sealed ${pending.length} envelopes (${pending[0]?.env.length ?? 0} bytes each)`);
for (let i = 0; i < pending.length; i += batch) {
  const part = pending.slice(i, i + batch);
  const tx = await write(desk, "postEnvelopes", [T, part.map((p) => p.subject), part.map((p) => "0x" + Buffer.from(p.env).toString("hex"))]);
  console.log("posted", part.map((p) => subjectLabel(p.subject)).join(" "), tx.hash);
}
const after = await read("trials", [T]);
if (!after[4]) console.log("lock", (await write(desk, "lock", [T])).hash);
console.log("done:", cfg.id, "subjects", (await read("trials", [T]))[2]);
