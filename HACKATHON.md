# QoreChain Developer Fest — Build Before Q-Day

Source: build.qorechain.io (/prizes, /rules, /faq, /start), docs.qorechain.io/build-before-qday/workshop-3. Read 2026-12-01.

## Deadline
- Submission: **2 Dec 2026 23:59 UTC = 3 Dec 05:29 IST**. ~33 h from 1 Dec ~20:00 IST.
- Checks 3–5 Dec · jury 6–15 Dec · People's Choice vote (mainnet) 6–15 Dec · results 16 Dec · payout 17–22 Dec.
- Projects read-only after deadline (finalists may get a 48 h change request).

## Track: Encrypted Apps (team 1–4) — 1st $1,500, 2nd $750
- "Application using post-quantum encryption for QoreChain-addressed recipients."
- Required: ML-KEM-1024 encryption, registered recipient keys (MsgRegisterKEMKey), ML-DSA key binding (signed recipient card), client-side encrypt/decrypt.
- Organiser examples (avoid): private messaging, sealed-bid auction, confidential payroll, document sharing.

Stackable specials: Best AI-Native Build $500 (AI_USAGE.md + tick box) · Regional Asia-Pacific $200 · Top-Quality 7×$250 (≥70/100, only if no other prize) · People's Choice.

## Judging (same for all categories, from /faq)
| Criterion | Weight |
|---|---|
| Works as described | 25% |
| QoreChain tech usage (verified in repo and on chain) | 25% |
| Post-quantum correctness & security | 20% |
| Originality | 15% |
| Clarity, UX, docs | 15% |

## Deliverables / auto-checks
Public GitHub repo (MIT/Apache-2.0 LICENSE file) · README crediting kits/templates · featured image 16:9 ≥1200×675 · video ≤3 min · testnet `qor1…` addresses · commits dated ≥4 Nov · kits detected (keep `create-qorechain-dapp` folder; install QoreChain Build GitHub App) · every member registered (GitHub + X + QoreX testnet).

## Disqualifiers
Copied projects; multiple accounts; vote manipulation. Fresh repo with commits from 1–2 Dec is allowed by the text (commits are what's checked).

## Tech
- Chain `qorechain-diana`, EVM chain id 9800. EVM RPC https://evm-testnet.qore.host · REST https://api-testnet.qore.host · RPC https://rpc-testnet.qore.host (backup *-testnet-2).
- Faucet https://dashboard.qorechain.io/faucet (24 h) · explorer https://explore.qore.network.
- `@qorechain/qoreseal` (deriveSealKeys, buildRegisterKemKeyMessage, signRecipientCard, verifyRecipientCard, sealToAddresses, open), `@qorechain/qoresign`, `@qorechain/wallet-adapter`, `qorechain-pqc`.
- KEM key lookup: GET /qorechain/pqc/v1/kem/<address>. Precompiles: pqcVerify 0x…0a01, pqcKeyStatus 0x…0a02 (confirm via /cosmos/evm/vm/v1/params), bridge 0x…0901.
- Example: github.com/qorechain/build-before-qday/workshop-3/01-qoreseal.

## Field (collision record, searched 2026-12-01)
GitHub search "qorechain" (≈300 repos pushed since Nov) + build.qorechain.io/feed. Encrypted-ish entries already present:
messaging (Courier, Whisper, qore-seal-drop, Sealr, small-talk, letterplate), exam papers (ZeroHour, paper-trail), inheritance/wills/letters (qore-heir, q-will, lockhouse, Tabella, future-post, mizuhiki), k-of-n secrets (lockstep), sealed bids (sealedbid ×3, Peal, allot, sealbook, Hushbook), docs/deal rooms (vaultora-relay, qoredataroom, graft, QoreSeal Vault payroll), health (SealedMed Referral, PharmaWatch drug-lot reports), transcripts (Testamur), ballots (hanko), blind hiring (coldread), travel rule (travelseal), books/audit (Quaestor, veil), vuln disclosure (Patch3Q, sealed-disclosure), .env (coffer), key transparency (KagamiPQ), LLM prompts (Safe-Prompt), KYC loan tape (agama), stealth pay (bellaso).
Quality bar is high: Courier and ZeroHour have live demos, proof tables, CI, browser-signed testnet txs.

## Idea log
See bottom of chat / ~/.claude/hackathon-ideas.md. Scores: Demo×2, Diff, Fit, Feasible, Story×2 (max 35).

| # | Idea | Domain | Mechanism | Verdict |
|---|---|---|---|---|
| 1 | **Codebreak** — emergency unblinding for drug trials: each subject's arm sealed; site PI files ML-DSA-signed unblind request on chain, gets only that subject's arm re-sealed to them; DSMB sees every break | Pharma / clinical trials | per-item envelopes + signed on-chain break-glass log | kept 30/35 |
| 2 | **Rx-once** — Schedule H1 prescription sealed to patient + chosen chemist, dispensed once; second chemist sees "already dispensed" | Pharmacy | sealed doc + spend-once registry with pqcVerify on doctor signature | kept 29/35 |
| 3 | **Re-seal** — harvest-now-decrypt-later migration: find RSA/ECIES-wrapped files, re-wrap to recipients' ML-KEM keys, on-chain migration receipt | Dev/security tooling | bulk key re-wrap | kept-weak 24/35 (devtool demo, judges ≈ all crypto people though) |
| 4 | POSH complaint box — complaint sealed to Internal Committee, 2-of-3 open, filing receipt can't be buried | Workplace | timestamped threshold filing | killed (lockstep k-of-n; whistle shapes) |
| 5 | Exam paper time-lock | Education | time-lock | killed (ZeroHour, paper-trail) |
| 6 | Nominee / family asset map with guardians | Family finance | Shamir to guardians | killed (qore-heir, lockhouse, q-will, lockstep) |
| 7 | Leak-traced screeners (per-recipient fingerprinted copies) | Media | fingerprinted per-recipient seal | killed (paper-trail "canary copies"; fingerprint not PQ) |
| 8 | Purpose-bound Aadhaar copy for landlords | Housing/identity | purpose-string doc share | killed (document sharing = organiser example; lockhouse/vaultora) |
| 9 | Matrimonial bio-data mutual reveal | Social | double opt-in reveal | killed (crush-match shape; coldread neighbour) |
| 10 | Sealed formulation per batch to contract manufacturer | Manufacturing | per-batch keys | killed (no visible moment) |

## Gates
### Codebreak
1. Sponsor data path: PI/monitor/DSMB keys registered via MsgRegisterKEMKey; every arm envelope sealed with QoreSeal to registered ML-KEM keys after verifyRecipientCard; unblind request = ML-DSA-87-signed tx, signature checked by pqcVerify in an EVM `UnblindLog` contract; re-sealed envelope hash posted on chain. All writes on diana.
2. Collision: searched GitHub "qorechain" + unblind/clinical/trial/pharmacy, feed: none. Neighbour PharmaWatch (pharmacy drug-lot reports) — different mechanism.
3. Judge click: "Emergency: unblind subject 017" → that PI's browser opens "Arm B — 10 mg"; ledger shows 1 of 24 broken with reason + explorer link; "Try opening 018" with PI key → refused.
4. Specific user: site principal investigator at a Phase III trial site who today holds a box of paper sealed envelopes (ICH E6) or calls the IxRS line at 3 a.m.
Honest limit: the re-seal step is done by a sponsor "unblinding desk" key (as real IxRS does); trust in that desk is not removed, only every use made visible.

### Rx-once
1. Sponsor data path: doctor ML-DSA-87 key signs Rx hash (pqcVerify on chain); Rx sealed with QoreSeal to patient + chemist registered keys; `Dispense` contract marks hash spent.
2. Collision: searched "qorechain prescription/pharmacy": PharmaWatch (lot reports) only. Outside QoreChain, blockchain e-prescription is a known demo (several 2018–2023 papers/startups).
3. Judge click: Chemist A opens & dispenses ✓; Chemist B scans the same Rx → "Already dispensed 14:02 by Chemist A".
4. Specific user: Indian chemist who must keep a Schedule H1 register for codeine syrups / alprazolam.
Weakness: the encryption is half the story; spend-once is the hook (fit to Encrypted Apps is sideways).
