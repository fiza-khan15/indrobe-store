// Runs after `vite build`. The Worker config is generated at build time and has no
// `vars`, so every `wrangler deploy` would wipe the variables set in the Cloudflare
// dashboard. `keep_vars` makes deploys leave them alone. The Worker name is set to
// the name Cloudflare's GitHub build expects, which stops the name-mismatch warning.
import { readFileSync, writeFileSync } from "node:fs";

const file = ".output/server/wrangler.json";
const config = JSON.parse(readFileSync(file, "utf8"));
config.keep_vars = true;
config.name = "indrobe-store";
writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
console.log(`[keep-worker-vars] ${file}: keep_vars=true, name=${config.name}`);
