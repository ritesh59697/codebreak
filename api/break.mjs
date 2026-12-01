// POST /api/break — the unblinding desk.
// Body: { subject, investigator (0x), reason, signature (0x ML-DSA-87), card }
// The desk checks the request exactly as the contract will, re-seals the one
// subject's arm to the investigator, and records the break on chain.
import { account } from "../desk/lib/chain.mjs";
import { trialConfig, serveBreak } from "../desk/lib/codebreak.mjs";

const MAX_REASON = Number(process.env.CODEBREAK_MAX_REASON ?? 200);
let busy = Promise.resolve(); // one desk transaction at a time per instance (EVM nonce)

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
  const subject = Number(b.subject);
  if (!Number.isInteger(subject) || subject <= 0) return res.status(400).json({ error: "subject must be a positive integer" });
  if (typeof b.reason !== "string" || !b.reason.trim() || b.reason.length > MAX_REASON) return res.status(400).json({ error: `reason: 1-${MAX_REASON} characters` });
  if (!/^0x[0-9a-fA-F]{40}$/.test(b.investigator ?? "")) return res.status(400).json({ error: "investigator must be a 0x address" });
  if (!/^0x[0-9a-fA-F]+$/.test(b.signature ?? "")) return res.status(400).json({ error: "signature must be hex" });
  if (!b.card || typeof b.card !== "object") return res.status(400).json({ error: "recipient card required" });

  const run = busy.then(async () => {
    const desk = await account("desk");
    return serveBreak(trialConfig(b.trial), desk, { subject, investigator: b.investigator, reason: b.reason, signature: b.signature, card: b.card });
  });
  busy = run.catch(() => {});
  try {
    res.status(200).json(await run);
  } catch (e) {
    res.status(e.status ?? 500).json({ error: e.shortMessage ?? e.message });
  }
}
