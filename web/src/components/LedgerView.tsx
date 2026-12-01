import { ExternalLink, ShieldCheck } from "lucide-react";
import { DEPLOYMENT, LEDGER, NET, TRIAL, TRIAL_ID, addrUrl, short, subjectLabel, txUrl, type BreakRec } from "../lib/chain";

type Entry = { displayName: string; name: string; site: string; account: string; evm?: string; cosmos?: string };

type Props = {
  entries: Entry[];
  breaks: BreakRec[];
  desk: `0x${string}` | null;
  selected: number | null;
  onInspect: (subject: number) => void;
};

export function LedgerView({ entries, breaks, desk, selected, onInspect }: Props) {
  const nameOf = (addr: string) => entries.find((e) => e.evm?.toLowerCase() === addr.toLowerCase())?.displayName ?? "";

  return (
    <div className="stack-lg">
      <section className="panel">
        <header>
          <div>
            <h3>Public Break Ledger ({breaks.length})</h3>
            <small>Every emergency unblinding emitted via <code>CodeBroken</code> events on {NET.chainId} — click a row to inspect in Console</small>
          </div>
        </header>
        {breaks.length === 0 ? (
          <div className="empty">No code has been broken. Every envelope is still sealed.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>Investigator</th>
                <th>Reason given</th>
                <th>Block / Time</th>
                <th>Transaction</th>
              </tr>
            </thead>
            <tbody>
              {[...breaks].sort((a, b) => Number(b.block - a.block)).map((b) => (
                <tr key={b.tx} className={`ledger-row ${selected === b.subject ? "active" : ""}`} onClick={() => onInspect(b.subject)}>
                  <td className="mono">{subjectLabel(b.subject)}</td>
                  <td>{nameOf(b.investigator)} <span className="mono">{short(b.investigator, 6, 4)}</span></td>
                  <td>{b.reason}</td>
                  <td><span className="mono">#{b.block.toString()}</span><br /><small className="muted">{b.at ? new Date(b.at).toLocaleString() : "–"}</small></td>
                  <td onClick={(e) => e.stopPropagation()}><a href={txUrl(b.tx)} target="_blank" rel="noreferrer" className="mono">{short(b.tx, 8, 6)}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <header>
          <div>
            <h3>On-Chain Registry & Precompile Proof</h3>
            <small>Live contract, precompiles, and enrolled trial roles on <code>{NET.chainId}</code> (EVM chain {NET.evmChainId})</small>
          </div>
          <span className="pill ok"><ShieldCheck size={12} aria-hidden /> Verified on chain</span>
        </header>
        <table>
          <thead>
            <tr>
              <th>Component / Role</th>
              <th>Address</th>
              <th>Cryptographic Binding</th>
              <th>Explorer</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>CodebreakLedger</strong></td>
              <td className="mono">{LEDGER}</td>
              <td>Deployed at block #{DEPLOYMENT.fromBlock} · Trial <code>{TRIAL.id}</code> (<code>{short(TRIAL_ID, 8, 6)}</code>)</td>
              <td><a href={addrUrl(LEDGER)} target="_blank" rel="noreferrer" className="mono">Address <ExternalLink size={11} aria-hidden /></a></td>
            </tr>
            <tr>
              <td><strong>pqcVerify precompile</strong></td>
              <td className="mono">{DEPLOYMENT.pqcVerify}</td>
              <td>Verifies <code>ML-DSA-87</code> investigator signatures inside <code>breakCode</code></td>
              <td><span className="muted">Native precompile</span></td>
            </tr>
            <tr>
              <td><strong>pqcKeyStatus precompile</strong></td>
              <td className="mono">{DEPLOYMENT.pqcKeyStatus}</td>
              <td>Checks registered <code>ML-DSA-87</code> key &amp; proof of possession</td>
              <td><span className="muted">Native precompile</span></td>
            </tr>
            {desk && (
              <tr>
                <td><strong>Unblinding Desk</strong></td>
                <td className="mono">{desk}</td>
                <td>Receives <code>ML-KEM-1024</code> envelopes · re-seals 1:1 on verified break</td>
                <td><a href={addrUrl(desk)} target="_blank" rel="noreferrer" className="mono">Address <ExternalLink size={11} aria-hidden /></a></td>
              </tr>
            )}
            {entries.map((e) => (
              <tr key={e.account}>
                <td><strong>{e.displayName}</strong> <span className="muted small">({e.name})</span></td>
                <td className="mono">{e.cosmos ?? e.evm ?? "–"}</td>
                <td>Enrolled PI (site {e.site}) · <code>ML-DSA-87</code> + <code>ML-KEM-1024</code></td>
                <td>{e.cosmos ? <a href={addrUrl(e.cosmos)} target="_blank" rel="noreferrer" className="mono">Address <ExternalLink size={11} aria-hidden /></a> : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
