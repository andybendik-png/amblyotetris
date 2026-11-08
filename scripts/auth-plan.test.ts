import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planAuthUpdate, siteDomains, targetSite } from "./auth-plan.mjs";

const HUB_DOMAINS = ["localhost", "andrius-apps.firebaseapp.com", "andrius-apps.web.app", "andrius-hub.web.app"];
const linkOn = { enabled: true, passwordRequired: false };

describe("siteDomains / targetSite", () => {
  it("maps the committed .firebaserc target to the game's two Hosting domains", () => {
    const rc = JSON.parse(readFileSync(".firebaserc", "utf8"));
    const site = targetSite(rc);
    expect(site).toMatch(/^amblyotetris/);
    expect(siteDomains(site)).toEqual([`${site}.web.app`, `${site}.firebaseapp.com`]);
  });

  it("accepts the fallback site ID", () => {
    expect(siteDomains("amblyotetris-app")).toEqual(["amblyotetris-app.web.app", "amblyotetris-app.firebaseapp.com"]);
  });

  it("refuses other projects' sites", () => {
    for (const s of ["andrius-hub", "andrius-apps", "", "amblyotetris.evil", "x-amblyotetris"]) {
      expect(() => siteDomains(s)).toThrow(/Refusing site/);
    }
  });

  it("requires exactly one site on the target", () => {
    expect(() => targetSite({})).toThrow();
    expect(() => targetSite({ targets: { "andrius-apps": { hosting: { amblyotetris: ["a", "b"] } } } })).toThrow();
  });
});

describe("planAuthUpdate", () => {
  const domains = siteDomains("amblyotetris");

  it("adds only the missing game domains and keeps every existing one in order", () => {
    const plan = planAuthUpdate({ authorizedDomains: HUB_DOMAINS, signIn: { email: linkOn } }, { enabled: true }, domains);
    expect(plan.report.missingDomains).toEqual(domains);
    expect(plan.patch).toEqual({
      updateMask: "authorizedDomains",
      body: { authorizedDomains: [...HUB_DOMAINS, ...domains] },
    });
  });

  it("is a no-op when everything is already set", () => {
    const plan = planAuthUpdate(
      { authorizedDomains: [...HUB_DOMAINS, ...domains], signIn: { email: linkOn } },
      { enabled: true },
      domains,
    );
    expect(plan.patch).toBeNull();
    expect(plan.report).toMatchObject({ emailLinkEnabled: true, googleEnabled: true, missingDomains: [] });
  });

  it("turns on email link when the email provider is password-only, touching only those two fields", () => {
    const plan = planAuthUpdate(
      { authorizedDomains: [...HUB_DOMAINS, ...domains], signIn: { email: { enabled: true, passwordRequired: true } } },
      { enabled: true },
      domains,
    );
    expect(plan.report).toMatchObject({ emailProviderEnabled: true, emailLinkEnabled: false });
    expect(plan.patch).toEqual({
      updateMask: "signIn.email.enabled,signIn.email.passwordRequired",
      body: { signIn: { email: { enabled: true, passwordRequired: false } } },
    });
  });

  it("reads an omitted passwordRequired (the API drops false values) as email link on", () => {
    const plan = planAuthUpdate({ authorizedDomains: domains, signIn: { email: { enabled: true } } }, { enabled: true }, domains);
    expect(plan.report.emailLinkEnabled).toBe(true);
    expect(plan.patch).toBeNull();
  });

  it("turns on email link when the email provider is off or unset", () => {
    for (const cfg of [{}, { signIn: {} }, { signIn: { email: { enabled: false } } }]) {
      const plan = planAuthUpdate(cfg, null, domains);
      expect(plan.report.emailLinkEnabled).toBe(false);
      expect(plan.patch?.updateMask).toBe("authorizedDomains,signIn.email.enabled,signIn.email.passwordRequired");
      expect(plan.patch?.body.authorizedDomains).toEqual(domains);
    }
  });

  it("never patches Google sign-in, only reports it", () => {
    const plan = planAuthUpdate({ authorizedDomains: domains, signIn: { email: linkOn } }, { enabled: false }, domains);
    expect(plan.report.googleEnabled).toBe(false);
    expect(plan.patch).toBeNull();
  });

  it("refuses non-game domains and empty input", () => {
    expect(() => planAuthUpdate({}, null, [])).toThrow();
    for (const d of ["andrius-hub.web.app", "amblyotetris.com", "evil.web.app", "amblyotetris.web.app.evil.com"]) {
      expect(() => planAuthUpdate({}, null, [d])).toThrow(/Refusing domain/);
    }
  });
});
