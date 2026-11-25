import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, Card, Spinner } from '@lendflow/ui';
import { useAuth } from '../../auth/AuthProvider';
import { t } from '../../shared/text';

/** OIDC redirect target (Keycloak mode). */
export default function AuthCallbackPage() {
  const auth = useAuth();
  const nav = useNavigate();
  const ran = useRef(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    auth.completeRedirect().then((to) => nav(to, { replace: true })).catch((e: Error) => setError(e.message));
  }, [auth, nav]);
  return (
    <div className="page-narrow">
      <Card>
        {error
          ? (
            <Alert tone="error" title={t('SIGN_IN_FAILED')}>
              <p data-testid="sign-in-error">{error}</p>
              <p style={{ marginTop: 8 }}>
                <Link to="/sign-in" data-testid="sign-in-again">{t('SIGN_IN_AGAIN')}</Link>
              </p>
            </Alert>
          )
          : <Spinner label={t('SIGNING_YOU_IN')} />}
      </Card>
    </div>
  );
}
