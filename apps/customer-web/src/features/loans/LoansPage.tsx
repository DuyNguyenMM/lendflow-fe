import { Link } from 'react-router';
import { Alert, Card, EmptyState, PageHeader, Spinner, formatDate, formatRate, formatVND } from '@lendflow/ui';
import { useContracts, useLoans, useMe } from '../../api/endpoints';
import { errorText } from '../../api/client';
import { StatusBadge } from '../../shared/helpers';
import { msg } from '../../shared/messages';
import { APPLICATION_LABEL, CONTRACT_LABEL, PRODUCT_NAME } from '../../shared/status';
import { t } from '../../shared/text';

export default function LoansPage() {
  const me = useMe();
  const loans = useLoans();
  const contracts = useContracts();
  const verified = me.data?.onboardingStatus === 'VERIFIED';
  return (
    <div className="lf-stack" style={{ gap: 24 }}>
      <PageHeader
        title={t('LOANS_TITLE')}
        subtitle={t('LOANS_SUBTITLE')}
        actions={verified
          ? <Link to="/app/loans/apply" className="lf-btn lf-btn-primary" data-testid="loans-apply">{t('DASH_APPLY')}</Link>
          : <span className="lf-small lf-muted" data-testid="apply-locked-reason">{msg('NOT_VERIFIED')}</span>}
      />
      <Card title={t('LOANS_CONTRACTS_CARD')} flush>
        {contracts.isPending ? <div style={{ padding: 24 }}><Spinner /></div> : contracts.isError ? <Alert tone="error">{errorText(contracts.error)}</Alert> : contracts.data.length === 0 ? (
          <EmptyState title={t('LOANS_NO_CONTRACTS_TITLE')}>{t('LOANS_NO_CONTRACTS_BODY')}</EmptyState>
        ) : (
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="contracts-table">
              <thead>
                <tr>
                  <th>{t('COL_CONTRACT')}</th>
                  <th>{t('COL_PRODUCT')}</th>
                  <th className="num">{t('COL_AMOUNT')}</th>
                  <th className="num">{t('COL_RATE')}</th>
                  <th>{t('COL_NEXT_PAYMENT')}</th>
                  <th>{t('COL_STATUS')}</th>
                </tr>
              </thead>
              <tbody>
                {contracts.data.map((k) => (
                  <tr key={k.contractNo}>
                    <td><Link to={`/app/contracts/${k.contractNo}`}>{k.contractNo}</Link></td>
                    <td>{PRODUCT_NAME[k.product]}</td>
                    <td className="num">{formatVND(k.principal)}</td>
                    <td className="num">{formatRate(k.rate)}</td>
                    <td>{k.nextDue ? `${formatVND(k.nextDue.amount)} · ${formatDate(k.nextDue.dueDate)}` : '—'}</td>
                    <td><StatusBadge status={k.status} map={CONTRACT_LABEL} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title={t('LOANS_APPLICATIONS_CARD')} flush>
        {loans.isPending ? <div style={{ padding: 24 }}><Spinner /></div> : loans.isError ? <Alert tone="error">{errorText(loans.error)}</Alert> : loans.data.length === 0 ? (
          <EmptyState title={t('LOANS_NO_APPLICATIONS_TITLE')}>{t('LOANS_NO_APPLICATIONS_BODY')}</EmptyState>
        ) : (
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="applications-table">
              <thead>
                <tr>
                  <th>{t('COL_APPLICATION')}</th>
                  <th>{t('COL_PRODUCT')}</th>
                  <th className="num">{t('COL_AMOUNT')}</th>
                  <th className="num">{t('COL_TERM')}</th>
                  <th>{t('COL_SUBMITTED')}</th>
                  <th>{t('COL_STATUS')}</th>
                </tr>
              </thead>
              <tbody>
                {loans.data.map((a) => (
                  <tr key={a.id}>
                    <td><Link to={`/app/loans/applications/${a.id}`}>{a.id}</Link></td>
                    <td>{PRODUCT_NAME[a.product]}</td>
                    <td className="num">{formatVND(a.amount)}</td>
                    <td className="num">{a.termMonths} {t('MONTHS_SUFFIX')}</td>
                    <td>{formatDate(a.createdAt)}</td>
                    <td><StatusBadge status={a.status} map={APPLICATION_LABEL} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
