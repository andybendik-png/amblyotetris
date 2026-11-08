// Pure planning for scripts/auth-setup.mjs (no network, unit-tested in auth-plan.test.ts).
// Input: the Identity Toolkit Admin v2 project config (GET /admin/v2/projects/{p}/config)
// and the Google IdP config. Output: what to report and the minimal PATCH, if any.

export const PROJECT = "andrius-apps";
export const OWNER = "andybendik@gmail.com";

// Only this game's Hosting domains may be added by this tool.
const GAME_SITE = /^amblyotetris(-[a-z0-9]+)*$/;

/** The two default domains Firebase Hosting serves a site on. */
export function siteDomains(siteId) {
  if (!GAME_SITE.test(siteId ?? "")) throw new Error(`Refusing site "${siteId}": not an amblyotetris Hosting site.`);
  return [`${siteId}.web.app`, `${siteId}.firebaseapp.com`];
}

/** The site ID mapped to the `amblyotetris` hosting target in .firebaserc. */
export function targetSite(firebaserc, project = PROJECT, target = "amblyotetris") {
  const sites = firebaserc?.targets?.[project]?.hosting?.[target];
  if (!Array.isArray(sites) || sites.length !== 1) {
    throw new Error(`.firebaserc must map hosting target "${target}" to exactly one site for ${project}.`);
  }
  return sites[0];
}

/**
 * @param {{ authorizedDomains?: string[], signIn?: { email?: { enabled?: boolean, passwordRequired?: boolean } } }} config
 * @param {{ enabled?: boolean } | null} googleIdp
 * @param {string[]} domains game Hosting domains that must be authorized
 */
export function planAuthUpdate(config, googleIdp, domains) {
  if (!domains.length) throw new Error("No domains given.");
  for (const d of domains) {
    const site = d.replace(/\.(web\.app|firebaseapp\.com)$/, "");
    if (site === d || !GAME_SITE.test(site)) throw new Error(`Refusing domain "${d}": not an amblyotetris Hosting domain.`);
  }
  const existing = config.authorizedDomains ?? [];
  const missingDomains = [...new Set(domains)].filter((d) => !existing.includes(d));
  const email = config.signIn?.email ?? {};
  // The API omits false booleans, so an absent passwordRequired means email link is allowed.
  const emailLinkEnabled = email.enabled === true && email.passwordRequired !== true;

  const updateMask = [];
  const body = {};
  if (missingDomains.length) {
    body.authorizedDomains = [...existing, ...missingDomains];
    updateMask.push("authorizedDomains");
  }
  if (!emailLinkEnabled) {
    // passwordRequired=false allows email link in addition to email/password; nothing else changes.
    body.signIn = { email: { enabled: true, passwordRequired: false } };
    updateMask.push("signIn.email.enabled", "signIn.email.passwordRequired");
  }
  return {
    report: {
      project: PROJECT,
      domains,
      missingDomains,
      emailLinkEnabled,
      emailProviderEnabled: email.enabled === true,
      googleEnabled: googleIdp?.enabled === true,
    },
    patch: updateMask.length ? { updateMask: updateMask.join(","), body } : null,
  };
}
