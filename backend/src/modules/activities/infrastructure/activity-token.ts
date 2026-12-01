import crypto from "crypto";
import { env } from "../../../core/config/env";

export interface ActivityTokenPayload {
  userId: number;
  classId: number;
  activityId: number;
  exp: number;
}

/**
 * Signs a short-lived (24h) HMAC-SHA256 token scoped strictly to reading/saving
 * activity progress from embedded SCORM / external activity iframes where
 * third-party cookies may be blocked by the browser.
 */
export function signActivityToken(payload: Omit<ActivityTokenPayload, "exp">, ttlMs = 24 * 60 * 60 * 1000): string {
  const full: ActivityTokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", env.SERVER_PEPPER)
    .update(`activity:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyActivityToken(token: string): ActivityTokenPayload | null {
  try {
    const parts = token.trim().split(".");
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;

    const expectedSig = crypto
      .createHmac("sha256", env.SERVER_PEPPER)
      .update(`activity:${encoded}`)
      .digest("base64url");

    const sigBuf = Buffer.from(providedSig, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as ActivityTokenPayload;
    if (!decoded || !decoded.userId || !decoded.exp || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
