import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Card, Checkbox, Field, PageHeader, RadioCards, TextInput } from '@lendflow/ui';
import { Api, qk } from '../../api/endpoints';
import type { EmploymentType, OnboardingView } from '../../api/types';
import { FormError, fieldErrors, groupDigits, toAmount } from '../../shared/helpers';
import { msg } from '../../shared/messages';
import { EMPLOYMENT_LABEL } from '../../shared/rules';
import { t } from '../../shared/text';
import { OnboardingStepper } from './OnboardingRoutes';

export default function DetailsStep({ view }: { view: OnboardingView }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const p = view.profile;
  const [f, setF] = useState({
    employmentType: (p?.employmentType ?? '') as EmploymentType | '',
    occupation: p?.occupation ?? '',
    employerName: p?.employerName ?? '',
    monthlyIncome: p ? p.monthlyIncome.toLocaleString('en-US') : '',
    existingMonthlyDebt: p ? p.existingMonthlyDebt.toLocaleString('en-US') : '0',
    currentAddressSameAsId: p?.currentAddressSameAsId ?? true,
    currentAddress: p?.currentAddress ?? '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setApiError(null);
    const e: Record<string, string> = {};
    if (!f.employmentType) e.employmentType = msg('EMPLOYMENT_REQUIRED');
    if (f.occupation.trim().length < 2) e.occupation = msg('OCCUPATION_REQUIRED');
    if (f.employmentType === 'SALARIED' && f.employerName.trim().length < 2) e.employerName = msg('EMPLOYER_REQUIRED');
    const income = toAmount(f.monthlyIncome);
    if (income === null || income <= 0) e.monthlyIncome = msg('INCOME_REQUIRED');
    else if (Number.isNaN(income)) e.monthlyIncome = msg('AMOUNT_NOT_WHOLE');
    const debt = toAmount(f.existingMonthlyDebt);
    if (debt === null || Number.isNaN(debt) || debt < 0) e.existingMonthlyDebt = msg('DEBT_INVALID');
    const addr = f.currentAddress.trim();
    if (!f.currentAddressSameAsId && (addr.length < 10 || addr.length > 255)) e.currentAddress = msg('ADDRESS_INVALID');
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await Api.saveProfile({
        employmentType: f.employmentType as EmploymentType, occupation: f.occupation.trim(), employerName: f.employerName.trim(),
        monthlyIncome: income!, existingMonthlyDebt: debt!, currentAddressSameAsId: f.currentAddressSameAsId, currentAddress: f.currentAddressSameAsId ? '' : addr,
      });
      await qc.invalidateQueries({ queryKey: qk.onboarding });
      nav('/app/onboarding/documents');
    } catch (err) {
      setErrs(fieldErrors(err)); setApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wizard page-medium">
      <PageHeader title={t('DETAILS_TITLE')} subtitle={t('DETAILS_SUBTITLE')} />
      <OnboardingStepper current="details" view={view} />
      <Card>
        <form className="lf-stack" onSubmit={submit} noValidate data-testid="details-form">
          <FormError error={apiError} />
          <RadioCards
            legend={t('DETAILS_EMPLOYMENT_LEGEND')}
            name="employmentType"
            value={f.employmentType}
            onChange={(v) => set('employmentType')(v)}
            error={errs.employmentType}
            options={(Object.keys(EMPLOYMENT_LABEL) as EmploymentType[]).map((k) => ({ value: k, label: EMPLOYMENT_LABEL[k] }))}
          />
          <div className="lf-grid-2">
            <Field label={t('DETAILS_OCCUPATION')} required error={errs.occupation} id="occupation"><TextInput value={f.occupation} onChange={(e) => set('occupation')(e.target.value)} data-testid="occupation" /></Field>
            <Field label={t('DETAILS_EMPLOYER')} required={f.employmentType === 'SALARIED'} error={errs.employerName} id="employer"><TextInput value={f.employerName} onChange={(e) => set('employerName')(e.target.value)} autoComplete="organization" data-testid="employer" /></Field>
            <Field label={t('DETAILS_INCOME')} required error={errs.monthlyIncome} hint={t('DETAILS_INCOME_HINT')} id="income">
              <TextInput inputMode="numeric" value={f.monthlyIncome} onChange={(e) => set('monthlyIncome')(groupDigits(e.target.value))} data-testid="monthly-income" />
            </Field>
            <Field label={t('DETAILS_DEBT')} required error={errs.existingMonthlyDebt} hint={t('DETAILS_DEBT_HINT')} id="debt">
              <TextInput inputMode="numeric" value={f.existingMonthlyDebt} onChange={(e) => set('existingMonthlyDebt')(groupDigits(e.target.value))} data-testid="existing-debt" />
            </Field>
          </div>
          <Checkbox
            label={t('DETAILS_SAME_ADDRESS')}
            checked={f.currentAddressSameAsId}
            onChange={(e) => set('currentAddressSameAsId')(e.target.checked)}
            data-testid="same-address"
          />
          {!f.currentAddressSameAsId && (
            <Field label={t('DETAILS_CURRENT_ADDRESS')} required error={errs.currentAddress} hint={t('DETAILS_CURRENT_ADDRESS_HINT')} id="current-address">
              <TextInput value={f.currentAddress} onChange={(e) => set('currentAddress')(e.target.value)} autoComplete="street-address" data-testid="current-address" />
            </Field>
          )}
          <div className="wizard-actions">
            <Button variant="secondary" onClick={() => nav('/app/onboarding/identity')}>{t('BACK')}</Button>
            <Button type="submit" loading={busy} data-testid="details-submit">{t('SAVE_AND_CONTINUE')}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
