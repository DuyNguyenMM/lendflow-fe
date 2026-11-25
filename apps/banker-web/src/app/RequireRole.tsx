import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Alert, Card, Spinner } from '@lendflow/ui';
import { useAuth } from '../auth/AuthProvider';
import { ROLE_LABELS, type Role } from '../auth/tokens';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const loc = useLocation();
  if (status === 'loading') return <div style={{ padding: 48 }}><Spinner /></div>;
  if (status === 'signedOut') {
    return <Navigate to={`/sign-in?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  }
  return <>{children}</>;
}

/** A screen above the signed-in banker's role says so, and says which role they hold. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { banker, has } = useAuth();
  if (has(...roles)) return <>{children}</>;
  const held = banker?.roles.length
    ? banker.roles.map((r) => ROLE_LABELS[r]).join(', ')
    : 'no banking role';
  return (
    <Card title="Not allowed">
      <div className="lf-stack" data-testid="not-allowed">
        <Alert tone="warning" title="This screen belongs to another role">
          You are signed in as <strong>{banker?.username ?? 'unknown'}</strong> with {held}. This screen needs{' '}
          {roles.map((r) => ROLE_LABELS[r]).join(' or ')}.
        </Alert>
        <p className="lf-muted">
          Nothing was changed. Sign in with an account that holds the right role, or go back to your own queue.
        </p>
      </div>
    </Card>
  );
}
