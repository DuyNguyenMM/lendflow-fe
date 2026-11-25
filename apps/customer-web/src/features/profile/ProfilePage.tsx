import { Alert, Card, DescriptionList, PageHeader, Spinner, formatDate, formatVND } from '@lendflow/ui';
import { useMe, useOnboarding } from '../../api/endpoints';
import { errorText } from '../../api/client';
import { StatusBadge } from '../../shared/helpers';
import { EMPLOYMENT_LABEL } from '../../shared/rules';
import { ONBOARDING_LABEL } from '../../shared/status';
import { t } from '../../shared/text';

export default function ProfilePage() {
  const me = useMe();
  const ob = useOnboarding();
  if (me.isPending || ob.isPending) return <Spinner />;
  if (me.isError) return <Alert tone="error">{errorText(me.error)}</Alert>;
  const ocr = ob.data?.ekyc.idCard?.ocr;
  const p = ob.data?.profile;
  return (
    <div className="page-medium lf-stack">
      <PageHeader
        title={t('PROFILE_TITLE')}
        actions={<StatusBadge status={me.data.onboardingStatus} map={ONBOARDING_LABEL} />}
      />
      <Card title={t('PROFILE_ACCOUNT')}>
        <DescriptionList columns={2} items={[
          { term: t('PROFILE_CUSTOMER_NUMBER'), value: <span className="lf-mono">{me.data.customerId}</span>, testId: 'customer-id' },
          { term: t('PROFILE_MOBILE'), value: me.data.phone },
          { term: t('PROFILE_EMAIL'), value: me.data.email },
        ]} />
      </Card>
      {ocr && (
        <Card title={t('PROFILE_IDENTITY')}>
          <DescriptionList columns={2} items={[
            { term: t('PROFILE_FULL_NAME'), value: ocr.fullName },
            { term: t('PROFILE_ID_NUMBER'), value: ocr.idNumber },
            { term: t('PROFILE_DOB'), value: formatDate(ocr.dateOfBirth) },
            { term: t('PROFILE_ID_EXPIRES'), value: formatDate(ocr.expiryDate) },
            { term: t('PROFILE_ADDRESS'), value: ocr.address },
          ]} />
        </Card>
      )}
      {p && (
        <Card title={t('PROFILE_EMPLOYMENT_CARD')}>
          <DescriptionList columns={2} items={[
            { term: t('PROFILE_EMPLOYMENT'), value: EMPLOYMENT_LABEL[p.employmentType] },
            { term: t('PROFILE_OCCUPATION'), value: p.occupation },
            { term: t('PROFILE_EMPLOYER'), value: p.employerName || '—' },
            { term: t('PROFILE_INCOME'), value: formatVND(p.monthlyIncome) },
            { term: t('PROFILE_EXISTING_DEBT'), value: formatVND(p.existingMonthlyDebt) },
          ]} />
          <p className="lf-small lf-muted" style={{ marginTop: 12 }}>{t('PROFILE_CHANGE_NOTE')}</p>
        </Card>
      )}
    </div>
  );
}
