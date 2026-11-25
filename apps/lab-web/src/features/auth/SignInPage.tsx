import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Alert, Button, Card, Field, TextInput } from '@lendflow/ui';
import { useAuth } from '../../auth/AuthProvider';
import { TEXT } from '../../shared/labels';

export function SignInPage() {
  const { status, signInWithPassword, signInRedirect } = useAuth();
  const [params] = useSearchParams();
  const returnTo = params.get('returnTo') ?? '/';
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'signedIn') return <Navigate to={returnTo} replace />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInWithPassword(username.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow lf-stack" style={{ paddingTop: 48 }}>
      <Card title={TEXT.signInTitle} subtitle="The Lab needs the admin role, because it can change every service at once.">
        <div className="lf-stack">
          <Button data-testid="sign-in-keycloak" onClick={() => { void signInRedirect(returnTo); }} block>
            {TEXT.signInKeycloak}
          </Button>
          <hr className="lf-rule" />
          <form className="lf-stack" onSubmit={submit} noValidate>
            {error && <Alert tone="error" title="Not signed in" data-testid="sign-in-error">{error}</Alert>}
            <Field label="Username" required>
              <TextInput data-testid="username" value={username} autoComplete="username" onChange={(e) => setUsername(e.target.value)} required />
            </Field>
            <Field label="Password" required>
              <TextInput data-testid="password" type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            <Button type="submit" variant="secondary" loading={busy} data-testid="sign-in-submit" block>
              {TEXT.signInPassword}
            </Button>
          </form>
          <Alert tone="info" title="The account to use">
            <strong>admin</strong> with the password <strong>Lendflow1</strong>. The other staff accounts can sign in,
            but the Lab refuses them: they have no admin role.
          </Alert>
        </div>
      </Card>
    </div>
  );
}

export default SignInPage;
