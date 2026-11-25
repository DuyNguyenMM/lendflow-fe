import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Badge, Button, Card, DescriptionList, Field, FilePicker, PageHeader, Select, TextInput, formatDate } from '@lendflow/ui';
import { Api, qk } from '../../api/endpoints';
import { ApiError } from '../../api/client';
import type { OcrData, OnboardingView } from '../../api/types';
import { FormError, fieldErrors } from '../../shared/helpers';
import { msg } from '../../shared/messages';
import { EKYC } from '../../shared/rules';
import { t } from '../../shared/text';
import { OnboardingStepper } from './OnboardingRoutes';

/** Same checks the API does, so the customer gets instant feedback. */
export async function checkImageFile(file: File): Promise<string | null> {
  if (!EKYC.imageTypes.includes(file.type)) return msg('IMAGE_TYPE');
  if (file.size > EKYC.imageMaxBytes) return msg('IMAGE_TOO_LARGE');
  try {
    const bmp = await createImageBitmap(file);
    const long = Math.max(bmp.width, bmp.height), short = Math.min(bmp.width, bmp.height);
    bmp.close();
    if (long < EKYC.minWidth || short < EKYC.minHeight) return msg('IMAGE_TOO_SMALL');
  } catch {
    return msg('IMAGE_TYPE');
  }
  return null;
}

function ImagePicker({ label, file, onFile, error, testId }: { label: string; file: File | null; onFile: (f: File | null, err: string | null) => void; error?: string | null; testId: string }) {
  return (
    <FilePicker
      label={label}
      required
      accept="image/jpeg,image/png"
      hint={t('IDENTITY_IMAGE_HINT')}
      files={file ? [{ id: 'f', name: file.name, size: file.size }] : []}
      onFiles={async (fs) => { const f = fs[0]; onFile(f, await checkImageFile(f)); }}
      onRemove={() => onFile(null, null)}
      error={error}
      testId={testId}
    />
  );
}

export default function IdentityStep({ view }: { view: OnboardingView }) {
  const e = view.ekyc;
  const card = e.idCard;
  return (
    <div className="wizard page-medium">
      <PageHeader title={t('IDENTITY_TITLE')} subtitle={t('IDENTITY_SUBTITLE')} />
      <OnboardingStepper current="identity" view={view} />
      {view.status === 'EKYC_LOCKED' ? (
        <Alert tone="error" title={t('IDENTITY_LOCKED_TITLE')} data-testid="ekyc-locked">
          {msg('EKYC_LOCKED', { until: formatDate(e.lockedUntil) })}
        </Alert>
      ) : view.status === 'EKYC_PASSED' ? (
        <PassedCard view={view} />
      ) : !card ? (
        <IdCardUpload view={view} />
      ) : !card.confirmed ? (
        <ConfirmOcr view={view} />
      ) : (
        <SelfieUpload view={view} />
      )}
    </div>
  );
}

function IdCardUpload({ view }: { view: OnboardingView }) {
  const qc = useQueryClient();
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string | null>>({});
  const [apiError, setApiError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const canManual = view.ekyc.canEnterManually || (apiError instanceof ApiError && apiError.details.canEnterManually === true);

  if (manual) return <ManualEntry onCancel={() => setManual(false)} />;

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setApiError(null);
    const next = { front: front ? errs.front ?? null : msg('ID_FRONT_REQUIRED'), back: back ? errs.back ?? null : msg('ID_BACK_REQUIRED') };
    setErrs(next);
    if (next.front || next.back) return;
    setBusy(true);
    try {
      await Api.uploadIdCard(front!, back!);
      await qc.invalidateQueries({ queryKey: qk.onboarding });
    } catch (err) {
      setApiError(err);
      setErrs((x) => ({ ...x, ...fieldErrors(err) }));
      qc.invalidateQueries({ queryKey: qk.onboarding });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t('IDENTITY_CARD_TITLE')} subtitle={t('IDENTITY_CARD_SUBTITLE')}>
      <form className="lf-stack" onSubmit={submit} noValidate data-testid="id-card-form">
        <FormError error={apiError} testId="ekyc-error" />
        <div className="lf-grid-2">
          <ImagePicker label={t('IDENTITY_FRONT')} file={front} onFile={(f, er) => { setFront(f); setErrs((x) => ({ ...x, front: er })); }} error={errs.front} testId="id-front" />
          <ImagePicker label={t('IDENTITY_BACK')} file={back} onFile={(f, er) => { setBack(f); setErrs((x) => ({ ...x, back: er })); }} error={errs.back} testId="id-back" />
        </div>
        <div className="wizard-actions">
          {canManual ? (
            <Button variant="secondary" onClick={() => setManual(true)} data-testid="enter-manually">{t('IDENTITY_ENTER_MANUALLY')}</Button>
          ) : <span />}
          <Button type="submit" loading={busy} data-testid="id-card-submit">{t('IDENTITY_READ_CARD')}</Button>
        </div>
      </form>
    </Card>
  );
}

function ManualEntry({ onCancel }: { onCancel: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ fullName: '', idNumber: '', dateOfBirth: '', expiryDate: '', address: '', gender: 'MALE' as OcrData['gender'] });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (f.fullName.trim().length < 2) e.fullName = msg('FULL_NAME_REQUIRED');
    if (!/^\d{12}$/.test(f.idNumber)) e.idNumber = msg('ID_NUMBER_INVALID');
    if (!f.dateOfBirth) e.dateOfBirth = msg('DOB_REQUIRED');
    if (!f.expiryDate) e.expiryDate = msg('EXPIRY_REQUIRED');
    if (f.address.trim().length < 10) e.address = msg('ID_ADDRESS_REQUIRED');
    setErrs(e);
    setApiError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await Api.manualIdCard(f);
      await qc.invalidateQueries({ queryKey: qk.onboarding });
    } catch (err) {
      setErrs(fieldErrors(err));
      setApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t('IDENTITY_MANUAL_TITLE')} subtitle={t('IDENTITY_MANUAL_SUBTITLE')}>
      <form className="lf-stack" onSubmit={submit} noValidate data-testid="manual-id-form">
        <FormError error={apiError} testId="ekyc-error" />
        <Field label={t('PROFILE_FULL_NAME')} required error={errs.fullName} id="m-name"><TextInput value={f.fullName} onChange={(e) => set('fullName')(e.target.value)} autoComplete="name" data-testid="m-full-name" /></Field>
        <div className="lf-grid-2">
          <Field label={t('PROFILE_ID_NUMBER')} required error={errs.idNumber} id="m-id"><TextInput inputMode="numeric" maxLength={12} value={f.idNumber} onChange={(e) => set('idNumber')(e.target.value.replace(/\D/g, ''))} data-testid="m-id-number" /></Field>
          <Field label={t('IDENTITY_SEX')} id="m-gender">
            <Select value={f.gender} onChange={(e) => set('gender')(e.target.value)}>
              <option value="MALE">{t('IDENTITY_MALE')}</option>
              <option value="FEMALE">{t('IDENTITY_FEMALE')}</option>
            </Select>
          </Field>
          <Field label={t('PROFILE_DOB')} required error={errs.dateOfBirth} id="m-dob"><TextInput type="date" value={f.dateOfBirth} onChange={(e) => set('dateOfBirth')(e.target.value)} data-testid="m-dob" /></Field>
          <Field label={t('IDENTITY_EXPIRY')} required error={errs.expiryDate} id="m-exp"><TextInput type="date" value={f.expiryDate} onChange={(e) => set('expiryDate')(e.target.value)} data-testid="m-expiry" /></Field>
        </div>
        <Field label={t('PROFILE_ADDRESS')} required error={errs.address} id="m-addr"><TextInput value={f.address} onChange={(e) => set('address')(e.target.value)} data-testid="m-address" /></Field>
        <div className="wizard-actions">
          <Button variant="secondary" onClick={onCancel}>{t('IDENTITY_TRY_PHOTOS')}</Button>
          <Button type="submit" loading={busy} data-testid="manual-submit">{t('IDENTITY_SAVE_DETAILS')}</Button>
        </div>
      </form>
    </Card>
  );
}

function ConfirmOcr({ view }: { view: OnboardingView }) {
  const qc = useQueryClient();
  const ocr = view.ekyc.idCard!.ocr;
  const [fullName, setFullName] = useState(ocr.fullName);
  const [dob, setDob] = useState(ocr.dateOfBirth);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [retake, setRetake] = useState(false);
  if (retake) return <IdCardUpload view={{ ...view, ekyc: { ...view.ekyc, idCard: null } }} />;

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (fullName.trim().length < 2) e.fullName = msg('FULL_NAME_REQUIRED');
    if (!dob) e.dateOfBirth = msg('DOB_REQUIRED');
    setErrs(e); setApiError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await Api.confirmIdCard({ fullName, dateOfBirth: dob });
      await qc.invalidateQueries({ queryKey: qk.onboarding });
    } catch (err) {
      setErrs(fieldErrors(err)); setApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t('IDENTITY_OCR_TITLE')} subtitle={t('IDENTITY_OCR_SUBTITLE')}>
      <form className="lf-stack" onSubmit={submit} noValidate data-testid="ocr-form">
        <FormError error={apiError} testId="ekyc-error" />
        <div className="ocr-grid">
          <Field label={t('PROFILE_FULL_NAME')} required error={errs.fullName} id="ocr-name"><TextInput value={fullName} onChange={(e) => setFullName(e.target.value)} data-testid="ocr-full-name" /></Field>
          <Field label={t('PROFILE_DOB')} required error={errs.dateOfBirth} id="ocr-dob"><TextInput type="date" value={dob} onChange={(e) => setDob(e.target.value)} data-testid="ocr-dob" /></Field>
        </div>
        <DescriptionList columns={2} items={[
          { term: t('PROFILE_ID_NUMBER'), value: ocr.idNumber, testId: 'ocr-id-number' },
          { term: t('IDENTITY_SEX'), value: ocr.gender === 'MALE' ? t('IDENTITY_MALE') : t('IDENTITY_FEMALE') },
          { term: t('IDENTITY_EXPIRY'), value: formatDate(ocr.expiryDate), testId: 'ocr-expiry' },
          { term: t('PROFILE_ADDRESS'), value: ocr.address, testId: 'ocr-address' },
        ]} />
        <div className="wizard-actions">
          <Button variant="secondary" onClick={() => setRetake(true)} data-testid="retake-id">{t('IDENTITY_RETAKE')}</Button>
          <Button type="submit" loading={busy} data-testid="ocr-confirm">{t('IDENTITY_OCR_CONFIRM')}</Button>
        </div>
      </form>
    </Card>
  );
}

function SelfieUpload({ view }: { view: OnboardingView }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [apiError, setApiError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const left = view.ekyc.faceAttemptsLeftToday;

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setApiError(null);
    if (!file) { setErr(msg('SELFIE_REQUIRED')); return; }
    if (err) return;
    setBusy(true);
    try {
      await Api.uploadSelfie(file);
    } catch (e) {
      setApiError(e);
      setFile(null);
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: qk.onboarding });
      qc.invalidateQueries({ queryKey: qk.me });
    }
  }

  return (
    <Card title={t('IDENTITY_SELFIE_TITLE')} subtitle={t('IDENTITY_SELFIE_SUBTITLE')}>
      <form className="lf-stack" onSubmit={submit} noValidate data-testid="selfie-form">
        <Alert tone="success" title={t('IDENTITY_CARD_SAVED')}>{view.ekyc.idCard!.ocr.fullName} · {view.ekyc.idCard!.ocr.idNumber}</Alert>
        <FormError error={apiError} testId="ekyc-error" />
        <ImagePicker label={t('IDENTITY_SELFIE')} file={file} onFile={(f, e) => { setFile(f); setErr(e); }} error={err} testId="selfie" />
        <p className="lf-muted lf-small" data-testid="face-attempts-left">
          {t('IDENTITY_ATTEMPTS_LEFT', { left, max: EKYC.maxFaceFailuresPerDay })}
        </p>
        <div className="wizard-actions">
          <span />
          <Button type="submit" loading={busy} data-testid="selfie-submit">{t('IDENTITY_CHECK_SELFIE')}</Button>
        </div>
      </form>
    </Card>
  );
}

function PassedCard({ view }: { view: OnboardingView }) {
  const nav = useNavigate();
  const s = view.ekyc.selfie;
  return (
    <Card data-testid="ekyc-passed">
      <div className="lf-stack">
        <Alert tone="success" title={t('IDENTITY_PASSED_TITLE')}>{t('IDENTITY_PASSED_BODY')}</Alert>
        <DescriptionList items={[
          { term: t('IDENTITY_NAME'), value: view.ekyc.idCard?.ocr.fullName },
          { term: t('PROFILE_ID_NUMBER'), value: view.ekyc.idCard?.ocr.idNumber },
          {
            term: t('REVIEW_FACE_MATCH'),
            value: (
              <span className="lf-row">
                {s?.faceScore ?? '—'} / 100{' '}
                {view.ekyc.reviewFlags.length > 0 && <Badge tone="warning">{t('IDENTITY_WILL_BE_REVIEWED')}</Badge>}
              </span>
            ),
            testId: 'face-score',
          },
        ]} />
        <div className="wizard-actions"><span /><Button onClick={() => nav('/app/onboarding/details')} data-testid="to-details">{t('CONTINUE')}</Button></div>
      </div>
    </Card>
  );
}
