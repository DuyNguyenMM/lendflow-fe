import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, DescriptionList, Modal, PageHeader, Spinner, Syncing, Timeline, formatDate, formatDateTime, formatRate, formatVND } from '@lendflow/ui';
import { t } from '../../shared/text';
import { WaitingForBank } from '../../shared/waiting';
import { Api, useLoan } from '../../api/endpoints';
import { errorText } from '../../api/client';
import type { CollateralView, LoanApplication } from '../../api/types';
import { FormError, StatusBadge } from '../../shared/helpers';
import { APPLICATION_LABEL, COLLATERAL_LABEL, PRODUCT_NAME } from '../../shared/status';
import { COLLATERAL_RULES } from '../../shared/rules';

const HISTORY_LABEL: Record<string, string> = {
  SUBMITTED: 'Application submitted', MANUAL_REVIEW: 'Under review by a credit officer', ESCALATED: 'Under review by a senior officer',
  APPROVED: 'Approved', REJECTED: 'Not approved', COUNTER_OFFERED: 'New offer sent', WITHDRAWN: 'Withdrawn', CANCELLED: 'Cancelled',
};

export default function ApplicationPage() {
  const { id = '' } = useParams();
  const q = useLoan(id);
  if (q.isPending) return <Spinner />;
  if (q.isError) return <Alert tone="error">{errorText(q.error)}</Alert>;
  const a = q.data;
  return (
    <div className="lf-stack page-medium" style={{ gap: 20 }}>
      <PageHeader
        back={<Link className="lf-back" to="/app/loans">← Loans</Link>}
        title={t('APP_TITLE', { product: PRODUCT_NAME[a.product] })}
        subtitle={<span className="lf-mono" data-testid="application-id">{a.id}</span>}
        actions={<><WaitingForBank syncing={a.syncing} onRefresh={() => { void q.refetch(); }} testId="application-waiting" /><StatusBadge status={a.status} map={APPLICATION_LABEL} testId="application-status" /></>}
      />
      <Outcome a={a} />
      <Card title={t('APP_DETAILS')}>
        <DescriptionList columns={2} items={[
          { term: t('COL_AMOUNT'), value: formatVND(a.amount), testId: 'app-amount' },
          { term: t('COL_TERM'), value: `${a.termMonths} ${t('MONTHS_SUFFIX')}`, testId: 'app-term' },
          { term: t('APP_PURPOSE'), value: a.purpose },
          { term: t('COL_SUBMITTED'), value: formatDateTime(a.createdAt) },
          { term: t('APP_INDICATIVE_RATE'), value: formatRate(a.quote.rate) },
          { term: t('APP_INDICATIVE_EMI'), value: formatVND(a.quote.emi) },
        ]} />
      </Card>
      {a.collateral && <CollateralCard c={a.collateral} amount={a.amount} />}
      <Card title={t('APP_HISTORY')}>
        <Timeline items={a.history.map((h) => ({
          title: HISTORY_LABEL[h.status] ?? h.status,
          meta: formatDateTime(h.at),
          tone: h.status === 'APPROVED' ? 'success' : h.status === 'REJECTED' ? 'danger' : h.status === 'COUNTER_OFFERED' ? 'warning' : undefined,
        }))} />
      </Card>
    </div>
  );
}

function Outcome({ a }: { a: LoanApplication }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const act = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name); setError(null);
    try { await fn(); await qc.invalidateQueries(); } catch (e) { setError(e); } finally { setBusy(null); setConfirm(false); }
  };
  const canWithdraw = ['SUBMITTED', 'MANUAL_REVIEW', 'ESCALATED'].includes(a.status);

  return (
    <>
      <FormError error={error} testId="application-error" />
      {a.status === 'SUBMITTED' && (
        <Alert tone="info" title={t('APP_ASSESSING_TITLE')}>{t('APP_ASSESSING_BODY')}</Alert>
      )}
      {(a.status === 'MANUAL_REVIEW' || a.status === 'ESCALATED') && (
        <Alert tone="info" title={t('APP_REVIEW_TITLE')} data-testid="under-review">
          {t('APP_REVIEW_BODY')}
          {a.collateral && a.collateral.status !== 'APPRAISED' ? t('APP_REVIEW_COLLATERAL') : ''}
        </Alert>
      )}
      {a.status === 'REJECTED' && (
        <Alert tone="error" title={t('APP_REJECTED_TITLE')} data-testid="rejection">
          <span data-testid="rejection-message">{a.decision?.message}</span>
        </Alert>
      )}
      {a.status === 'APPROVED' && (
        <Card data-testid="approved">
          <div className="lf-stack">
            <Alert tone="success" title={t('APP_APPROVED_TITLE')}>
              {t('APP_APPROVED_BODY', {
                amount: formatVND(a.decision?.amount),
                months: a.decision?.termMonths ?? '',
                rate: formatRate(a.decision?.rate),
              })}
            </Alert>
            {a.contractNo ? (
              <div>
                <Link className="lf-btn lf-btn-primary" to={`/app/contracts/${a.contractNo}`} data-testid="go-to-contract">
                  {t('APP_GO_TO_CONTRACT', { contractNo: a.contractNo })}
                </Link>
              </div>
            ) : (
              <div className="lf-row"><Syncing label={t('WAITING_CONTRACT')} /></div>
            )}
          </div>
        </Card>
      )}
      {a.status === 'COUNTER_OFFERED' && a.offer && (
        <Card title={t('APP_OFFER_TITLE')} data-testid="counter-offer">
          <div className="lf-stack">
            <DescriptionList columns={2} items={[
              { term: t('COL_AMOUNT'), value: formatVND(a.offer.amount), testId: 'offer-amount' },
              { term: t('COL_TERM'), value: `${a.offer.termMonths} ${t('MONTHS_SUFFIX')}`, testId: 'offer-term' },
              { term: t('APP_OFFER_RATE'), value: formatRate(a.offer.rate) },
              { term: t('APP_OFFER_EMI'), value: formatVND(a.offer.emi), testId: 'offer-emi' },
            ]} />
            <p className="lf-muted lf-small">
              {t('APP_OFFER_NOTE_BEFORE', { amount: formatVND(a.amount), months: a.termMonths })}
              <strong data-testid="offer-expiry">{formatDate(a.offer.expiresOn)}</strong>.
            </p>
            <div className="lf-row">
              <Button onClick={() => act('accept', () => Api.respondOffer(a.id, true))} loading={busy === 'accept'} disabled={a.syncing} data-testid="offer-accept">{t('APP_OFFER_ACCEPT')}</Button>
              <Button variant="secondary" onClick={() => act('decline', () => Api.respondOffer(a.id, false))} loading={busy === 'decline'} disabled={a.syncing} data-testid="offer-decline">{t('APP_OFFER_DECLINE')}</Button>
            </div>
          </div>
        </Card>
      )}
      {a.status === 'WITHDRAWN' && <Alert tone="info">{t('APP_WITHDRAWN')}</Alert>}
      {a.status === 'CANCELLED' && <Alert tone="info" data-testid="cancelled">{t('APP_CANCELLED')}</Alert>}
      {canWithdraw && (
        <div>
          <Button variant="danger" onClick={() => setConfirm(true)} data-testid="withdraw">{t('APP_WITHDRAW')}</Button>
        </div>
      )}
      <Modal open={confirm} title={t('APP_WITHDRAW_CONFIRM_TITLE')} onClose={() => setConfirm(false)} footer={<>
        <Button variant="secondary" onClick={() => setConfirm(false)}>{t('APP_WITHDRAW_KEEP')}</Button>
        <Button variant="danger" onClick={() => act('withdraw', () => Api.withdraw(a.id))} loading={busy === 'withdraw'} data-testid="withdraw-confirm">{t('APP_WITHDRAW_YES')}</Button>
      </>}>
        <p>{t('APP_WITHDRAW_BODY')}</p>
      </Modal>
    </>
  );
}

function CollateralCard({ c, amount }: { c: CollateralView; amount: number }) {
  const rule = COLLATERAL_RULES[c.type];
  return (
    <Card title={t('COLLATERAL_CARD')} actions={<StatusBadge status={c.status} map={COLLATERAL_LABEL} testId="collateral-status" />} data-testid="collateral-card">
      <div className="lf-stack">
        <DescriptionList columns={2} items={[
          { term: t('COLLATERAL_TYPE'), value: rule.label },
          { term: t('COLLATERAL_OWNERSHIP'), value: c.ownership === 'SOLE' ? t('COLLATERAL_OWNER_ME') : t('COLLATERAL_OWNER_SPOUSE') },
          { term: t('COLLATERAL_DESCRIPTION'), value: c.description },
          { term: t('COLLATERAL_YOUR_ESTIMATE'), value: formatVND(c.estimatedValue) },
          ...(c.appraisal ? [
            { term: t('COLLATERAL_APPRAISED_VALUE'), value: formatVND(c.appraisal.value), testId: 'appraised-value' },
            { term: t('COLLATERAL_MAX_LOAN', { ltv: c.appraisal.maxLtv }), value: formatVND(c.appraisal.maxAmount), testId: 'max-amount' },
            { term: t('COLLATERAL_VALID_UNTIL'), value: formatDate(c.appraisal.validUntil) },
            { term: t('COLLATERAL_LTV'), value: `${((amount / c.appraisal.value) * 100).toFixed(2)}%`, testId: 'ltv' },
          ] : []),
          ...(c.pledge ? [{ term: t('COLLATERAL_REGISTRATION'), value: `${c.pledge.registrationNo} · ${formatDate(c.pledge.registeredAt)}` }] : []),
        ]} />
        {c.status === 'REJECTED' && <Alert tone="error" title={t('COLLATERAL_REJECTED_TITLE')}>{c.rejectionReason}</Alert>}
        <p className="lf-small lf-muted">{t('COLLATERAL_DOCUMENTS', { files: c.documents.map((d) => d.fileName).join(', ') })}</p>
      </div>
    </Card>
  );
}
