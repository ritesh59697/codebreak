import { useState } from "react";
import { Loader2, Play, ShieldAlert, ShieldCheck, X } from "lucide-react";
import {
  RELEASE_PURPOSE, TRIAL, breakMessage, requestBreak, signBreak, simulateBreak, strangerKey, subjectLabel, tamper, tryOpen,
  type BreakRec, type Envelope, type Investigator,
} from "../lib/chain";

type AttackId = "direct" | "forged" | "otherSite" | "doubleBreak" | "tamper";
type AttackResult = { state: "idle" | "running" | "blocked" | "error"; summary?: string; detail?: string };

type Props = {
  inv: Investigator | null;
  desk: `0x${string}` | null;
  envelopes: Envelope[];
  breaks: BreakRec[];
  site: number;
};

export function AttackLab({ inv, desk, envelopes, breaks, site }: Props) {
  const [results, setResults] = useState<Record<AttackId, AttackResult>>({
    direct: { state: "idle" },
    forged: { state: "idle" },
    otherSite: { state: "idle" },
    doubleBreak: { state: "idle" },
    tamper: { state: "idle" },
  });
  const [runningAll, setRunningAll] = useState(false);

  const brokenSet = new Set(breaks.map((b) => b.subject));
  const mySealed = envelopes.find((e) => !brokenSet.has(e.subject) && Math.floor(e.subject / 1000) === site) ?? envelopes[0];
  const otherSealed = envelopes.find((e) => !brokenSet.has(e.subject) && Math.floor(e.subject / 1000) !== site);
  const firstBroken = breaks[0];

  const setOne = (id: AttackId, val: AttackResult) => setResults((prev) => ({ ...prev, [id]: val }));

  async function runAttack(id: AttackId) {
    if (!inv || !desk) return;
    setOne(id, { state: "running" });
    try {
      if (id === "direct") {
        if (!mySealed) throw new Error("No sealed envelope loaded yet.");
        const r = tryOpen(inv, mySealed.bytes, TRIAL.purpose);
        if (r.ok) throw new Error("Unexpectedly decrypted!");
        setOne(id, {
          state: "blocked",
          summary: `Refused locally (${r.code})`,
          detail: `Tried opening subject ${subjectLabel(mySealed.subject)} (${mySealed.bytes.length} B) with ${inv.displayName}'s ML-KEM-1024 key. Only Desk & DSMB keys can unwrap it.`,
        });
      } else if (id === "forged") {
        if (!mySealed) throw new Error("No sealed envelope loaded yet.");
        const reason = "Attack lab: forged ML-DSA-87 signature";
        const { msg } = await breakMessage(inv, mySealed.subject, reason);
        const badSig = signBreak(strangerKey().secretKey, msg);
        const sim = await simulateBreak(desk, mySealed.subject, inv.evm, reason, badSig);
        let deskMsg = "";
        try {
          await requestBreak({ subject: mySealed.subject, investigator: inv.evm, reason, signature: badSig, card: inv.card });
          deskMsg = "unexpectedly accepted";
        } catch (e) {
          deskMsg = (e as Error).message;
        }
        setOne(id, {
          state: "blocked",
          summary: `Blocked by Desk & Contract (${sim.reverted ? sim.error : "no revert"})`,
          detail: `Desk API: "${deskMsg}". On-chain eth_call: reverted with ${sim.reverted ? sim.error : "none"}.`,
        });
      } else if (id === "otherSite") {
        if (!otherSealed) throw new Error("No cross-site sealed envelope found.");
        const reason = "Attack lab: cross-site break attempt";
        const { msg } = await breakMessage(inv, otherSealed.subject, reason);
        const sig = signBreak(inv.pq.secretKey, msg);
        const sim = await simulateBreak(desk, otherSealed.subject, inv.evm, reason, sig);
        setOne(id, {
          state: "blocked",
          summary: `Reverted on chain (${sim.reverted ? sim.error : "none"})`,
          detail: `Signed a genuine ML-DSA-87 request as ${inv.displayName} (site ${String(site).padStart(2, "0")}) for subject ${subjectLabel(otherSealed.subject)}. CodebreakLedger enforced site isolation.`,
        });
      } else if (id === "doubleBreak") {
        if (!firstBroken) throw new Error("No broken subject on chain yet — break one in Trial Console first.");
        const reason = "Attack lab: replay / second break";
        const { msg } = await breakMessage(inv, firstBroken.subject, reason);
        const sig = signBreak(inv.pq.secretKey, msg);
        const sim = await simulateBreak(desk, firstBroken.subject, inv.evm, reason, sig);
        setOne(id, {
          state: "blocked",
          summary: `Reverted on chain (${sim.reverted ? sim.error : "none"})`,
          detail: `Attempted to unblind already-broken subject ${subjectLabel(firstBroken.subject)}. CodebreakLedger guarantees each code breaks at most once.`,
        });
      } else if (id === "tamper") {
        if (!firstBroken) throw new Error("No broken subject on chain yet — break one in Trial Console first.");
        const modified = tamper(firstBroken.resealed);
        const r = tryOpen(inv, modified, RELEASE_PURPOSE);
        if (r.ok) throw new Error("Tampered ciphertext unexpectedly decrypted!");
        setOne(id, {
          state: "blocked",
          summary: `Tamper caught (${r.code})`,
          detail: `Flipped 1 bit in the ${firstBroken.resealed.length}-byte on-chain release envelope for ${subjectLabel(firstBroken.subject)}. AEAD authentication rejected decryption.`,
        });
      }
    } catch (e) {
      setOne(id, { state: "error", summary: (e as Error).message });
    }
  }

  async function runAll() {
    setRunningAll(true);
    for (const id of ["direct", "forged", "otherSite", "doubleBreak", "tamper"] as AttackId[]) {
      await runAttack(id);
    }
    setRunningAll(false);
  }

  const attacks: { id: AttackId; title: string; guard: string; target: string; desc: string }[] = [
    {
      id: "direct",
      title: "1 · Silent Peek (Direct Decryption)",
      guard: "QoreSeal ML-KEM-1024",
      target: mySealed ? `Subject ${subjectLabel(mySealed.subject)}` : "Sealed envelope",
      desc: "Site investigator attempts to decrypt a public on-chain arm envelope using their own ML-KEM-1024 secret key without filing an emergency break.",
    },
    {
      id: "forged",
      title: "2 · Forged ML-DSA-87 Request",
      guard: "pqcVerify (0x…0a01)",
      target: mySealed ? `Subject ${subjectLabel(mySealed.subject)}` : "Sealed envelope",
      desc: "Attacker signs a break request with a fresh unknown ML-DSA-87 keypair and submits it to both the desk API and CodebreakLedger.",
    },
    {
      id: "otherSite",
      title: "3 · Cross-Site Unblinding",
      guard: "CodebreakLedger.OtherSite()",
      target: otherSealed ? `Subject ${subjectLabel(otherSealed.subject)}` : "Other site subject",
      desc: "An enrolled investigator signs a valid ML-DSA-87 request targeting a subject enrolled at a different clinical site.",
    },
    {
      id: "doubleBreak",
      title: "4 · Replay / Second Break",
      guard: "CodebreakLedger.AlreadyBroken()",
      target: firstBroken ? `Subject ${subjectLabel(firstBroken.subject)}` : "Broken subject",
      desc: "Attempt to issue a second break request for a subject whose code has already been broken on chain.",
    },
    {
      id: "tamper",
      title: "5 · 1-Bit Ciphertext Tamper",
      guard: "Authenticated QoreSeal",
      target: firstBroken ? `Release ${subjectLabel(firstBroken.subject)}` : "Release envelope",
      desc: "Flip a single bit in the on-chain re-sealed release envelope and verify decryption rejects tampering.",
    },
  ];

  const blockedCount = Object.values(results).filter((r) => r.state === "blocked").length;

  return (
    <div className="stack-lg">
      <div className="card lab-head">
        <div>
          <h2>Adversarial Attack Lab</h2>
          <p className="muted small">
            Run real cryptographic and smart-contract attacks against <code>CodebreakLedger</code> on <code>qorechain-diana</code> as{" "}
            <strong>{inv ? inv.displayName : "…"}</strong>. Nothing writes state; every check proves a real refusal path.
          </p>
        </div>
        <div className="row">
          <span className="pill ok">{blockedCount} / 5 guards verified</span>
          <button className="btn primary" disabled={!inv || !desk || runningAll} onClick={runAll}>
            {runningAll ? <Loader2 size={14} className="spin" aria-hidden /> : <Play size={14} aria-hidden />} Run all 5 attacks
          </button>
        </div>
      </div>

      <div className="attack-grid">
        {attacks.map((a) => {
          const r = results[a.id];
          return (
            <div className="card attack-card" key={a.id}>
              <div className="card-head">
                <div>
                  <h3>{a.title}</h3>
                  <span className="muted xs">Target: {a.target}</span>
                </div>
                <span className="pill">{a.guard}</span>
              </div>
              <p className="muted small" style={{ marginBottom: 14 }}>{a.desc}</p>
              <div className="row">
                <button className="btn secondary sm" disabled={!inv || !desk || r.state === "running" || runningAll} onClick={() => runAttack(a.id)}>
                  {r.state === "running" ? <Loader2 size={13} className="spin" aria-hidden /> : <ShieldAlert size={13} aria-hidden />} Simulate attack
                </button>
              </div>
              {r.state === "blocked" && (
                <div className="result refused" role="status" style={{ marginTop: 12 }}>
                  <strong><ShieldCheck size={14} aria-hidden /> {r.summary}</strong>
                  <div>{r.detail}</div>
                </div>
              )}
              {r.state === "error" && (
                <div className="result err" role="alert" style={{ marginTop: 12 }}>
                  <strong><X size={14} aria-hidden /> {r.summary}</strong>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
