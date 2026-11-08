// Read-only pre-deploy guard for the shared Firestore ruleset (project andrius-apps).
//   node scripts/rules-check.mjs
// Fails unless every line of (a) the ruleset live in production and (b) ../hub/firestore.rules
// appears in the staged firestore.rules, so deploying the staged file cannot drop a hub rule.
// Uses the logged-in Firebase CLI client; reads rules metadata only, changes nothing.
import { readFileSync } from "node:fs";
import { PROJECT } from "./auth-plan.mjs";
import { cliClient } from "./firebase-cli-client.mjs";

const staged = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
const hub = readFileSync(new URL("../../hub/firestore.rules", import.meta.url), "utf8");

const client = await cliClient("https://firebaserules.googleapis.com");
const release = (await client.get(`/v1/projects/${PROJECT}/releases/cloud.firestore`)).body;
const ruleset = (await client.get(`/v1/${release.rulesetName}`)).body;
const live = ruleset.source.files.map((f) => f.content).join("\n");

const missing = (src) => src.split("\n").filter((l) => l.trim() && !staged.includes(l));
const result = {
  liveReleaseUpdated: release.updateTime,
  liveEqualsHubFile: live.trim() === hub.trim(),
  liveLinesMissingFromStaged: missing(live),
  hubLinesMissingFromStaged: missing(hub),
};
console.log(JSON.stringify(result, null, 2));
if (result.liveLinesMissingFromStaged.length || result.hubLinesMissingFromStaged.length) {
  console.error("Staged firestore.rules is stale: re-stage from hub before deploying.");
  process.exit(1);
}
