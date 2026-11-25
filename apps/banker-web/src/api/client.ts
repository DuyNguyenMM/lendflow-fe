import type { ApiErrorBody } from './types';
import { TEXT } from '../shared/labels';

/** Every refusal the API can send, in one shape the screens can read. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }

  /** The message to put on a field, when the server named one. */
  fieldError(name: string): string | null {
    return this.fields[name] ?? null;
  }
}

type TokenGetter = () => string | null;
let getToken: TokenGetter = () => null;
let onUnauthorized: () => void = () => {};

export function configureApi(opts: { getToken: TokenGetter; onUnauthorized: () => void }) {
  getToken = opts.getToken;
  onUnauthorized = opts.onUnauthorized;
}

const newKey = () =>
  crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export interface RequestOptions {
  /** Pass the same key to retry a decision without applying it twice. */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

/** A JSON request to banker-api. Every write carries an Idempotency-Key. */
export async function api<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: BodyInit | undefined;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (method !== 'GET') headers['Idempotency-Key'] = opts.idempotencyKey ?? newKey();

  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: payload, signal: opts.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', TEXT.networkError);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const err = (data as ApiErrorBody | null)?.error;
    if (res.status === 401) onUnauthorized();
    throw new ApiError(
      res.status,
      err?.code ?? (res.status === 403 ? 'FORBIDDEN' : `HTTP_${res.status}`),
      err?.message ?? (res.status === 403 ? TEXT.forbidden : TEXT.serverError),
      err?.fields ?? {},
      err?.details ?? {},
    );
  }
  return data as T;
}

export const errorText = (e: unknown): string =>
  e instanceof ApiError ? e.message : e instanceof Error ? e.message : TEXT.serverError;

export const errorCode = (e: unknown): string | null => (e instanceof ApiError ? e.code : null);
