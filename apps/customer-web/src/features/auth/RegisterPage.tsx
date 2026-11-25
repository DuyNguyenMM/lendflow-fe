import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, Button, Card, Checkbox, Field, TextInput } from '@lendflow/ui';
import { Api } from '../../api/endpoints';
import type { OtpSettings } from '../../api/types';
import { FormError, fieldErrors } from '../../shared/helpers';
import { msg } from '../../shared/messages';
import { validateEmail, validatePassword, validatePhone } from '../../shared/rules';
import { t } from '../../shared/text';

export default function RegisterPage() {
  const nav = useNavigate();
  const [form, setForm] = useState({ phone: '', email: '', password: '', confirm: '', acceptTerms: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [otp, setOtp] = useState<OtpSettings | null>(null);
  const set = (k: keyof typeof form) => (v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  // A local environment can be told to use a known code, or none at all; say so before they start.
  useEffect(() => { Api.otpSettings().then(setOtp).catch(() => setOtp(null)); }, []);

  function validate() {
    const e: Record<string, string> = {};
    const p = validatePhone(form.phone); if (p) e.phone = p;
    const m = validateEmail(form.email); if (m) e.email = m;
    const w = validatePassword(form.password); if (w) e.password = w;
    if (!w && form.confirm !== form.password) e.confirm = msg('PASSWORD_MISMATCH');
    if (!form.acceptTerms) e.acceptTerms = msg('TERMS_REQUIRED');
    return e;
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setApiError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    try {
      const ch = await Api.register({ phone: form.phone.trim(), email: form.email.trim(), password: form.password, acceptTerms: true });
      nav(`/register/verify?c=${ch.challengeId}`, { state: { phone: form.phone.trim() } });
    } catch (err) {
      setErrors(fieldErrors(err));
      setApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <Card className="auth-card">
        <h1>{t('REGISTER_TITLE')}</h1>
        <p className="sub">{t('REGISTER_SUB')}</p>
        <form className="lf-stack" onSubmit={onSubmit} noValidate data-testid="register-form">
          <FormError error={apiError} />
          {otp && otp.mode !== 'random' && (
            <Alert
              tone="info"
              title={otp.autoVerify ? t('OTP_MODE_OFF_TITLE') : t('OTP_MODE_FIXED_TITLE')}
              data-testid="otp-mode-notice"
            >
              {otp.autoVerify ? t('OTP_MODE_OFF') : t('OTP_MODE_FIXED', { code: otp.code ?? '' })}
            </Alert>
          )}
          <Field label={t('FIELD_MOBILE')} required error={errors.phone} hint={t('FIELD_MOBILE_HINT')} id="phone">
            <TextInput type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={form.phone} onChange={(e) => set('phone')(e.target.value.replace(/\D/g, ''))} data-testid="phone" />
          </Field>
          <Field label={t('FIELD_EMAIL')} required error={errors.email} id="email">
            <TextInput type="email" autoComplete="email" value={form.email} onChange={(e) => set('email')(e.target.value)} data-testid="email" />
          </Field>
          <Field label={t('FIELD_PASSWORD')} required error={errors.password} hint={t('FIELD_PASSWORD_HINT')} id="password">
            <PasswordInput value={form.password} onChange={set('password')} show={showPw} onToggle={() => setShowPw((s) => !s)} testId="password" autoComplete="new-password" />
          </Field>
          <Field label={t('FIELD_CONFIRM_PASSWORD')} required error={errors.confirm} id="confirm">
            <TextInput type={showPw ? 'text' : 'password'} autoComplete="new-password" value={form.confirm} onChange={(e) => set('confirm')(e.target.value)} data-testid="confirm-password" />
          </Field>
          <Checkbox
            checked={form.acceptTerms}
            onChange={(e) => set('acceptTerms')(e.target.checked)}
            error={errors.acceptTerms}
            data-testid="accept-terms"
            label={(
              <>
                {t('TERMS_LABEL_BEFORE')}
                <a href="#terms">{t('TERMS_LINK')}</a>
                {t('TERMS_LABEL_MIDDLE')}
                <a href="#privacy">{t('PRIVACY_LINK')}</a>
                {t('TERMS_LABEL_AFTER')}
              </>
            )}
          />
          <Button type="submit" block loading={busy} data-testid="register-submit">{t('CONTINUE')}</Button>
        </form>
      </Card>
      <p className="auth-foot">{t('REGISTER_HAVE_ACCOUNT')} <Link to="/sign-in">{t('SIGN_IN_TITLE')}</Link></p>
    </div>
  );
}

export function PasswordInput({ value, onChange, show, onToggle, testId, autoComplete, id, ...aria }: {
  value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void; testId: string; autoComplete: string; id?: string;
  'aria-describedby'?: string; 'aria-invalid'?: boolean; 'aria-required'?: boolean;
}) {
  return (
    <div className="password-wrap">
      <TextInput id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} {...aria} />
      <Button
        variant="ghost"
        size="sm"
        onClick={onToggle}
        aria-pressed={show}
        aria-label={show ? t('PASSWORD_HIDE_LABEL') : t('PASSWORD_SHOW_LABEL')}
      >
        {show ? t('PASSWORD_HIDE') : t('PASSWORD_SHOW')}
      </Button>
    </div>
  );
}
