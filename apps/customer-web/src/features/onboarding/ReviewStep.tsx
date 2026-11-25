import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Card, DescriptionList, PageHeader, formatDate, formatVND } from '@lendflow/ui';
import { Api } from '../../api/endpoints';
import type { OnboardingView } from '../../api/types';
import { FormError } from '../../shared/helpers';
import { DOC_LABEL, EMPLOYMENT_LABEL } from '../../shared/rules';
import { t } from '../../shared/text';
import { OnboardingStepper } from './OnboardingRoutes';

export default function ReviewStep({ view }: { view: OnboardingView }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ocr = view.ekyc.idCard?.ocr;
  const p = view.profile;

  async function submit() {
    setBusy(true); setError(null);
    try {
      await Api.submitOnboarding();
      await qc.invalidateQueries();
      nav('/app/onboarding/status');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wizard page-medium">
      <PageHeader title={t('REVIEW_TITLE')} subtitle={t('REVIEW_SUBTITLE')} />
      <OnboardingStepper current="review" view={view} />
      <FormError error={error} testId="submit-error" />
      <Card
        title={t('REVIEW_IDENTITY')}
        actions={<Button variant="ghost" size="sm" onClick={() => nav('/app/onboarding/identity')}>{t('REVIEW_VIEW')}</Button>}
      >
        <DescriptionList columns={2} items={[
          { term: t('PROFILE_FULL_NAME'), value: ocr?.fullName, testId: 'review-name' },
          { term: t('PROFILE_ID_NUMBER'), value: ocr?.idNumber },
          { term: t('PROFILE_DOB'), value: formatDate(ocr?.dateOfBirth) },
          { term: t('REVIEW_FACE_MATCH'), value: view.ekyc.selfie ? `${view.ekyc.selfie.faceScore} / 100` : '—' },
        ]} />
      </Card>
      <Card
        title={t('REVIEW_ABOUT_YOU')}
        actions={<Button variant="ghost" size="sm" onClick={() => nav('/app/onboarding/details')} data-testid="edit-details">{t('REVIEW_EDIT')}</Button>}
      >
        {p && <DescriptionList columns={2} items={[
          { term: t('PROFILE_EMPLOYMENT'), value: EMPLOYMENT_LABEL[p.employmentType] },
          { term: t('PROFILE_OCCUPATION'), value: p.occupation },
          { term: t('PROFILE_EMPLOYER'), value: p.employerName || '—' },
          { term: t('PROFILE_INCOME'), value: formatVND(p.monthlyIncome), testId: 'review-income' },
          { term: t('PROFILE_EXISTING_DEBT'), value: formatVND(p.existingMonthlyDebt) },
          { term: t('REVIEW_CURRENT_ADDRESS'), value: p.currentAddressSameAsId ? t('REVIEW_SAME_AS_ID') : p.currentAddress },
        ]} />}
      </Card>
      <Card
        title={t('REVIEW_DOCUMENTS')}
        actions={<Button variant="ghost" size="sm" onClick={() => nav('/app/onboarding/documents')} data-testid="edit-documents">{t('REVIEW_EDIT')}</Button>}
      >
        <DescriptionList items={view.requiredDocTypes.map((docType) => ({
          term: DOC_LABEL[docType],
          value: view.documents.filter((d) => d.type === docType).map((d) => d.fileName).join(', ') || t('REVIEW_MISSING'),
        }))} />
      </Card>
      <div className="wizard-actions">
        <Button variant="secondary" onClick={() => nav('/app/onboarding/documents')}>{t('BACK')}</Button>
        <Button onClick={submit} loading={busy} data-testid="onboarding-submit">{t('REVIEW_SUBMIT')}</Button>
      </div>
    </div>
  );
}
