/** Reading what a Keycloak access token says about the signed-in member of staff. */

export type Role = 'admin' | 'kyc_officer' | 'credit_officer' | 'credit_manager' | 'appraiser' | 'ops_maker' | 'ops_checker';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  kyc_officer: 'KYC officer',
  credit_officer: 'Credit officer',
  credit_manager: 'Credit manager',
  appraiser: 'Appraiser',
  ops_maker: 'Operations maker',
  ops_checker: 'Operations checker',
};

export interface Staff {
  username: string;
  name: string | null;
  roles: Role[];
}

const KNOWN: Role[] = ['admin', 'kyc_officer', 'credit_officer', 'credit_manager', 'appraiser', 'ops_maker', 'ops_checker'];

interface TokenClaims {
  preferred_username?: string;
  name?: string;
  exp?: number;
  realm_access?: { roles?: string[] };
}

/** Decodes the payload of a JWT without verifying it: the API verifies, the UI only reads. */
export function readClaims(token: string): TokenClaims | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decodeURIComponent(escape(json))) as TokenClaims;
  } catch {
    try {
      return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as TokenClaims;
    } catch {
      return null;
    }
  }
}

export function staffFromToken(token: string): Staff | null {
  const claims = readClaims(token);
  if (!claims) return null;
  const roles = (claims.realm_access?.roles ?? []).filter((r): r is Role => (KNOWN as string[]).includes(r));
  return {
    username: claims.preferred_username ?? 'unknown',
    name: claims.name?.trim() ? claims.name : null,
    roles,
  };
}

/** Seconds left on the token, or 0 when it cannot be read. */
export function secondsLeft(token: string): number {
  const exp = readClaims(token)?.exp;
  return exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : 0;
}
