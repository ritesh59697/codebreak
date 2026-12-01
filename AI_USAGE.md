# AI usage

Codebreak was built with an AI coding agent (Claude, in Claude Code) working
with the author, Ritesh. This file says what the AI did and what was checked by hand.

## What the AI did
- Read the fest rules, the Encrypted Apps requirements and the QoreChain docs
  (Workshop 3, QoreSeal, EVM precompiles, EVM windows), and surveyed the other
  entries so the idea would not duplicate one.
- Proposed the idea (emergency unblinding for blinded trials) and the design:
  arms sealed to the desk and DSMB, an ML-DSA-87-signed request checked on chain
  with `pqcKeyStatus` + `pqcVerify`, a per-subject re-seal to the investigator.
- Wrote the code: the `CodebreakLedger` contract and its Foundry tests, the desk
  service (`desk/`, `api/`), the deploy and seeding scripts, and the web app.
- Ran the tests and the testnet transactions, and drafted the README and video script.

## What was verified, not trusted
- `pqcVerify` was called live on `qorechain-diana` with a real ML-DSA-87 signature
  (true) and a one-character-changed message (false) before the contract relied on it.
- Every claim in the README links to a transaction or a file in this repository.
- The contract's Foundry tests cover each refusal path (bad signature, replay,
  other site, unenrolled investigator, no proof of possession, double break).

## Limits of AI involvement
No AI model runs inside Codebreak. Nothing about a subject is sent to a model.
