// Deploy-time helper: check (and with --apply, set) Firebase Auth config for project
// andrius-apps so the game can sign in on its Hosting domains without console steps.
//   node scripts/auth-setup.mjs            # report only
//   node scripts/auth-setup.mjs --apply    # add missing domains, turn on email link
// Uses the logged-in Firebase CLI (owner account) through firebase-tools' own API client and
// the documented Identity Toolkit Admin v2 config API. No tokens are read, passed or printed.
// - Domains: <site>.web.app and <site>.firebaseapp.com for the site mapped to the
//   `amblyotetris` hosting target in .firebaserc (or --site <id>); only amblyotetris sites allowed.
//   Every existing authorized domain is kept.
// - Email link (passwordless) sign-in is turned on if it is off. Google sign-in is reported only.
import { readFileSync } from "node:fs";
import { PROJECT, planAuthUpdate, siteDomains, targetSite } from "./auth-plan.mjs";
import { cliClient } from "./firebase-cli-client.mjs";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const siteArg = args.includes("--site") ? args[args.indexOf("--site") + 1] : undefined;
const site = siteArg ?? targetSite(JSON.parse(readFileSync(new URL("../.firebaserc", import.meta.url), "utf8")));
const domains = siteDomains(site);

const client = await cliClient("https://identitytoolkit.googleapis.com");
const opts = () => ({ headers: { "x-goog-user-project": PROJECT } });
const base = `/admin/v2/projects/${PROJECT}`;

const config = (await client.get(`${base}/config`, opts())).body;
let google = null;
try {
  google = (await client.get(`${base}/defaultSupportedIdpConfigs/google.com`, opts())).body;
} catch (e) {
  if (e?.status !== 404) throw e;
}

const plan = planAuthUpdate(config, google, domains);
console.log(JSON.stringify({ site, ...plan.report, pendingChanges: plan.patch?.updateMask ?? "none" }, null, 2));
if (!plan.report.googleEnabled) console.warn("Google sign-in is not enabled for this project (not changed here).");

if (!apply || !plan.patch) {
  if (apply) console.log("Nothing to change.");
  process.exit(0);
}
await client.patch(`${base}/config`, plan.patch.body, { ...opts(), queryParams: { updateMask: plan.patch.updateMask } });

const after = planAuthUpdate((await client.get(`${base}/config`, opts())).body, google, domains);
if (after.patch) throw new Error(`Config still differs after update: ${after.patch.updateMask}`);
console.log(`Updated: ${plan.patch.updateMask}. Verified: domains authorized, email link on.`);
