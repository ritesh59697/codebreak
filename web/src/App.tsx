import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check, X, Loader2, ShieldAlert, Lock, LockOpen, ExternalLink, FileWarning, KeyRound, RefreshCw, Siren, Github,
  ShieldCheck, ChevronDown, House, ClipboardList, Landmark,
} from "lucide-react";
import {
  TRIAL, TRIAL_ID, LEDGER, RELEASE_PURPOSE, DEPLOYMENT, NET, loadTrial, loadInvestigator, keyStatus, tryOpen, openResealed, breakMessage,
  signBreak, strangerKey, requestBreak, simulateBreak, tamper, inspectEnvelope, subjectLabel, short, txUrl, addrUrl,
  type Investigator, type Envelope, type BreakRec,
} from "./lib/chain";
import { Overview, type Route } from "./components/Overview";
import { AttackLab } from "./components/AttackLab";
import { LedgerView } from "./components/LedgerView";

type Trial = Awaited<ReturnType<typeof loadTrial>>;
type Keys = Awaited<ReturnType<typeof keyStatus>>;
type Entry = { mnemonic: string; displayName: string; name: string; site: string; account: string; evm?: string; cosmos?: string };
type Filter = "all" | "sealed" | "broken";

const REASONS = [
  "Anaphylaxis: treating team must know whether active drug was given",
  "Suspected overdose: dose-specific antidote decision",
  "Serious adverse event: treatment depends on study drug exposure",
  "Pregnancy: counselling depends on exposure",
];
const CUSTOM_REASON = "__custom__";
const REPO = import.meta.env.VITE_REPO_URL || "https://github.com/ritesh59697/codebreak";

function parseHash(): Route {
  const path = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  if (path === "console" || path === "attacks" || path === "ledger") return path;
  return "home";
}

export function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [who, setWho] = useState(0);
  const [inv, setInv] = useState<Investigator | null>(null);
  const [keys, setKeys] = useState<Keys | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = useCallback((next: Route, subject?: number) => {
    if (subject !== undefined) {
      setFilter("all");
      setSelected(subject);
    }
    window.location.hash = next === "home" ? "#/" : `#/${next}`;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const refresh = useCallback(async () => {
    try { setTrial(await loadTrial()); setError(null); } catch (e) { setError(`Could not reach the QoreChain testnet: ${(e as Error).message}`); }
  }, []);

  useEffect(() => { refresh(); fetch("/demo/investigators.json").then((r) => r.json()).then((j) => setEntries(j.investigators)); }, [refresh]);
  useEffect(() => {
    if (!entries[who]) return;
    setInv(null); setKeys(null); setSelected(null);
    loadInvestigator(entries[who]).then(async (i) => { setInv(i); setKeys(await keyStatus(i)); });
  }, [entries, who]);

  const bySubject = useMemo(() => new Map(trial?.breaks.map((b) => [b.subject, b]) ?? []), [trial]);

  const picks = useMemo(() => {
    if (!trial) return { mineSealed: null as number | null, otherSealed: null as number | null, firstBroken: null as number | null };
    const sorted = [...trial.envelopes].sort((a, b) => a.subject - b.subject);
    const site = keys?.site;
    const mineSealed = sorted.find((e) => !bySubject.has(e.subject) && (!site || Math.floor(e.subject / 1000) === site))?.subject ?? null;
    const otherSealed = sorted.find((e) => !bySubject.has(e.subject) && site && Math.floor(e.subject / 1000) !== site)?.subject ?? null;
    const firstBroken = sorted.find((e) => bySubject.has(e.subject))?.subject ?? null;
    return { mineSealed, otherSealed, firstBroken };
  }, [trial, keys, bySubject]);

  useEffect(() => {
    if (selected === null && trial) {
      const initial = picks.mineSealed ?? picks.firstBroken ?? trial.envelopes[0]?.subject ?? null;
      if (initial !== null) setSelected(initial);
    }
  }, [selected, trial, picks]);

  const env = trial?.envelopes.find((e) => e.subject === selected) ?? null;

  const tabs: { id: Route; label: string; icon: typeof House }[] = [
    { id: "home", label: "Overview", icon: House },
    { id: "console", label: "Trial console", icon: ClipboardList },
    { id: "attacks", label: "Attack lab", icon: ShieldAlert },
    { id: "ledger", label: "Break ledger", icon: Landmark },
  ];

  return (
    <div className="wrap">
      <header className="top">
        <a className="brand" href="#/" onClick={(e) => { e.preventDefault(); go("home"); }}>
          <svg width="40" height="40" viewBox="0 0 32 32" aria-hidden><rect x="3" y="7" width="26" height="18" rx="2" fill="#E8D9B5" stroke="#5B4A2E" strokeWidth="1.5"/><path d="M3 9l13 9 13-9" fill="none" stroke="#5B4A2E" strokeWidth="1.5"/><circle cx="16" cy="18" r="4" fill="#A3261C"/></svg>
          <div><h1>Codebreak</h1><p>Emergency unblinding on QoreChain · {NET.chainId}</p></div>
        </a>

        <nav className="nav" aria-label="Main navigation">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} className={`nav-tab ${route === t.id ? "active" : ""}`} aria-current={route === t.id ? "page" : undefined} onClick={() => go(t.id)}>
                <Icon size={14} aria-hidden />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="net">
          <a className="pill" href={addrUrl(LEDGER)} target="_blank" rel="noreferrer">ledger {short(LEDGER, 6, 4)} <ExternalLink size={12} aria-hidden /></a>
          <a className="pill" href={REPO} target="_blank" rel="noreferrer"><Github size={12} aria-hidden /> source</a>
        </div>
      </header>

      {error && <div className="result err" role="alert" style={{ marginBottom: 20 }}>{error} <button className="btn secondary sm" onClick={refresh}><RefreshCw size={14} aria-hidden /> Retry</button></div>}

      {route === "home" && (
        <Overview
          subjects={trial?.subjects ?? 40}
          broken={trial?.broken ?? 0}
          envelopes={trial?.envelopes ?? []}
          breaks={trial?.breaks ?? []}
          onGo={go}
        />
      )}

      {route === "attacks" && (
        <AttackLab
          inv={inv}
          desk={trial?.desk ?? null}
          envelopes={trial?.envelopes ?? []}
          breaks={trial?.breaks ?? []}
          site={keys?.site ?? 2}
        />
      )}

      {route === "ledger" && (
        <LedgerView
          entries={entries}
          breaks={trial?.breaks ?? []}
          desk={trial?.desk ?? null}
          selected={selected}
          onInspect={(subject) => go("console", subject)}
        />
      )}

      {route === "console" && (
        <>
          <section className="tour" aria-label="Judge quick tour">
            <div className="tour-copy">
              <strong>Judge in 60 seconds</strong>
              <span>Test live refusals and post-quantum unblinding against <code>qorechain-diana</code> with zero wallet setup:</span>
            </div>
            <div className="tour-actions">
              {picks.mineSealed !== null && (
                <button className="btn secondary sm" onClick={() => { setFilter("all"); setSelected(picks.mineSealed); }}>
                  1 · Sealed subject ({subjectLabel(picks.mineSealed)})
                </button>
              )}
              {picks.otherSealed !== null && (
                <button className="btn secondary sm" onClick={() => { setFilter("all"); setSelected(picks.otherSealed); }}>
                  2 · Cross-site guard ({subjectLabel(picks.otherSealed)})
                </button>
              )}
              {picks.firstBroken !== null && (
                <button className="btn secondary sm" onClick={() => { setFilter("all"); setSelected(picks.firstBroken); }}>
                  3 · Broken &amp; tamper check ({subjectLabel(picks.firstBroken)})
                </button>
              )}
            </div>
          </section>

          <div className="grid">
            <div>
              <section className="panel">
                <header>
                  <div>
                    <h3>{TRIAL.id} code-break envelopes</h3>
                    <small>{TRIAL.synthetic}</small>
                  </div>
                  {trial && (
                    <div className="filters" role="group" aria-label="Filter envelopes">
                      <button className={`filter ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>All ({trial.envelopes.length})</button>
                      <button className={`filter ${filter === "sealed" ? "active" : ""}`} onClick={() => setFilter("sealed")}>Sealed ({trial.envelopes.length - trial.breaks.length})</button>
                      <button className={`filter ${filter === "broken" ? "active" : ""}`} onClick={() => setFilter("broken")}>Broken ({trial.breaks.length})</button>
                    </div>
                  )}
                </header>
                <div className="body">
                  {!trial && !error && <div className="loading"><Loader2 className="spin" size={18} aria-hidden /> Reading envelopes from the chain…</div>}
                  {trial && TRIAL.sites.map((s) => {
                    const list = trial.envelopes
                      .filter((e) => Math.floor(e.subject / 1000) === Number(s.code))
                      .filter((e) => filter === "all" ? true : filter === "broken" ? bySubject.has(e.subject) : !bySubject.has(e.subject))
                      .sort((a, b) => a.subject - b.subject);
                    return (
                      <div className="site" key={s.code}>
                        <h4>{s.name} · {s.displayName}{keys && keys.site === Number(s.code) && <span className="pill ok">your site</span>}</h4>
                        {list.length === 0
                          ? <div className="empty-inline">No {filter} envelopes at this site.</div>
                          : (
                            <div className="envs">
                              {list.map((e) => {
                                const broken = bySubject.has(e.subject);
                                const mine = keys?.site === Math.floor(e.subject / 1000);
                                return (
                                  <button key={e.subject} className={`env ${broken ? "broken" : ""} ${selected === e.subject ? "selected" : ""} ${mine ? "" : "other"}`}
                                    onClick={() => setSelected(e.subject)} aria-pressed={selected === e.subject}
                                    aria-label={`Subject ${subjectLabel(e.subject)}, ${broken ? "code broken" : "sealed"}`}>
                                    <span className="n">{subjectLabel(e.subject)}</span>
                                    <span className="wax" aria-hidden />
                                  </button>
                                );
                              })}
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="panel ledger">
                <header><h3>Break ledger</h3><small>Every unblinding, read from <code>CodeBroken</code> events (click a row to inspect)</small></header>
                {trial && trial.breaks.length === 0 && <div className="empty">No code has been broken. Every envelope is still sealed.</div>}
                {trial && trial.breaks.length > 0 && (
                  <table>
                    <thead><tr><th>Subject</th><th>Investigator</th><th>Reason given</th><th>Block / Time</th><th>Transaction</th></tr></thead>
                    <tbody>
                      {[...trial.breaks].sort((a, b) => Number(b.block - a.block)).map((b) => (
                        <tr key={b.tx} className={`ledger-row ${selected === b.subject ? "active" : ""}`} onClick={() => setSelected(b.subject)}>
                          <td className="mono">{subjectLabel(b.subject)}</td>
                          <td>{investigatorName(entries, b.investigator, inv)} <span className="mono">{short(b.investigator, 6, 4)}</span></td>
                          <td>{b.reason}</td>
                          <td><span className="mono">#{b.block.toString()}</span><br /><small className="muted">{b.at ? new Date(b.at).toLocaleString() : "–"}</small></td>
                          <td onClick={(e) => e.stopPropagation()}><a href={txUrl(b.tx)} target="_blank" rel="noreferrer" className="mono">{short(b.tx, 8, 6)}</a></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>

            <aside className="side">
              <section className="panel">
                <header><h3>You are the investigator</h3><small>keys live in this browser</small></header>
                <div className="body who">
                  {entries.length > 1 && (
                    <select value={who} onChange={(e) => setWho(Number(e.target.value))} aria-label="Choose investigator">
                      {entries.map((e, i) => <option key={e.account} value={i}>{e.displayName} · {e.name}</option>)}
                    </select>
                  )}
                  {!inv && <div className="loading"><Loader2 className="spin" size={18} aria-hidden /> Deriving keys…</div>}
                  {inv && (
                    <>
                      <div className="name">{inv.displayName}</div>
                      <dl className="kv">
                        <dt>Account</dt><dd><a className="mono" href={addrUrl(inv.cosmos)} target="_blank" rel="noreferrer">{short(inv.cosmos, 10, 6)}</a></dd>
                        <dt>ML-DSA-87</dt><dd>{keys ? <Status ok={keys.pq && keys.pqMine} text={keys.pq ? `on chain, ${keys.pqBytes} B` : "not registered"} /> : "…"}</dd>
                        <dt>Possession</dt><dd>{keys ? <Status ok={keys.pqProven} text={keys.pqProven ? "proven on chain" : "unproven"} /> : "…"}</dd>
                        <dt>ML-KEM-1024</dt><dd>{keys ? <Status ok={keys.kem && keys.kemMine} text={keys.kem ? `on chain, ${keys.kemBytes} B` : "not registered"} /> : "…"}</dd>
                        <dt>Card binding</dt><dd>{keys ? <Status ok={keys.cardValid} text={keys.cardValid ? "ML-DSA card verified" : "mismatch"} /> : "…"}</dd>
                        <dt>Enrolled</dt><dd>{keys ? <Status ok={keys.site > 0} text={keys.site ? `site ${String(keys.site).padStart(2, "0")}` : "no"} /> : "…"}</dd>
                      </dl>
                      <p className="note">A synthetic testnet investigator. Its key is public on purpose so anyone can try an unblinding. Never publish a real key.</p>
                    </>
                  )}
                </div>
              </section>

              {inv && keys && trial && (
                selected === null || !env
                  ? <section className="panel"><div className="body empty">Pick a subject's envelope to act on it.</div></section>
                  : <SubjectPanel key={`${inv.evm}-${selected}`} inv={inv} keys={keys} env={env} brk={bySubject.get(selected) ?? null} desk={trial.desk} onDone={refresh} />
              )}
            </aside>
          </div>
        </>
      )}

      <footer className="foot">
        <span>Codebreak · built for QoreChain Build Before Q-Day (Encrypted Apps) · testnet only, nothing here has value</span>
        <span>Ledger deployed in <a href={txUrl(DEPLOYMENT.deployTx)} target="_blank" rel="noreferrer" className="mono">{short(DEPLOYMENT.deployTx, 8, 6)}</a> · trial id <span className="mono">{short(TRIAL_ID, 8, 6)}</span></span>
      </footer>
    </div>
  );
}

function investigatorName(entries: Entry[], addr: string, inv: Investigator | null) {
  const match = entries.find((e) => e.evm?.toLowerCase() === addr.toLowerCase());
  if (match) return match.displayName;
  if (inv && inv.evm.toLowerCase() === addr.toLowerCase()) return inv.displayName;
  return "";
}

function Status({ ok, text }: { ok: boolean; text: string }) {
  return <>{ok ? <Check size={14} className="tick" aria-hidden /> : <X size={14} className="cross" aria-hidden />}<span>{text}</span></>;
}

type Step = { text: string; state: "pending" | "running" | "done" | "failed" };

function SubjectPanel({ inv, keys, env, brk, desk, onDone }: { inv: Investigator; keys: Keys; env: Envelope; brk: BreakRec | null; desk: `0x${string}`; onDone: () => void }) {
  const label = subjectLabel(env.subject);
  const mySite = keys.site === Math.floor(env.subject / 1000);
  const [reasonChoice, setReasonChoice] = useState(REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [result, setResult] = useState<JSX.Element | null>(null);

  const reason = reasonChoice === CUSTOM_REASON ? customReason.trim() : reasonChoice;
  const mineBroken = brk && brk.investigator.toLowerCase() === inv.evm.toLowerCase();
  const parsedArm = useMemo(() => inspectEnvelope(env.bytes), [env.bytes]);
  const parsedRelease = useMemo(() => (brk ? inspectEnvelope(brk.resealed) : null), [brk]);

  function attemptOpen() {
    const r = tryOpen(inv, env.bytes, TRIAL.purpose);
    setResult(r.ok
      ? <Reveal arm={r.arm} note="Opened with your key." />
      : <div className="result refused" role="status"><strong><Lock size={14} aria-hidden /> Your key can't open this envelope.</strong>
          <div>It is sealed to the unblinding desk and the DSMB only ({r.code}). The ciphertext is public on chain; reading it needs one of their ML-KEM-1024 keys.</div>
          <div className="meta">Envelope {env.bytes.length} bytes · hash <span className="mono">{short(env.hash, 10, 8)}</span> · <a href={txUrl(env.tx)} target="_blank" rel="noreferrer">posted in tx</a></div></div>);
  }

  function attemptTamper() {
    if (!brk) return;
    const r = tryOpen(inv, tamper(brk.resealed), RELEASE_PURPOSE);
    setResult(<div className="result refused" role="status"><strong><FileWarning size={14} aria-hidden /> One bit changed: refused.</strong>
      <div>{r.ok ? "It opened (this should never happen)." : `The envelope is authenticated, so any change is caught (${r.code}).`}</div></div>);
  }

  function openMine() {
    if (!brk) return;
    const r = tryOpen(inv, brk.resealed, RELEASE_PURPOSE);
    setResult(r.ok ? <Reveal arm={r.arm} note="Re-opened from the release envelope on chain." tx={brk.tx} /> : <div className="result err">Could not open: {r.code}</div>);
  }

  async function runContractGuardTest(kind: "otherSite" | "doubleBreak") {
    setBusy(true); setSteps([]); setResult(null);
    try {
      const testReason = reason || "Judge verification: guard test";
      const { msg } = await breakMessage(inv, env.subject, testReason);
      const signature = signBreak(inv.pq.secretKey, msg);
      const sim = await simulateBreak(desk, env.subject, inv.evm, testReason, signature);
      setResult(
        <div className="result refused" role="status">
          <strong><ShieldAlert size={14} aria-hidden /> {kind === "otherSite" ? "Cross-site break refused on chain." : "Second break refused on chain."}</strong>
          <div>Signed a real ML-DSA-87 request and simulated <code>breakCode</code> via <code>eth_call</code> as the desk.</div>
          <div>Contract reverted with: <code>{sim.reverted ? sim.error : "unexpectedly accepted"}</code></div>
          <div className="meta">{kind === "otherSite" ? `Subject ${label} belongs to another trial site.` : `Subject ${label} can only be unblinded once.`}</div>
        </div>
      );
    } catch (e) {
      setResult(<div className="result err" role="alert">{(e as Error).message}</div>);
    } finally { setBusy(false); }
  }

  async function run(forged: boolean) {
    if (!forged && !reason) {
      setResult(<div className="result err" role="alert">Enter an emergency reason (1–200 characters) before unblinding.</div>);
      return;
    }
    const activeReason = reason || REASONS[0];
    setBusy(true); setResult(null);
    const s: Step[] = [
      { text: forged ? "Sign with a key the chain has never seen" : "Sign subject, reason and nonce with your ML-DSA-87 key", state: "running" },
      { text: "Desk checks enrolment, site, signature and your recipient card", state: "pending" },
      { text: "Contract verifies the signature with pqcVerify and records the break", state: "pending" },
      { text: "Open the release envelope with your ML-KEM-1024 key", state: "pending" },
    ];
    const upd = (i: number, state: Step["state"]) => { s[i] = { ...s[i], state }; if (state === "done" && s[i + 1]) s[i + 1] = { ...s[i + 1], state: "running" }; setSteps([...s]); };
    setSteps([...s]);
    try {
      const { msg } = await breakMessage(inv, env.subject, activeReason);
      const signature = signBreak(forged ? strangerKey().secretKey : inv.pq.secretKey, msg);
      upd(0, "done");
      if (forged) {
        const sim = await simulateBreak(desk, env.subject, inv.evm, activeReason, signature);
        let deskSays = "";
        try { await requestBreak({ subject: env.subject, investigator: inv.evm, reason: activeReason, signature, card: inv.card }); deskSays = "accepted (should never happen)"; }
        catch (e) { deskSays = (e as Error).message; }
        upd(1, "failed");
        setResult(<div className="result refused" role="status"><strong><ShieldAlert size={14} aria-hidden /> Forged request refused twice.</strong>
          <div>Desk: {deskSays}.</div>
          <div>Contract (eth_call as the desk): {sim.reverted ? <code>{sim.error}</code> : "would accept"}.</div>
          <div className="meta">Nothing was written. Subject {label} stays sealed.</div></div>);
        return;
      }
      const res = await requestBreak({ subject: env.subject, investigator: inv.evm, reason: activeReason, signature, card: inv.card });
      upd(1, "done"); upd(2, "done");
      const opened = openResealed(inv, res.resealed);
      if (!opened.ok) throw new Error(`release envelope did not open: ${opened.code}`);
      upd(3, "done");
      setResult(<Reveal arm={opened.arm} note={`Unblinded by ${inv.displayName}. Recorded at block ${res.block}.`} tx={res.tx} />);
      onDone();
    } catch (e) {
      const i = s.findIndex((x) => x.state === "running");
      if (i >= 0) upd(i, "failed");
      setResult(<div className="result err" role="alert">{(e as Error).message}</div>);
    } finally { setBusy(false); }
  }

  return (
    <section className="panel action">
      <header>
        <h3>Subject {label}</h3>
        <span className={`pill ${brk ? "warn" : "ok"}`}>{brk ? "code broken" : "sealed"}</span>
      </header>
      <div className="body">
        {brk ? (
          <>
            <p className="note">Broken {brk.at ? new Date(brk.at).toLocaleString() : ""}. Reason on record: {brk.reason}</p>
            <div className="row" style={{ marginTop: 12 }}>
              {mineBroken && <button className="btn secondary" onClick={openMine}><LockOpen size={14} aria-hidden /> Open my release envelope</button>}
              <button className="btn secondary" onClick={attemptTamper}><FileWarning size={14} aria-hidden /> Tamper with it</button>
              <button className="btn secondary" disabled={busy} onClick={() => runContractGuardTest("doubleBreak")}><ShieldAlert size={14} aria-hidden /> Test double break</button>
              <a className="btn secondary" href={txUrl(brk.tx)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden /> Break tx</a>
            </div>
          </>
        ) : (
          <>
            <button className="btn secondary block" onClick={attemptOpen}><KeyRound size={14} aria-hidden /> Try to open it with my key</button>
            {mySite ? (
              <>
                <label htmlFor="reason">Emergency reason (public, on chain)</label>
                <select id="reason" value={reasonChoice} onChange={(e) => setReasonChoice(e.target.value)}>
                  {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  <option value={CUSTOM_REASON}>Custom emergency reason…</option>
                </select>
                {reasonChoice === CUSTOM_REASON && (
                  <textarea
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    maxLength={200}
                    placeholder="Enter clinical reason (hashed with keccak256 and signed with ML-DSA-87)..."
                    aria-label="Custom emergency reason"
                    style={{ marginTop: 8 }}
                  />
                )}
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="btn primary" disabled={busy} onClick={() => run(false)}>
                    {busy ? <Loader2 size={14} className="spin" aria-hidden /> : <Siren size={14} aria-hidden />} Unblind subject {label}
                  </button>
                  <button className="btn secondary" disabled={busy} onClick={() => run(true)}><ShieldAlert size={14} aria-hidden /> Forge a request</button>
                </div>
                <p className="note" style={{ marginTop: 10 }}>Unblinding writes a real testnet transaction and can't be undone: this subject's code stays broken.</p>
              </>
            ) : (
              <>
                <p className="note" style={{ marginTop: 12 }}>This subject belongs to another site. The contract refuses breaks across sites (<code>OtherSite</code>).</p>
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="btn secondary" disabled={busy} onClick={() => runContractGuardTest("otherSite")}>
                    {busy ? <Loader2 size={14} className="spin" aria-hidden /> : <ShieldAlert size={14} aria-hidden />} Test cross-site break (eth_call)
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {steps.length > 0 && (
          <ul className="steps" aria-live="polite">
            {steps.map((st, i) => (
              <li key={i} className={st.state === "pending" ? "pending" : ""}>
                {st.state === "running" ? <Loader2 size={14} className="spin" aria-hidden /> : st.state === "done" ? <Check size={14} className="tick" aria-hidden /> : st.state === "failed" ? <X size={14} className="cross" aria-hidden /> : <span style={{ width: 14 }} />}
                <span>{st.text}</span>
              </li>
            ))}
          </ul>
        )}
        {result}

        <details className="proof">
          <summary><ShieldCheck size={14} aria-hidden /> Cryptographic proof &amp; QoreSeal inspection <ChevronDown size={14} className="chev" aria-hidden /></summary>
          <dl className="kv proof-kv">
            <dt>Arm envelope</dt>
            <dd>QoreSeal v{parsedArm.version} · {parsedArm.mode} ({parsedArm.bytes} B)</dd>
            <dt>Recipients</dt>
            <dd>{parsedArm.recipients.length} (desk + DSMB · {parsedArm.recipients[0]?.mlkemBytes ?? 1568} B ML-KEM-1024 each)</dd>
            <dt>Hints</dt>
            <dd className="mono">{parsedArm.recipients.map((r) => short(r.hint, 8, 4)).join(", ")}</dd>
            <dt>Commitment</dt>
            <dd><a className="mono" href={txUrl(env.tx)} target="_blank" rel="noreferrer">{short(env.hash, 10, 8)}</a></dd>
            {parsedRelease && brk && (
              <>
                <dt>Release env</dt>
                <dd>QoreSeal v{parsedRelease.version} · {parsedRelease.recipients.length} recipient ({parsedRelease.bytes} B)</dd>
              </>
            )}
            <dt>Precompiles</dt>
            <dd className="mono">pqcVerify {short(DEPLOYMENT.pqcVerify, 6, 4)} · status {short(DEPLOYMENT.pqcKeyStatus, 6, 4)}</dd>
            <dt>Armored</dt>
            <dd className="mono">{parsedArm.armoredPreview}</dd>
          </dl>
        </details>
      </div>
    </section>
  );
}

function Reveal({ arm, note, tx }: { arm: { subject: string; treatment: string; detail: string; kit: string; arm: string }; note: string; tx?: string }) {
  return (
    <div className="result reveal" role="status">
      <div style={{ fontSize: 12, color: "var(--seal)", fontWeight: 600 }}>SUBJECT {arm.subject} · ARM {arm.arm}</div>
      <div className="arm">{arm.treatment}</div>
      <div>{arm.detail} · kit <span className="mono">{arm.kit}</span></div>
      <div className="meta">{note} {tx && <a href={txUrl(tx)} target="_blank" rel="noreferrer">View the break on the explorer</a>}</div>
    </div>
  );
}
