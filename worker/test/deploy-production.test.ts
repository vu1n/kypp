import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SECRETS, secretBulkPayload } from "../deploy-production.mjs";

const SCRIPT = fileURLToPath(new URL("../deploy-production.mjs", import.meta.url));

test("deploy-production requests KYPP_OPERATOR_TOKEN alongside the other Worker secrets", () => {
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

test("secretBulkPayload keeps KYPP_OPERATOR_TOKEN and deletes only unmanaged secrets", () => {
  const env = {
    KYPP_OWNER_SECRET: "owner-secret",
    CONSENT_SECRET: "consent-secret",
    KYPP_OPERATOR_TOKEN: "operator-token",
  };
  const live = [
    { name: "CONSENT_SECRET" },
    { name: "KYPP_OWNER_SECRET" },
    { name: "KYPP_OPERATOR_TOKEN" },
    { name: "KYPP_API_TOKENS" },
  ];
  const { bulk, stray } = secretBulkPayload(env, live);
  assert.deepEqual(stray, ["KYPP_API_TOKENS"]);
  assert.deepEqual(bulk, {
    KYPP_OWNER_SECRET: "owner-secret",
    CONSENT_SECRET: "consent-secret",
    KYPP_OPERATOR_TOKEN: "operator-token",
    KYPP_API_TOKENS: null,
  });
});

test("deploy-production refuses to deploy when KYPP_OPERATOR_TOKEN is missing", () => {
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
