# Codebreak

**Emergency unblinding for blinded clinical trials, on QoreChain (`qorechain-diana` testnet).**

Built for **Build Before Q-Day: The QoreChain Developer Fest** (**Encrypted Apps** track + **Best AI-Native Build**).

* **Live Demo:** https://codebreak-tawny.vercel.app
* **Demo Video:** https://youtu.be/vOHh9O_hHA0

---

## Why Codebreak Exists

In a double-blind randomized clinical trial, neither the patient nor the site Principal Investigator (PI) knows which treatment arm a subject is on. In a medical emergency (anaphylaxis, suspected overdose, serious adverse event), the site PI must unblind **that one subject** immediately while leaving every other subject sealed — and the sponsor, Data and Safety Monitoring Board (DSMB), and regulators must be able to audit every break after the fact.

Codebreak replaces paper tear-open envelopes and 3 a.m. IxRS phone calls with post-quantum cryptography on QoreChain:

1. **Sealed at randomization (`ML-KEM-1024`):** Each subject's treatment arm is sealed with **QoreSeal** (`ML-KEM-1024` + `X25519`) to the unblinding desk and the DSMB, using their on-chain registered encryption keys (`MsgRegisterKEMKey`) bound by `ML-DSA-87`-signed recipient cards. The ciphertexts are emitted in `EnvelopeSealed` events and their `keccak256` hashes are stored in `CodebreakLedger`. Site investigators cannot open any arm envelope.
2. **Signed emergency request (`ML-DSA-87`):** When an emergency occurs, the site PI signs a domain-separated request (`codebreak:break:v1`, chain ID, contract address, trial ID, subject ID, investigator address, `keccak256(reason)`, and per-investigator nonce) in the browser using their `ML-DSA-87` key.
3. **Verified on chain (`pqcKeyStatus` + `pqcVerify`):** `CodebreakLedger.breakCode` checks site enrollment, checks that the subject belongs to the investigator's site, verifies that the subject has not already been unblinded, reads the investigator's `ML-DSA-87` key and proof-of-possession status from QoreChain's `pqcKeyStatus` precompile (`0x...0a02`), and verifies the `ML-DSA-87` signature via `pqcVerify` (`0x...0a01`).
4. **Single-subject re-seal & public audit trail:** Only after verification succeeds, the unblinding desk opens that single subject's envelope, re-seals it exclusively to the investigator's registered `ML-KEM-1024` key (`codebreak-release/v1`), and records `CodeBroken` on chain. Every other subject stays sealed, and any 1-bit tamper on a release envelope is rejected by authenticated decryption.

---

## Honest Scope & Trust Model

* **What this guarantees:** No investigator can silently peek at an arm; no forged signature, replayed nonce, cross-site request, or double unblinding can pass; and the desk cannot record a break without an investigator's on-chain verified `ML-DSA-87` signature.
* **What it does not remove:** Because the desk holds a decryption key to re-seal arms on emergency, trust in the unblinding desk's confidentiality is not eliminated (just as in real-world IxRS systems) — instead, every single break is made public, investigator-authorized, and single-subject scoped.
* **Synthetic data only:** Trial `CBK-301` (40 subjects across Site 02 · Pune and Site 05 · Accra) and the investigator mnemonics in `web/public/demo/investigators.json` are 100% synthetic testnet data. Never publish real keys.

---

## Live Testnet Deployment (`qorechain-diana`, EVM Chain ID `9800`)

| Component | Address / Hash | Explorer |
|---|---|---|
| `CodebreakLedger` | `0x7a139eb54695b97786715123b88b39e2bd9c6f59` | [Address](https://explore.qore.network/address/0x7a139eb54695b97786715123b88b39e2bd9c6f59) |
| Deploy transaction | `0x2f27019b053962ab9f8919f3a13993717d1b2349d8080fde94fc9cdcec3a8192` | [Tx](https://explore.qore.network/tx/0x2f27019b053962ab9f8919f3a13993717d1b2349d8080fde94fc9cdcec3a8192) |
| `pqcVerify` precompile | `0x0000000000000000000000000000000000000a01` | — |
| `pqcKeyStatus` precompile | `0x0000000000000000000000000000000000000a02` | — |
| Desk account | `qor1t04qqt548x7r066facqsj59yg56wgyy4twdum0` (`0x5Bea002E9539Bc37eb49ee010950a44534e41095`) | [Address](https://explore.qore.network/address/qor1t04qqt548x7r066facqsj59yg56wgyy4twdum0) |
| PI Site 02 · Pune (`Dr. A. Rao`) | `qor1kmqq7n9wn4zk75ag9w5vp8y2n0chyp42qeqjcq` (`0xB6C00f4CAe9D456f53a82BA8c09c8a9BF17206aa`) | [Address](https://explore.qore.network/address/qor1kmqq7n9wn4zk75ag9w5vp8y2n0chyp42qeqjcq) |
| PI Site 05 · Accra (`Dr. K. Mensah`) | `qor1qdlr87tpd99acjm6f947csc54fltlmftxeftg7` (`0x037E33f961694bdC4b7a496BEc4314aa7EBfEd2B`) | [Address](https://explore.qore.network/address/qor1qdlr87tpd99acjm6f947csc54fltlmftxeftg7) |
| DSMB | `qor1avqwlc0jzsgzwwdmkcfu2n9hu8vgdl37j7tr4w` (`0xeB00EfE1F214102739bbb613C54CB7e1D886FE3E`) | [Address](https://explore.qore.network/address/qor1avqwlc0jzsgzwwdmkcfu2n9hu8vgdl37j7tr4w) |
| Trial `CBK-301` create + lock | `0x8f872a384fd7883a693c4a6886f2636698b8ed75aed889e1de289f718035633a` · `0xa13179d166cc283b34765c411e6b7d9256031f02c6ca3e5c2f3b8d00b2b41672` | [Lock Tx](https://explore.qore.network/tx/0xa13179d166cc283b34765c411e6b7d9256031f02c6ca3e5c2f3b8d00b2b41672) |
| Live E2E `CodeBroken` (`02-001`) | `0x996d2e99b833f80c7ce0357fed53099a672c0e91fd53cb8d4271fcb0b9a447ac` (Block `11087822`) | [Break Tx](https://explore.qore.network/tx/0x996d2e99b833f80c7ce0357fed53099a672c0e91fd53cb8d4271fcb0b9a447ac) |

---

## Repository Structure

```text
├── contracts/
│   ├── src/CodebreakLedger.sol          # Trial registry, envelope hashes, pqcVerify break log
│   ├── src/interfaces/IQorePQC.sol      # QoreChain PQC precompile interface
│   └── test/CodebreakLedger.t.sol       # 14 Foundry tests (including fuzz + refusal paths)
├── desk/
│   ├── lib/chain.mjs                    # Account derivation, PQ/KEM key registration, EVM windows
│   ├── lib/codebreak.mjs                # QoreSeal sealing, recipient card verification, break service
│   ├── lib/ledger.mjs                   # viem contract reads/writes & event queries
│   ├── scripts/                         # accounts.mjs, deploy.mjs, seed-trial.mjs, export-demo.mjs
│   ├── test/codebreak.test.mjs          # Node tests for QoreSeal round-trips & API validation
│   └── server.mjs                       # Local /api/break server
├── api/break.mjs                        # Serverless /api/break endpoint
├── trials/cbk-301.json                  # Synthetic Phase III trial specification (40 subjects)
├── deployments/testnet.json             # Live qorechain-diana deployment manifest
├── web/                                 # Vite + React + TypeScript frontend
├── AI_USAGE.md                          # AI-native build documentation
└── LICENSE                              # Apache-2.0
```

---

## Running Locally & Testing

### Prerequisites
* **Node.js >= 20**
* **Foundry (`forge`)**

### Install & Run Tests
```sh
npm install
npm --prefix web install
npm test
```
* `forge test --root contracts`: **14 tests** covering `pqcVerify`, `pqcKeyStatus` proof-of-possession, replay protection, cross-site refusal, double-break refusal, and fuzzing.
* `node --test desk/test/*.test.mjs`: **3 tests** covering `ML-KEM-1024` arm sealing, PI refusal, re-sealing, 1-bit ciphertext tamper detection, and `/api/break` validation.

### Run the App Locally (against `qorechain-diana`)
Terminal 1 — start the unblinding desk API (`http://localhost:8787`):
```sh
node desk/server.mjs
```
*(Note: the desk key lives locally in `desk/.keys/desk.json` or via `CODEBREAK_DESK_MNEMONIC`.)*

Terminal 2 — start the Vite web app (`http://localhost:5173`):
```sh
npm run dev
```

### Build Frontend
```sh
npm run build
```

---

## QoreChain Kits & Open-Source Libraries Credited

* [`@qorechain/sdk`](https://www.npmjs.com/package/@qorechain/sdk) — network presets, unified account derivation, `MsgRegisterPQCKey`, `MsgRegisterKEMKey`, `MsgOpenEVMWindow`, and hybrid `EthNativeSigner`.
* [`@qorechain/qoreseal`](https://www.npmjs.com/package/@qorechain/qoreseal) — `ML-KEM-1024` + `X25519` authenticated envelopes, recipient cards, and `ML-DSA` key binding.
* [`@qorechain/qoresign`](https://www.npmjs.com/package/@qorechain/qoresign) — `ML-DSA-87` signing and verification.
* [`@qorechain/evm`](https://www.npmjs.com/package/@qorechain/evm) — precompile addresses (`pqcVerify`, `pqcKeyStatus`) and EVM window fee helpers.
* [`create-qorechain-dapp`](https://www.npmjs.com/package/create-qorechain-dapp) — initial Foundry + full-stack web starter templates (`contracts/` and `web/`).
* Open-source dependencies: Foundry (`forge-std`), `viem`, `@cosmjs/stargate`, `@scure/bip39`, React, Vite, and `lucide-react`.
