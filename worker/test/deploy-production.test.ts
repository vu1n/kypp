import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SECRETS, secretBulkPayload } from "../deploy-production.mjs";

const SCRIPT = fileURLToPath(new URL("../deploy-production.mjs", import.meta.url));

test("deploy-production requests all managed Worker secrets alongside Cloudflare credentials", () => {
  assert.ok(SECRETS.includes("KYPP_OPERATOR_TOKEN"));
  const keys = execFileSync(process.execPath, [SCRIPT, "--keys"], { encoding: "utf8" }).trim().split(",");
  assert.deepEqual(keys, [
    "KYPP_OWNER_SECRET",
    "CONSENT_SECRET",
    "KYPP_OPERATOR_TOKEN",
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID",
  ]);
});

test("secretBulkPayload binds managed secrets without emitting null deletions", () => {
  const bulk = secretBulkPayload({
    KYPP_OWNER_SECRET: "owner-secret",
    CONSENT_SECRET: "consent-secret",
    KYPP_OPERATOR_TOKEN: "operator-token",
    UNRELATED_ENV: "ignored",
  });
  assert.deepEqual(bulk, {
    KYPP_OWNER_SECRET: "owner-secret",
    CONSENT_SECRET: "consent-secret",
    KYPP_OPERATOR_TOKEN: "operator-token",
  });
  assert.ok(Object.values(bulk).every((v) => v !== null));
});

test("deploy-production refuses to deploy when a managed secret is missing", () => {
  const result = spawnSync(process.execPath, [SCRIPT], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      KYPP_OWNER_SECRET: "owner-secret",
      CONSENT_SECRET: "consent-secret",
    },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /KYPP_OPERATOR_TOKEN/);
});
