// Publish the demo investigators' keys for the web app. Public on purpose:
// synthetic testnet accounts so anyone (judges included) can act as the
// investigator. Never do this with a real key.
import fs from "node:fs";
import { trialConfig } from "../lib/codebreak.mjs";
import { account, keyFile } from "../lib/chain.mjs";

const cfg = trialConfig(process.argv[2]);
const out = await Promise.all(cfg.sites.map(async (s) => {
  const acc = await account(s.investigator);
  return {
    site: s.code,
    name: s.name,
    displayName: s.displayName,
    account: s.investigator,
    evm: acc.evm,
    cosmos: acc.cosmos,
    mnemonic: JSON.parse(fs.readFileSync(keyFile(s.investigator), "utf8")).mnemonic,
  };
}));
fs.mkdirSync(new URL("../../web/public/demo/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../../web/public/demo/investigators.json", import.meta.url), JSON.stringify({ note: "Synthetic testnet investigators. These keys are public on purpose so anyone can try an unblinding. Never publish a real key.", investigators: out }, null, 2) + "\n");
console.log("wrote web/public/demo/investigators.json");
