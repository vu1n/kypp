// `npm run deploy:production`: deploys kypp.vu1n.dev, only from a v* tag (release.yml runs it under
// `tumbler run -p kypp -k "$(node deploy-production.mjs --keys)"`).
import { execFileSync } from "node:child_process";

// The Worker's secrets, all from tumbler (project kypp). The release binds each one and deletes any
// other secret on the Worker, so one set by hand is gone after the next release. Add a name here and
// in tumbler, nowhere else.
const SECRETS = ["KYPP_OWNER_SECRET", "CONSENT_SECRET"];
// What `tumbler run -k` passes: the secrets and wrangler's Cloudflare credentials.
if (process.argv[2] === "--keys") {
  console.log([...SECRETS, "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"].join(","));
  process.exit(0);
}

// Workers Builds still runs this on every push to main; a push to main must not deploy.
if (process.env.WORKERS_CI) {
  console.log("kypp: skipped. Production deploys from v* tags (.github/workflows/release.yml), not from main.");
  process.exit(0);
}
const missing = SECRETS.filter((name) => !process.env[name]);
if (missing.length) { console.error(`kypp: not deploying: tumbler (project kypp) holds no ${missing.join(", ")}`); process.exit(1); }
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const tag = git("tag", "--points-at", "HEAD", "--list", "v*").split("\n")[0];
if (!tag) { console.error("kypp: HEAD is not a v* tag; production deploys only a release"); process.exit(1); }
if (git("status", "--porcelain")) { console.error(`kypp: ${tag} has uncommitted or untracked files (wrangler would deploy or migrate them too)`); process.exit(1); }
console.log(`kypp: deploying ${tag}`);
const wrangler = (args, input) => execFileSync("npx", ["wrangler", ...args, "--env", "production"],
  input === undefined ? { stdio: "inherit" } : { input, stdio: ["pipe", "inherit", "inherit"] });
wrangler(["d1", "migrations", "apply", "DB", "--remote"]);
wrangler(["deploy"]);
// Secrets go over stdin, never a file or an argument. A null value deletes that secret.
const live = JSON.parse(execFileSync("npx", ["wrangler", "secret", "list", "--format", "json", "--env", "production"], { encoding: "utf8" }));
const stray = live.map((s) => s.name).filter((name) => !SECRETS.includes(name));
const bulk = Object.fromEntries([...SECRETS.map((name) => [name, process.env[name]]), ...stray.map((name) => [name, null])]);
wrangler(["secret", "bulk"], JSON.stringify(bulk));
console.log(`kypp: bound ${SECRETS.join(", ")} from tumbler${stray.length ? `; deleted ${stray.join(", ")}, set outside it` : ""}`);
