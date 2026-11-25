/**
 * The Lab Console API, as the customer app's panel uses it. Everything here talks to `lab-api`
 * (port 8100) and to Mailpit; nothing goes through the customer API.
 *
 * The admin calls need a staff token, which the panel gets from Keycloak's direct grant with
 * credentials the tester types. That is fine in a test system and nowhere else, which is why the
 * panel only exists while the Lab answers.
 */

const LAB_URL = import.meta.env.VITE_LAB_URL ?? 'http://localhost:8100';
const MAILPIT_URL = import.meta.env.VITE_MAILPIT_URL ?? 'http://localhost:8025';
const KEYCLOAK_URL = import.meta.env.VITE_KEYCLOAK_URL ?? 'http://localhost:8080';
const REALM = import.meta.env.VITE_KEYCLOAK_REALM ?? 'lendflow';
const LAB_CLIENT = import.meta.env.VITE_LAB_CLIENT_ID ?? 'lendflow-lab-web';
const TOKEN_KEY = 'lendflow.lab.token';

export interface LabServiceState {
  service: string;
  businessDate: string;
  faults: string[];
  pendingOutboxEvents: number;
}

export interface LabState {
  businessDate: string;
  businessDateInStep?: boolean;
  eventsRecorded: number;
  deadLetters: number;
  pendingOutboxEvents: number;
  availableFaults: string[];
  services: LabServiceState[];
}

export interface MailMessage {
  id: string;
  to: string;
  subject: string;
  at: string;
  code: string | null;
}

export const labUrls = { lab: LAB_URL, mailpit: MAILPIT_URL };

export const readStaffToken = () => {
  try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
};
const writeStaffToken = (token: string | null) => {
  try { if (token) sessionStorage.setItem(TOKEN_KEY, token); else sessionStorage.removeItem(TOKEN_KEY); } catch { /* blocked */ }
};

export class LabError extends Error {}

async function lab<T>(method: string, path: string, body?: unknown, token?: string | null): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`${LAB_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new LabError('The Lab Console could not be reached.');
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new LabError('That needs a staff sign-in with the admin role.');
    throw new LabError((data as { error?: { message?: string } } | null)?.error?.message ?? `The Lab answered ${res.status}.`);
  }
  return data as T;
}

/** Open to anyone, so the panel can show where the system stands before signing in. */
export const labState = () => lab<LabState>('GET', '/lab/state');

export interface LabFaults {
  available: string[];
  /** Service name to the keys switched on there. A fault applies to every service at once. */
  enabled: Record<string, string[]>;
}

/** The keys currently on anywhere, which is what the panel shows as ticked. */
export async function labFaults(token: string): Promise<Set<string>> {
  const answer = await lab<LabFaults>('GET', '/lab/faults', undefined, token);
  return new Set(Object.values(answer.enabled ?? {}).flat());
}
/** The Lab reads `enabled`, and treats a missing body as "switch it on". */
export const setLabFault = (token: string, key: string, on: boolean) =>
  lab<unknown>('POST', `/lab/faults/${key}`, { enabled: on }, token);
export const moveBusinessDate = (token: string, days: number) =>
  lab<{ previousBusinessDate: string; businessDate: string; daysMoved: number }>('POST', '/lab/business-date', { days }, token);
export const resetSystem = (token: string) =>
  lab<{ durationMs: number; businessDate: string }>('POST', '/lab/reset', {}, token);

/** Signs a tester in as staff for the Lab's own calls. Never the customer's own session. */
export async function signInStaff(username: string, password: string): Promise<string> {
  const body = new URLSearchParams({
    grant_type: 'password', client_id: LAB_CLIENT, username, password, scope: 'openid profile email',
  });
  const res = await fetch(`${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
  });
  const data = (await res.json().catch(() => null)) as { access_token?: string; error_description?: string } | null;
  if (!res.ok || !data?.access_token) {
    throw new LabError(data?.error_description === 'Invalid user credentials'
      ? 'That username and password do not match.'
      : (data?.error_description ?? 'Keycloak could not sign you in.'));
  }
  writeStaffToken(data.access_token);
  return data.access_token;
}

export const signOutStaff = () => writeStaffToken(null);

/** The newest messages Mailpit holds, with the six-digit code pulled out of the subject. */
export async function inbox(limit = 20): Promise<MailMessage[]> {
  let res: Response;
  try {
    res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=${limit}`);
  } catch {
    throw new LabError('Mailpit could not be reached.');
  }
  if (!res.ok) throw new LabError(`Mailpit answered ${res.status}.`);
  const data = (await res.json()) as {
    messages?: Array<{ ID: string; To?: Array<{ Address: string }>; Subject: string; Created: string }>;
  };
  return (data.messages ?? []).map((m) => ({
    id: m.ID,
    to: m.To?.[0]?.Address ?? '',
    subject: m.Subject,
    at: m.Created,
    code: /(\d{6})/.exec(m.Subject)?.[1] ?? null,
  }));
}

export const journeyUrl = (customerId: string) => `${LAB_URL}/lab/journey?customerId=${customerId}`;
