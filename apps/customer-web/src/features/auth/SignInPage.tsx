import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, Card, Field, Spinner, TextInput } from '@lendflow/ui';
import { HOME, authWasRejected, clearAuthRejected, useAuth } from '../../auth/AuthProvider';
import { FormError } from '../../shared/helpers';
import { msg } from '../../shared/messages';
import { validatePhone } from '../../shared/rules';
import { t } from '../../shared/text';
import { PasswordInput } from './RegisterPage';

export default function SignInPage() {
  const auth = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const returnTo = params.get('returnTo') || HOME;
  const [phone, setPhone] = useState(params.get('phone') ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (auth.status === 'signedIn') nav(returnTo, { replace: true });
  }, [auth.status, nav, returnTo]);

  // Signed in a moment ago and refused anyway: going back to Keycloak would only fetch another
  // token it will refuse too. Stop and say so instead of spinning.
  const [rejected, setRejected] = useState(authWasRejected);

  useEffect(() => {
    if (rejected) return;
    if (auth.mode === 'keycloak' && auth.status === 'signedOut') auth.signInRedirect({ loginHint: phone || undefined, returnTo });
  }, [auth, phone, returnTo, rejected]);

  if (auth.mode === 'keycloak') {
    if (rejected) {
      return (
        <div className="page-narrow">
          <Card className="auth-card" data-testid="sign-in-rejected">
            <h1>{t('SIGN_IN_REJECTED_TITLE')}</h1>
            <p className="sub">{t('SIGN_IN_REJECTED_BODY')}</p>
            <div className="lf-stack">
              <Link className="lf-btn lf-btn-primary lf-btn-block" to="/register" data-testid="rejected-register">
                {t('SIGN_IN_REJECTED_REGISTER')}
              </Link>
              <Button
                variant="ghost"
                block
                onClick={() => { clearAuthRejected(); setRejected(false); }}
                data-testid="rejected-retry"
              >
                {t('SIGN_IN_REJECTED_RETRY')}
              </Button>
            </div>
          </Card>
        </div>
      );
    }
    return <div className="page-narrow"><Card><Spinner label={t('SIGN_IN_REDIRECTING')} /></Card></div>;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setApiError(null);
    const errs: Record<string, string> = {};
    const p = validatePhone(phone); if (p) errs.phone = p;
    if (!password) errs.password = msg('PASSWORD_REQUIRED');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await auth.signInWithPassword(phone.trim(), password);
    } catch (err) {
      setApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <Card className="auth-card">
        <h1>{t('SIGN_IN_TITLE')}</h1>
        <p className="sub">{t('SIGN_IN_SUB')}</p>
        <form className="lf-stack" onSubmit={onSubmit} noValidate data-testid="sign-in-form">
          <FormError error={apiError} testId="sign-in-error" />
          <Field label={t('FIELD_MOBILE')} required error={errors.phone} id="signin-phone">
            <TextInput type="tel" inputMode="numeric" autoComplete="username" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} data-testid="phone" />
          </Field>
          <Field label={t('FIELD_PASSWORD')} required error={errors.password} id="signin-password">
            <PasswordInput value={password} onChange={setPassword} show={show} onToggle={() => setShow((s) => !s)} testId="password" autoComplete="current-password" />
          </Field>
          <Button type="submit" block loading={busy} data-testid="sign-in-submit">{t('SIGN_IN_TITLE')}</Button>
        </form>
      </Card>
      <p className="auth-foot">{t('SIGN_IN_NEW_HERE')} <Link to="/register">{t('NAV_REGISTER')}</Link></p>
    </div>
  );
}
