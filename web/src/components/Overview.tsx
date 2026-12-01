import {
  ArrowRight, Check, ExternalLink, FileLock2, Lock, ShieldAlert, ShieldCheck, Siren, Sparkles, X,
} from "lucide-react";
import { DEPLOYMENT, LEDGER, NET, TRIAL, TRIAL_ID, addrUrl, short, subjectLabel, txUrl, type BreakRec, type Envelope } from "../lib/chain";

export type Route = "home" | "console" | "attacks" | "ledger";

type Props = {
  subjects: number;
  broken: number;
  envelopes: Envelope[];
  breaks: BreakRec[];
  onGo: (route: Route, subject?: number) => void;
};

export function Overview({ subjects, broken, envelopes, breaks, onGo }: Props) {
  const brokenSet = new Set(breaks.map((b) => b.subject));
  const sampleSealed = envelopes.find((e) => !brokenSet.has(e.subject))?.subject ?? 2017;
  const sampleBroken = breaks[0]?.subject ?? 2001;
  const latestBreak = [...breaks].sort((a, b) => Number(b.block - a.block))[0];

  return (
    <div className="stack-lg">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="pill ok"><ShieldCheck size={12} aria-hidden /> QoreChain {NET.chainId}</span>
            <span className="pill">Encrypted Apps · ML-KEM-1024 + ML-DSA-87</span>
          </div>
          <h1>Break one subject's code. Leave every other envelope sealed.</h1>
          <p className="hero-lead">
            In double-blind clinical trials, emergency unblinding still relies on tear-open paper envelopes or 3 a.m. IxRS phone calls.
            Codebreak seals every subject's treatment arm with post-quantum <code>ML-KEM-1024</code> on QoreChain, verifies emergency
            requests on chain with <code>ML-DSA-87</code>, and makes every single unblinding an immutable public record.
          </p>
          <div className="row" style={{ marginTop: 20 }}>
            <button className="btn primary lg" onClick={() => onGo("console", sampleSealed)}>
              Open Trial Console <ArrowRight size={15} aria-hidden />
            </button>
            <button className="btn secondary lg" onClick={() => onGo("attacks")}>
              <ShieldAlert size={15} aria-hidden /> Run Attack Lab
            </button>
            <button className="btn ghost lg" onClick={() => onGo("ledger")}>
              View Break Ledger
            </button>
          </div>

          <div className="hero-stats" aria-live="polite">
            <div className="stat">
              <b>{subjects || "40"}</b>
              <span>subjects sealed on chain</span>
            </div>
            <div className="stat accent-seal">
              <b>{broken}</b>
              <span>emergency breaks logged</span>
            </div>
            <div className="stat">
              <b>{TRIAL.sites.length}</b>
              <span>enrolled clinical sites</span>
            </div>
            <div className="stat">
              <b>3,535 B</b>
              <span>QoreSeal envelope size</span>
            </div>
          </div>
        </div>

        <div className="specimen">
          <div className="specimen-card">
            <div className="specimen-head">
              <span className="mono">{TRIAL.id} · PHASE III</span>
              <span className="pill ok">Live on testnet</span>
            </div>
            <div className="specimen-pair">
              <button className="binder-tile sealed" onClick={() => onGo("console", sampleSealed)}>
                <div className="tile-top">
                  <span className="mono">{subjectLabel(sampleSealed)}</span>
                  <span className="wax-lg" aria-hidden />
                </div>
                <strong>Sealed Arm Envelope</strong>
                <span>Encrypted to Desk + DSMB · Site PI refused</span>
                <span className="tile-cta">Inspect in console <ArrowRight size={12} aria-hidden /></span>
              </button>

              <button className="binder-tile opened" onClick={() => onGo("console", sampleBroken)}>
                <div className="tile-top">
                  <span className="mono">{subjectLabel(sampleBroken)}</span>
                  <span className="wax-lg broken" aria-hidden />
                </div>
                <strong>Broken Code Record</strong>
                <span>{latestBreak ? `Unblinded at block #${latestBreak.block.toString()}` : "Re-sealed 1:1 to Site PI"}</span>
                <span className="tile-cta">Tamper & verify <ArrowRight size={12} aria-hidden /></span>
              </button>
            </div>
            <div className="specimen-foot">
              <span><Lock size={12} aria-hidden /> <code>pqcVerify</code> {short(DEPLOYMENT.pqcVerify, 6, 4)}</span>
              <a href={addrUrl(LEDGER)} target="_blank" rel="noreferrer" className="mono">
                Ledger {short(LEDGER, 6, 4)} <ExternalLink size={11} aria-hidden />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="grid-2">
        <div className="card problem">
          <div className="card-head">
            <h3>Today: Paper Envelopes & 3 a.m. IxRS Calls</h3>
            <span className="pill warn">Silent-peek risk</span>
          </div>
          <ul className="compare-list">
            <li><X size={15} className="cross" aria-hidden /><span>Paper tear-open envelopes at hospital sites can be opened and quietly replaced without an immutable audit trail.</span></li>
            <li><X size={15} className="cross" aria-hidden /><span>Centralized IxRS vendors hold the full randomization table in a classical database with no cryptographic proof of who requested access.</span></li>
            <li><X size={15} className="cross" aria-hidden /><span>Classical TLS/ECDSA logs are vulnerable to <em>harvest-now, decrypt-later</em> collection over multi-year Phase III trials.</span></li>
          </ul>
        </div>

        <div className="card solution">
          <div className="card-head">
            <h3>Codebreak: Post-Quantum Trial Integrity</h3>
            <span className="pill ok">Verifiable on chain</span>
          </div>
          <ul className="compare-list">
            <li><Check size={15} className="tick" aria-hidden /><span><strong>Zero silent peeks:</strong> Arm envelopes are sealed with <code>ML-KEM-1024 + X25519</code> to the desk and DSMB only; investigators cannot decrypt any sealed subject.</span></li>
            <li><Check size={15} className="tick" aria-hidden /><span><strong>Hardware-free PQ auth:</strong> An emergency break requires the enrolled PI's <code>ML-DSA-87</code> signature, verified by QoreChain's <code>pqcVerify</code> precompile.</span></li>
            <li><Check size={15} className="tick" aria-hidden /><span><strong>Scoped single-subject release:</strong> Only the requested subject is re-sealed to the PI's registered <code>ML-KEM-1024</code> key; all 39 other subjects stay locked.</span></li>
          </ul>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h3>How One Emergency Unblinding Works</h3>
            <p className="muted small">Four cryptographic steps enforced across QoreSeal and <code>CodebreakLedger.sol</code></p>
          </div>
          <button className="btn secondary sm" onClick={() => onGo("attacks")}>
            <Sparkles size={13} aria-hidden /> Test all 5 security guards
          </button>
        </div>
        <div className="pipeline">
          <div className="pipe-step">
            <span className="step-num">01</span>
            <FileLock2 size={18} className="step-icon" aria-hidden />
            <strong>Seal at randomisation</strong>
            <p>Each arm is sealed with QoreSeal (<code>ML-KEM-1024</code>) to the desk and DSMB using registered KEM keys bound by <code>ML-DSA-87</code> cards.</p>
          </div>
          <div className="pipe-step">
            <span className="step-num">02</span>
            <Siren size={18} className="step-icon" aria-hidden />
            <strong>PI signs emergency break</strong>
            <p>The site investigator signs <code>codebreak:break:v1</code>, trial, subject, <code>keccak256(reason)</code>, and nonce in the browser with <code>ML-DSA-87</code>.</p>
          </div>
          <div className="pipe-step">
            <span className="step-num">03</span>
            <ShieldCheck size={18} className="step-icon" aria-hidden />
            <strong>Precompile verification</strong>
            <p><code>CodebreakLedger</code> checks site enrollment, single-use status, <code>pqcKeyStatus</code> proof of possession, and <code>pqcVerify</code> on chain.</p>
          </div>
          <div className="pipe-step">
            <span className="step-num">04</span>
            <Lock size={18} className="step-icon" aria-hidden />
            <strong>1-subject re-seal & audit</strong>
            <p>The desk re-seals only that arm to the PI's <code>ML-KEM-1024</code> key and logs <code>CodeBroken</code> publicly for DSMB and regulators.</p>
          </div>
        </div>
      </section>

      <section className="proof-strip">
        <div>
          <strong>Live Proof on <code>{NET.chainId}</code></strong>
          <span className="muted small">Contract <code>{short(LEDGER, 8, 6)}</code> · Trial ID <code>{short(TRIAL_ID, 8, 6)}</code></span>
        </div>
        <div className="row">
          <a className="btn secondary sm" href={txUrl(DEPLOYMENT.deployTx)} target="_blank" rel="noreferrer">
            Deploy tx <ExternalLink size={12} aria-hidden />
          </a>
          {latestBreak && (
            <a className="btn secondary sm" href={txUrl(latestBreak.tx)} target="_blank" rel="noreferrer">
              Live CodeBroken tx <ExternalLink size={12} aria-hidden />
            </a>
          )}
        </div>
      </section>
    </div>
  );
}
