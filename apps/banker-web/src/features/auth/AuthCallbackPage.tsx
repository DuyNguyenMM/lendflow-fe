import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Button, Spinner } from '@lendflow/ui';
import { useAuth } from '../../auth/AuthProvider';

/** Where Keycloak sends the banker back after the redirect flow. */
export function AuthCallbackPage() {
  const { completeRedirect } = useAuth();
  const nav = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    completeRedirect()
      .then((to) => nav(to, { replace: true }))
      .catch((e: Error) => setError(e.message));
  }, [completeRedirect, nav]);

  if (error) {
    return (
      <div className="page-narrow lf-stack" style={{ paddingTop: 48 }}>
        <Alert tone="error" title="The sign-in did not finish" data-testid="callback-error">{error}</Alert>
        <Button onClick={() => nav('/sign-in', { replace: true })}>Back to sign-in</Button>
      </div>
    );
  }
  return <div style={{ padding: 48, display: 'grid', placeItems: 'center' }}><Spinner label="Finishing sign-in" /></div>;
}

export default AuthCallbackPage;
