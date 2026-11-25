import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Spinner } from '@lendflow/ui';
import { useAuth } from '../auth/AuthProvider';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const loc = useLocation();
  if (status === 'loading') return <div style={{ padding: 48 }}><Spinner /></div>;
  if (status === 'signedOut') return <Navigate to={`/sign-in?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}
