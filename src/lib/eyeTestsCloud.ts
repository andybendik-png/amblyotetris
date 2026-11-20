/**
 * Eye-test results in Firestore: amblyotetrisPlayers/{uid}/eyeTests/{autoId}.
 * Always saved for signed-in players (not tied to the game trial); only `note` can change later.
 */
import { sanitizeResult } from "../vision/records";
import type { EyeTestResult, StoredResult } from "../vision/types";

export const EYE_TESTS = "eyeTests";

/** Plain data for a Firestore create (without the server `createdAt`). */
export function resultToDoc(r: EyeTestResult): Record<string, unknown> {
  const clean = sanitizeResult(r);
  if (!clean) throw new Error("Invalid eye-test result");
  return {
    ...clean,
    methodVersion: Math.round(clean.methodVersion),
    trialCount: Math.round(clean.trialCount),
  };
}

export function docToResult(id: string, data: Record<string, unknown> | undefined | null): StoredResult | null {
  const r = sanitizeResult(data);
  return r ? { ...r, id } : null;
}
