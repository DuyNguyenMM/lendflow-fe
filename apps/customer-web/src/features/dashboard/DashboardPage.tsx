import { Link } from 'react-router';
import { Alert, Card, EmptyState, PageHeader, Spinner, Stat, formatDate, formatVND } from '@lendflow/ui';
import { useContracts, useLoans, useMe } from '../../api/endpoints';
import type { Contract, LoanApplication, OnboardingStatus } from '../../api/types';
import { StatusBadge } from '../../shared/helpers';
import { msg } from '../../shared/messages';
import { APPLICATION_LABEL, CONTRACT_LABEL, ONBOARDING_LABEL, PRODUCT_NAME } from '../../shared/status';
import { t } from '../../shared/text';

export const titleCase = (s: string) => s.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
const LIVE = ['PENDING_SIGNATURE', 'SIGNED', 'PENDING_DISBURSEMENT', 'ACTIVE', 'OVERDUE'];
const OPEN_APP = ['SUBMITTED', 'MANUAL_REVIEW', 'ESCALATED', 'COUNTER_OFFERED'];

export default function DashboardPage() {
  const me = useMe();
  const loans = useLoans();
  const contracts = useContracts();
  if (me.isPending) return <Spinner />;
  if (!me.data) return <Alert tone="error">{msg('SERVER')}</Alert>;
  const verified = me.data.onboardingStatus === 'VERIFIED';
  const live = (contracts.data ?? []).filter((k) => LIVE.includes(k.status));
  const open = (loans.data ?? []).filter((a) => OPEN_APP.includes(a.status) || (a.status === 'APPROVED' && !a.contractNo));
  const outstanding = live.reduce((s, k) => s + k.totalOutstanding, 0);
  const next = live.filter((k) => k.nextDue).sort((a, b) => a.nextDue!.dueDate.localeCompare(b.nextDue!.dueDate))[0];

  return (
    <div className="lf-stack" style={{ gap: 24 }}>
      <PageHeader
        title={me.data.fullName ? t('DASH_HELLO_NAMED', { name: titleCase(me.data.fullName) }) : t('DASH_HELLO')}
        subtitle={t('DASH_SUBTITLE')}
      />
      {!verified && <OnboardingCard status={me.data.onboardingStatus} />}
      {live.some((k) => k.status === 'OVERDUE') && (
        <Alert tone="error" title={t('DASH_OVERDUE_TITLE')} data-testid="overdue-banner">
          {t('DASH_OVERDUE_BODY')}{' '}
          <Link to={`/app/contracts/${live.find((k) => k.status === 'OVERDUE')!.contractNo}`}>{t('DASH_PAY_NOW')}</Link>
        </Alert>
      )}
      {live.some((k) => k.status === 'ACTIVE' || k.status === 'OVERDUE') && (
        <Card>
          <div className="kpis">
            <Stat label={t('DASH_TOTAL_OUTSTANDING')} value={formatVND(outstanding)} testId="kpi-outstanding" />
            <Stat label={t('DASH_NEXT_PAYMENT')} value={next ? formatVND(next.nextDue!.amount) : '—'} testId="kpi-next-amount" />
            <Stat label={t('DASH_DUE_ON')} value={next ? formatDate(next.nextDue!.dueDate) : '—'} testId="kpi-next-date" />
            <Stat label={t('DASH_ACTIVE_LOANS')} value={String(live.filter((k) => k.status === 'ACTIVE' || k.status === 'OVERDUE').length)} />
          </div>
        </Card>
      )}
      <div className="dash-grid">
        <Card title={t('DASH_YOUR_LOANS')} actions={<Link to="/app/loans" className="lf-btn lf-btn-ghost lf-btn-sm">{t('DASH_SEE_ALL')}</Link>}>
          {live.length === 0 && open.length === 0 ? (
            <EmptyState title={t('DASH_NO_LOANS_TITLE')}>{t('DASH_NO_LOANS_BODY')}</EmptyState>
          ) : (
            <div data-testid="dashboard-loans">
              {open.map((a) => <AppTile key={a.id} a={a} />)}
              {live.map((k) => <ContractTile key={k.contractNo} k={k} />)}
            </div>
          )}
        </Card>
        <Card title={t('DASH_NEED_MONEY')}>
          <div className="lf-stack">
            <p className="lf-muted">{t('DASH_PRODUCTS_LINE')}</p>
            {/* Open to everyone: the apply screen itself asks an unverified customer to verify,
                at the point where the service would refuse the application (rule R-PRD-5). */}
            <Link to="/app/loans/apply" className="lf-btn lf-btn-primary lf-btn-block" data-testid="dashboard-apply">
              {verified ? t('DASH_APPLY') : t('DASH_APPLY_UNVERIFIED')}
            </Link>
            {!verified && (
              <p id="apply-locked" className="lf-small lf-muted" data-testid="apply-locked-reason">{msg('NOT_VERIFIED')}</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function OnboardingCard({ status }: { status: OnboardingStatus }) {
  const cta = ['PHONE_VERIFIED', 'EKYC_PASSED', 'EKYC_LOCKED'].includes(status)
    ? t('DASH_SETUP_CONTINUE')
    : status === 'INFO_REQUESTED' ? t('DASH_SETUP_UPLOAD') : t('DASH_SETUP_VIEW');
  return (
    <Card data-testid="onboarding-card">
      <div className="lf-row-between">
        <div className="lf-stack-sm">
          <div className="lf-row">
            <h2>{t('DASH_SETUP_TITLE')}</h2>
            <StatusBadge status={status} map={ONBOARDING_LABEL} testId="dashboard-onboarding-status" />
          </div>
          <p className="lf-muted">{t('DASH_SETUP_BODY')}</p>
        </div>
        <Link to="/app/onboarding" className="lf-btn lf-btn-primary" data-testid="continue-onboarding">{cta}</Link>
      </div>
    </Card>
  );
}

function AppTile({ a }: { a: LoanApplication }) {
  return (
    <div className="loan-tile" data-testid={`tile-${a.id}`}>
      <div>
        <Link to={`/app/loans/applications/${a.id}`}>
          {t('TILE_APPLICATION', { product: PRODUCT_NAME[a.product], id: a.id })}
        </Link>
        <div className="lf-muted lf-small">
          {t('TILE_AMOUNT_OVER_TERM', { amount: formatVND(a.amount), months: a.termMonths })}
        </div>
      </div>
      <StatusBadge status={a.status} map={APPLICATION_LABEL} />
    </div>
  );
}

function ContractTile({ k }: { k: Contract }) {
  return (
    <div className="loan-tile" data-testid={`tile-${k.contractNo}`}>
      <div>
        <Link to={`/app/contracts/${k.contractNo}`}>{PRODUCT_NAME[k.product]} · {k.contractNo}</Link>
        <div className="lf-muted lf-small">
          {k.status === 'PENDING_SIGNATURE'
            ? t('TILE_SIGN_BY', { date: formatDate(k.signDeadline) })
            : k.nextDue
              ? t('TILE_NEXT_PAYMENT', { amount: formatVND(k.nextDue.amount), date: formatDate(k.nextDue.dueDate) })
              : formatVND(k.principal)}
        </div>
      </div>
      <StatusBadge status={k.status} map={CONTRACT_LABEL} />
    </div>
  );
}
