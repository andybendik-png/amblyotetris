// Authenticated REST client from the logged-in Firebase CLI (`firebase login`), same approach
// as quire/scripts/lib/firestore-cli.ts. Account selection and token refresh happen inside
// the installed firebase-tools library: this module never reads credential files, never
// mints tokens and never prints them.
import { execSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { OWNER, PROJECT } from "./auth-plan.mjs";

function firebaseToolsLib() {
  let bin = "";
  try {
    bin = execSync("command -v firebase", { encoding: "utf8" }).trim();
  } catch {
    /* handled below */
  }
  if (!bin) throw new Error("firebase CLI not found on PATH (export PATH=$HOME/.local/bin:$PATH)");
  const lib = path.resolve(path.dirname(realpathSync(bin)), "..");
  for (const f of ["auth.js", "requireAuth.js", "apiv2.js"]) {
    if (!existsSync(path.join(lib, f))) throw new Error(`firebase-tools lib not found next to ${bin}`);
  }
  return lib;
}

/** @param {string} urlPrefix e.g. https://identitytoolkit.googleapis.com */
export async function cliClient(urlPrefix) {
  const lib = firebaseToolsLib();
  const require = createRequire(import.meta.url);
  const { selectAccount } = require(path.join(lib, "auth.js"));
  const { requireAuth } = require(path.join(lib, "requireAuth.js"));
  const { Client } = require(path.join(lib, "apiv2.js"));
  const account = selectAccount(undefined, process.cwd());
  if (!account) throw new Error("Firebase CLI is not logged in. Run: firebase login");
  if (account.user?.email !== OWNER) {
    throw new Error(`Firebase CLI is logged in as ${account.user?.email}; expected the owner account.`);
  }
  await requireAuth({ project: PROJECT, user: account.user, tokens: account.tokens });
  return new Client({ urlPrefix, auth: true });
}
