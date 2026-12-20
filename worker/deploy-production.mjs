// `npm run deploy:production`: deploys kypp.vu1n.dev (worker.yml runs it on push to main under
// `tumbler run -p kypp -k "$(node deploy-production.mjs --keys)"`).
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Worker secrets bound from tumbler (project kypp) on every deploy. Unlisted secrets on the Worker
// are left untouched rather than deleted.
export const SECRETS = ["KYPP_OWNER_SECRET", "CONSENT_SECRET", "KYPP_OPERATOR_TOKEN"];

export function tumblerKeys() {
  return [...SECRETS, "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"];
}

export function missingSecrets(env = process.env) {
  return SECRETS.filter((name) => !env[name]);
}

// Secrets go over stdin, never a file or an argument.
export function secretBulkPayload(env) {
  return Object.fromEntries(SECRETS.map((name) => [name, env[name]]));
}

const isMain = process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  // What `tumbler run -k` passes: the secrets and wrangler's Cloudflare credentials.
  if (process.argv[2] === "--keys") {
    console.log(tumblerKeys().join(","));
    process.exit(0);
  }

  // Workers Builds runs without tumbler; GitHub Actions deploys kypp.vu1n.dev instead.
  if (process.env.WORKERS_CI) {
    console.log("kypp: skipped under Workers Builds; GitHub Actions (.github/workflows/worker.yml) deploys kypp.vu1n.dev.");
    process.exit(0);
  }
  const missing = missingSecrets(process.env);
  if (missing.length) { console.error(`kypp: not deploying: tumbler (project kypp) holds no ${missing.join(", ")}`); process.exit(1); }
  const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
  const sha = git("rev-parse", "--short", "HEAD");
  if (git("status", "--porcelain")) { console.error(`kypp: ${sha} has uncommitted or untracked files (wrangler would deploy or migrate them too)`); process.exit(1); }
  console.log(`kypp: deploying ${sha}`);
  const wrangler = (args, input) => execFileSync("npx", ["wrangler", ...args, "--env", "production"],
    input === undefined ? { stdio: "inherit" } : { input, stdio: ["pipe", "inherit", "inherit"] });
  wrangler(["d1", "migrations", "apply", "DB", "--remote"]);
  wrangler(["deploy"]);
  wrangler(["secret", "bulk"], JSON.stringify(secretBulkPayload(process.env)));
  console.log(`kypp: bound ${SECRETS.join(", ")} from tumbler`);
}
