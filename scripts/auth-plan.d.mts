export declare const PROJECT: string;
export declare const OWNER: string;

export interface AuthConfig {
  authorizedDomains?: string[];
  signIn?: { email?: { enabled?: boolean; passwordRequired?: boolean } };
}

export interface AuthPlan {
  report: {
    project: string;
    domains: string[];
    missingDomains: string[];
    emailLinkEnabled: boolean;
    emailProviderEnabled: boolean;
    googleEnabled: boolean;
  };
  patch: { updateMask: string; body: AuthConfig } | null;
}

export declare function siteDomains(siteId: string): [string, string];
export declare function targetSite(firebaserc: unknown, project?: string, target?: string): string;
export declare function planAuthUpdate(
  config: AuthConfig,
  googleIdp: { enabled?: boolean } | null,
  domains: string[],
): AuthPlan;
