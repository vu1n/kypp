// tokens.ts — parsing the static token lists (KYPP_API_TOKEN_DIGESTS, KYPP_S1_TOKEN_DIGESTS), kept apart
// from index.ts so tests can load it without the OAuth provider.

// Static tokens for clients that can't do the browser flow, listed by the SHA-256 (hex) of each token,
// never the token: "name:<digest>,name:<digest>". A name may carry a pin, "name@projA|projB:<digest>",
// confining that token to those registered projects, and may end in "!ro", "name!ro:<digest>" or
// "name@proj!ro:<digest>", which makes the token read-only.
export interface ApiToken { name: string; projects?: string[]; readOnly?: true }
const DIGEST = /^[0-9a-f]{64}$/;
export function tokenDigests(list: string | undefined): Map<string, ApiToken> {
  const m = new Map<string, ApiToken>();
  for (const pair of (list ?? "").split(",")) {
    const i = pair.indexOf(":");
    if (i <= 0) continue;
    const value = pair.slice(i + 1).trim();
    // Only a digest is accepted: a plaintext token here would sit in committed config, so it fails closed.
    if (!DIGEST.test(value)) continue;
    const raw = pair.slice(0, i).trim();
    const readOnly = raw.endsWith("!ro");
    const label = readOnly ? raw.slice(0, -3).trim() : raw, at = label.indexOf("@");
    const name = (at < 0 ? label : label.slice(0, at)).trim();
    if (!name) continue;
    // Why: "name@" pins to nothing rather than to everything, so a typo fails closed.
    const projects = at < 0 ? undefined : label.slice(at + 1).split("|").map((p) => p.trim()).filter(Boolean);
    m.set(value, { name, ...(projects ? { projects } : {}), ...(readOnly ? { readOnly } : {}) });
  }
  return m;
}

// Pinned static-token names and their projects, for defrag: a claim such a token wrote is only ever
// filed inside its pin.
export function tokenPins(list: string | undefined): Map<string, string[]> {
  const pins = new Map<string, string[]>();
  for (const t of tokenDigests(list).values()) {
    // Why: two secrets under one name and different pins file only into projects both allow.
    if (t.projects) pins.set(t.name, pins.has(t.name) ? pins.get(t.name)!.filter((p) => t.projects!.includes(p)) : t.projects);
  }
  return pins;
}
