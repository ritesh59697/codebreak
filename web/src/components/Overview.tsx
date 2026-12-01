import { useMemo, useState } from "react";
import { ArrowRight, Check, ExternalLink, KeyRound, Lock, LockOpen, ShieldAlert, X } from "lucide-react";
import {
  DEPLOYMENT, LEDGER, NET, RELEASE_PURPOSE, TRIAL, TRIAL_ID, addrUrl, inspectEnvelope, short, subjectLabel, tryOpen, txUrl,
  type BreakRec, type Envelope, type Investigator,
} from "../lib/chain";

export type Route = "home" | "console" | "attacks" | "ledger";

type Props = {
  inv: Investigator | null;
  subjects: number;
  broken: number;
  envelopes: Envelope[];
  breaks: BreakRec[];
  onGo: (route: Route, subject?: number) => void;
};

export function Overview({ inv, subjects, broken, envelopes, breaks, onGo }: Props) {
  const [mode, setMode] = useState<"sealed" | "broken">("sealed");
  const [probeMsg, setProbeMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const brokenSet = useMemo(() => new Set(breaks.map((b) => b.subject)), [breaks]);
  const sealedEnv = envelopes.find((e) => !brokenSet.has(e.subject)) ?? envelopes[0] ?? null;
  const brokenRec = [...breaks].sort((a, b) => Number(b.block - a.block))[0] ?? null;
  const brokenEnv = brokenRec ? envelopes.find((e) => e.subject === brokenRec.subject) ?? null : null;

  const activeSubject = mode === "sealed" ? (sealedEnv?.subject ?? 2002) : (brokenRec?.subject ?? 2001);
  const parsed = useMemo(() => {
    const bytes = mode === "sealed" ? sealedEnv?.bytes : brokenRec?.resealed;
    return bytes ? inspectEnvelope(bytes) : null;
  }, [mode, sealedEnv, brokenRec]);

  function runHeroProbe() {
    if (!inv) return;
    if (mode === "sealed" && sealedEnv) {
      const r = tryOpen(inv, sealedEnv.bytes, TRIAL.purpose);
      setProbeMsg(
        r.ok
          ? { ok: true, text: `Decrypted: Arm ${r.arm.arm} (${r.arm.treatment})` }
          : { ok: false, text: `Refused (${r.code}) — sealed to Desk & DSMB only` }
      );
      return;
    }
    if (mode === "broken" && brokenRec) {
      const r = tryOpen(inv, brokenRec.resealed, RELEASE_PURPOSE);
      setProbeMsg(
        r.ok
          ? { ok: true, text: `Opened release envelope: Arm ${r.arm.arm} — ${r.arm.treatment}` }
          : { ok: false, text: `Refused (${r.code}) — sealed to the requesting site PI` }
      );
    }
  }

  return (
    <div className="stack-xl">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow-line mono">QORECHAIN {NET.chainId.toUpperCase()} · PHASE III {TRIAL.id}</div>
          <h1>Break one subject. Leave every other arm sealed.</h1>
          <p className="hero-lead">
            Post-quantum emergency unblinding for clinical trials. Every subject stays encrypted until an enrolled investigator signs on chain.
          </p>
          <div className="row" style={{ marginTop: 24 }}>
            <button className="btn primary lg" onClick={() => onGo("console", activeSubject)}>
              Open trial console <ArrowRight size={15} aria-hidden />
            </button>
            <button className="btn secondary lg" onClick={() => onGo("attacks")}>
              <ShieldAlert size={15} aria-hidden /> Run attack lab
            </button>
          </div>
        </div>

        <div className="specimen-shell" aria-label="Interactive on-chain envelope specimen">
          <div className="specimen-bar">
            <div className="seg" role="tablist" aria-label="Specimen state">
              <button
                role="tab"
                aria-selected={mode === "sealed"}
                className={`seg-btn ${mode === "sealed" ? "active" : ""}`}
                onClick={() => { setMode("sealed"); setProbeMsg(null); }}
              >
                Sealed ({subjectLabel(sealedEnv?.subject ?? 2002)})
              </button>
              <button
                role="tab"
                aria-selected={mode === "broken"}
                className={`seg-btn ${mode === "broken" ? "active" : ""}`}
                onClick={() => { setMode("broken"); setProbeMsg(null); }}
                disabled={!brokenRec}
              >
                Broken ({subjectLabel(brokenRec?.subject ?? 2001)})
              </button>
            </div>
            <span className={`pill ${mode === "broken" ? "warn" : "ok"}`}>
              {mode === "broken" ? <LockOpen size={11} aria-hidden /> : <Lock size={11} aria-hidden />}
              {mode === "broken" ? "Re-sealed 1:1" : "Locked"}
            </span>
          </div>

          <dl className="spec-kv">
            <dt>Subject</dt>
            <dd className="mono">{subjectLabel(activeSubject)} · {TRIAL.id}</dd>
            <dt>Cipher</dt>
            <dd className="mono">{parsed ? `QoreSeal v${parsed.version} · ${parsed.mode} (${parsed.bytes} B)` : "ML-KEM-1024 + X25519"}</dd>
            <dt>Can open</dt>
            <dd className="access-row">
              {mode === "sealed" ? (
                <>
                  <span className="tag-ok"><Check size={11} aria-hidden /> Desk</span>
                  <span className="tag-ok"><Check size={11} aria-hidden /> DSMB</span>
                  <span className="tag-no"><X size={11} aria-hidden /> Site PI</span>
                </>
              ) : (
                <>
                  <span className="tag-ok"><Check size={11} aria-hidden /> {inv?.displayName ?? "Site PI"}</span>
                  <span className="tag-muted">Block #{brokenRec?.block.toString() ?? "–"}</span>
                </>
              )}
            </dd>
            <dt>Commitment</dt>
            <dd className="mono">
              {mode === "sealed" && sealedEnv
                ? <a href={txUrl(sealedEnv.tx)} target="_blank" rel="noreferrer">{short(sealedEnv.hash, 12, 8)}</a>
                : brokenRec
                  ? <a href={txUrl(brokenRec.tx)} target="_blank" rel="noreferrer">{short(brokenRec.tx, 12, 8)}</a>
                  : "–"}
            </dd>
            <dt>Armored</dt>
            <dd className="mono muted">{parsed ? parsed.armoredPreview : "qoreseal:loading…"}</dd>
          </dl>

          <div className="specimen-actions">
            <button className="btn secondary sm" disabled={!inv || (!sealedEnv && !brokenRec)} onClick={runHeroProbe}>
              <KeyRound size={13} aria-hidden />
              {mode === "sealed" ? `Try decrypt as ${inv?.displayName ?? "Site PI"}` : "Decrypt release envelope"}
            </button>
            <button className="btn ghost sm" onClick={() => onGo("console", activeSubject)}>
              Inspect in console <ArrowRight size={13} aria-hidden />
            </button>
          </div>

          {probeMsg && (
            <div className={`probe ${probeMsg.ok ? "ok" : "refused"}`} role="status">
              {probeMsg.ok ? <Check size={14} aria-hidden /> : <Lock size={14} aria-hidden />}
              <span>{probeMsg.text}</span>
            </div>
          )}
        </div>
      </section>

      <section className="arch-split">
        <div className="arch-thesis">
          <h2>Paper code-break envelopes fail silently.</h2>
          <p className="muted-lg">
            At clinical trial sites, emergency unblinding relies on physical envelopes or centralized IxRS hotlines. Neither gives sponsors or regulators cryptographic proof of who opened a record—or that the remaining arms were untouched.
          </p>
          <div className="metric-list">
            <div className="metric-row">
              <span className="metric-num mono">0</span>
              <div>
                <strong>Silent peeks</strong>
                <p>Arm envelopes use <code>ML-KEM-1024</code> addressed strictly to the unblinding desk and DSMB.</p>
              </div>
            </div>
            <div className="metric-row">
              <span className="metric-num mono">1,568 B</span>
              <div>
                <strong>Post-quantum key size</strong>
                <p>Every emergency break requires an <code>ML-DSA-87</code> signature verified on chain by <code>pqcVerify</code>.</p>
              </div>
            </div>
            <div className="metric-row">
              <span className="metric-num mono">1×</span>
              <div>
                <strong>Single-subject release</strong>
                <p><code>CodebreakLedger</code> enforces site scope (<code>OtherSite</code>) and single-use locking (<code>AlreadyBroken</code>).</p>
              </div>
            </div>
          </div>
        </div>

        <div className="trace-panel">
          <div className="trace-head">
            <span className="mono">CodebreakLedger.sol · {short(LEDGER, 8, 6)}</span>
            <a href={addrUrl(LEDGER)} target="_blank" rel="noreferrer" className="mono xs">
              Explorer <ExternalLink size={11} aria-hidden />
            </a>
          </div>
          <ol className="trace-list">
            <li>
              <span className="trace-step mono">01</span>
              <div>
                <div className="trace-fn mono">postEnvelopes(trial, subjects[40], ciphertexts)</div>
                <p>Commits <code>keccak256</code> hashes of 40 QoreSeal envelopes and emits ciphertexts on chain; <code>lock()</code> closes randomization.</p>
              </div>
            </li>
            <li>
              <span className="trace-step mono">02</span>
              <div>
                <div className="trace-fn mono">pqcKeyStatus(investigator) → 0x…0a02</div>
                <p>Precompile verifies the investigator registered an <code>ML-DSA-87</code> key with proof of possession.</p>
              </div>
            </li>
            <li>
              <span className="trace-step mono">03</span>
              <div>
                <div className="trace-fn mono">pqcVerify(pubkey, sig, breakMessage) → 0x…0a01</div>
                <p>Verifies domain-tagged request (<code>codebreak:break:v1</code>, subject, <code>keccak256(reason)</code>, nonce) before desk release.</p>
              </div>
            </li>
            <li>
              <span className="trace-step mono">04</span>
              <div>
                <div className="trace-fn mono">emit CodeBroken(trial, subject, investigator, resealed)</div>
                <p>Records immutable break proof and delivers a 1-recipient <code>ML-KEM-1024</code> release envelope to the PI.</p>
              </div>
            </li>
          </ol>
          <div className="trace-foot">
            <span className="mono xs">
              {subjects} sealed · {broken} broken · 14 Foundry + 3 Node tests passing
            </span>
            <div className="row">
              {brokenRec && (
                <a className="btn secondary sm" href={txUrl(brokenRec.tx)} target="_blank" rel="noreferrer">
                  Latest CodeBroken tx <ExternalLink size={12} aria-hidden />
                </a>
              )}
              <button className="btn ghost sm" onClick={() => onGo("ledger")}>
                Full ledger <ArrowRight size={12} aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="proof-strip">
        <div className="mono xs muted">
          DEPLOYED {short(DEPLOYMENT.deployTx, 10, 6)} · TRIAL {short(TRIAL_ID, 10, 6)} · PRECOMPILES {short(DEPLOYMENT.pqcVerify, 6, 4)} / {short(DEPLOYMENT.pqcKeyStatus, 6, 4)}
        </div>
        <div className="row">
          <a className="btn ghost sm" href={txUrl(DEPLOYMENT.deployTx)} target="_blank" rel="noreferrer">
            Deploy tx <ExternalLink size={12} aria-hidden />
          </a>
          <button className="btn secondary sm" onClick={() => onGo("console", brokenEnv?.subject ?? sealedEnv?.subject)}>
            Open binder ({subjects} subjects)
          </button>
        </div>
      </section>
    </div>
  );
}
