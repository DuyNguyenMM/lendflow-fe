import { Alert, Badge, type BadgeTone } from '@lendflow/ui';
import { ApiError } from '../api/client';

/** Field errors from an API error (422 with fields), keyed by field name. */
export function fieldErrors(e: unknown): Record<string, string> {
  return e instanceof ApiError ? e.fields : {};
}

/** Shows the API error message unless it was already shown next to a field. */
export function FormError({ error, testId = 'form-error' }: { error: unknown; testId?: string }) {
  if (!error) return null;
  if (error instanceof ApiError && Object.keys(error.fields).length > 0 && error.code === 'VALIDATION') return null;
  const text = error instanceof ApiError || error instanceof Error ? error.message : String(error);
  return <Alert tone="error" data-testid={testId}>{text}</Alert>;
}

export function StatusBadge<T extends string>({ status, map, testId }: { status: T; map: Record<T, [string, BadgeTone]>; testId?: string }) {
  const [label, tone] = map[status] ?? [status, 'neutral'];
  return <Badge tone={tone} data-testid={testId ?? 'status-badge'}>{label}</Badge>;
}

/** Text → integer VND, accepting "120,000,000". Empty → null. */
export function toAmount(text: string): number | null {
  const clean = text.replace(/[,\s.]/g, '');
  if (!clean) return null;
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
}
export const groupDigits = (text: string) => {
  const clean = text.replace(/[^\d]/g, '');
  return clean ? Number(clean).toLocaleString('en-US') : '';
};
