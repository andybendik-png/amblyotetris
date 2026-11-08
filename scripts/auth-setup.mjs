// Deploy-time helper: check (and with --apply, set) Firebase Auth config for project
// andrius-apps so the game can sign in on its Hosting domains without console steps.
//   ACCESS_TOKEN=<OAuth token with cloud-platform scope> node scripts/auth-setup.mjs [--apply] [domain ...]
// - Adds the given domains to authorizedDomains (keeps every existing entry).
// - Turns on email-link (passwordless) sign-in if it is off. Google sign-in is reported, not changed.
// The token is read from the environment only and never printed.
const PROJECT = process.env.FIREBASE_PROJECT ?? "andrius-apps";
const token = process.env.ACCESS_TOKEN;
const apply = process.argv.includes("--apply");
const domains = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!token) {
  console.error("Set ACCESS_TOKEN (never commit it).");
  process.exit(2);
}
const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}`;
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "x-goog-user-project": PROJECT };

const res = await fetch(`${base}/config`, { headers });
if (!res.ok) throw new Error(`GET config ${res.status} ${await res.text()}`);
const cfg = await res.json();
const google = await fetch(`${base}/defaultSupportedIdpConfigs/google.com`, { headers });
const googleCfg = google.ok ? await google.json() : null;

const have = new Set(cfg.authorizedDomains ?? []);
const missing = domains.filter((d) => !have.has(d));
const email = cfg.signIn?.email ?? {};
const emailLinkOn = email.enabled === true && email.passwordRequired !== true;
console.log(JSON.stringify({
  project: PROJECT,
  authorizedDomains: [...have],
  missingDomains: missing,
  googleEnabled: googleCfg?.enabled === true,
  emailLinkEnabled: emailLinkOn,
}, null, 2));

if (!apply) process.exit(0);
const masks = [];
const body = {};
if (missing.length) {
  body.authorizedDomains = [...have, ...missing];
  masks.push("authorizedDomains");
}
if (!emailLinkOn) {
  body.signIn = { email: { enabled: true, passwordRequired: false } };
  masks.push("signIn.email.enabled", "signIn.email.passwordRequired");
}
if (!masks.length) {
  console.log("Nothing to change.");
  process.exit(0);
}
const patch = await fetch(`${base}/config?updateMask=${masks.join(",")}`, { method: "PATCH", headers, body: JSON.stringify(body) });
if (!patch.ok) throw new Error(`PATCH ${patch.status} ${await patch.text()}`);
console.log(`Updated: ${masks.join(", ")}`);
