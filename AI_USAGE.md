# AI usage

Codebreak was built with AI coding agents (**Claude** in Claude Code and **Gemini** in Antigravity) working with the author, Ritesh. This file documents what the AI agents generated and what was verified by hand and on chain.

## What the AI did
- **Ideation & collision survey (Claude):** Read the Build Before Q-Day rules, Encrypted Apps requirements, and QoreChain docs (Workshop 3, QoreSeal, EVM precompiles, EVM windows), and surveyed ~300 QoreChain hackathon repositories so the idea would not duplicate existing entries.
- **Architecture & implementation (Claude):** Proposed emergency unblinding for blinded clinical trials (`CBK-301`) and implemented `CodebreakLedger.sol`, Foundry tests, the desk service (`desk/`, `api/`), deploy/seeding scripts, and the React web app.
- **Debugging, deployment, testing & polish (Gemini / Antigravity):**
  - Diagnosed and fixed two deployment bugs (`pqcMsg.registerKemKey` message composition for `EthNativeSigner` in `desk/lib/chain.mjs`, and URL-encoded space paths via `fileURLToPath` in `desk/lib/*.mjs`).
  - Added Node unit tests in `desk/test/codebreak.test.mjs`, fixed `investigatorName` resolution across multiple investigators in `web/src/App.tsx` and `desk/scripts/export-demo.mjs`, and added `vercel.json` and `README.md`.
  - Registered all 4 roles (`desk`, `pi-rao`, `pi-mensah`, `dsmb`) on `qorechain-diana`, deployed `CodebreakLedger`, sealed & locked all 40 `CBK-301` subjects on testnet, and executed a live end-to-end unblinding (`02-001`).

## What was verified, not trusted
- **Live precompile check:** `pqcVerify` was called live on `qorechain-diana` with a real `ML-DSA-87` signature (`true`) and a 1-character modified message (`false`) before relying on it in `CodebreakLedger`.
- **Automated tests:** All 14 Foundry tests (`forge test --root contracts`) and 3 Node tests (`node --test desk/test/*.test.mjs`) pass, covering bad signatures, replay protection, cross-site refusal, proof-of-possession, double-break refusal, `ML-KEM-1024` sealing/re-sealing, and 1-bit ciphertext tamper detection.
- **Live E2E testnet proof:** Executed an end-to-end unblinding of subject `02-001` (`tx: 0x996d2e99b833f80c7ce0357fed53099a672c0e91fd53cb8d4271fcb0b9a447ac`, block `11087822`) and verified refusal of forged signatures, cross-site breaks, direct envelope opening by the PI, and double-break attempts.
- **Fact-checked docs:** Every address and transaction hash in `README.md` comes directly from `deployments/testnet.json` and command output on `qorechain-diana`.

## Limits of AI involvement
No AI model runs inside Codebreak at runtime. Nothing about a trial subject is sent to any model.
