import { Link } from 'react-router';
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from '@lendflow/ui';
import { useContracts, useLoanDrafts, useLoans, useMe, useOnboarding } from '../../api/endpoints';
import { errorText } from '../../api/client';
import { msg } from '../../shared/messages';
import { t } from '../../shared/text';
import { GROUPS, type RequestGroup, type RequestRow, buildRequests, inGroup } from './model';

const GROUP_TITLE: Record<RequestGroup, string> = {
  IN_PROGRESS: t('REQ_GROUP_IN_PROGRESS'),
  APPROVED: t('REQ_GROUP_APPROVED'),
  REJECTED: t('REQ_GROUP_REJECTED'),
};
const GROUP_EMPTY: Record<RequestGroup, string> = {
  IN_PROGRESS: t('REQ_EMPTY_IN_PROGRESS'),
  APPROVED: t('REQ_EMPTY_APPROVED'),
  REJECTED: t('REQ_EMPTY_REJECTED'),
};

/**
 * Everything the customer has asked the bank for, in one place: the loans, the identity check,
 * and whatever is added later. Three sections, because the only thing a customer wants to know is
 * whether a request is settled, still moving, or finished badly.
 */
export default function RequestsPage() {
  const me = useMe();
  const onboarding = useOnboarding();
  const loans = useLoans();
  const contracts = useContracts();
  const drafts = useLoanDrafts();
  const verified = me.data?.onboardingStatus === 'VERIFIED';

  if (onboarding.isPending || loans.isPending) return <Spinner />;
  const error = onboarding.error ?? loans.error;
  if (error) return <Alert tone="error">{errorText(error)}</Alert>;

  const rows = buildRequests(onboarding.data, loans.data, contracts.data, drafts.data);
  const waiting = rows.filter((r) => r.missing > 0).length;

  return (
    <div className="lf-stack" style={{ gap: 24 }}>
      <PageHeader
        title={t('REQ_TITLE')}
        subtitle={t('REQ_SUBTITLE')}
        actions={
          <Link to="/app/loans/apply" className="lf-btn lf-btn-primary" data-testid="requests-apply">
            {verified ? t('DASH_APPLY') : t('DASH_APPLY_UNVERIFIED')}
          </Link>
        }
      />

      {waiting > 0 && (
        <Alert tone="warning" title={t('REQ_WAITING_TITLE')} data-testid="requests-waiting">
          {t('REQ_WAITING', { count: waiting })}
        </Alert>
      )}

      {rows.length === 0 ? (
        <Card>
          <EmptyState title={t('REQ_NONE_TITLE')}>{t('REQ_NONE_BODY')}</EmptyState>
        </Card>
      ) : GROUPS.map((group) => {
        const section = inGroup(rows, group);
        return (
          <Card key={group} title={GROUP_TITLE[group]} data-testid={`requests-${group.toLowerCase()}`}>
            {section.length === 0 ? (
              <p className="lf-muted lf-small">{GROUP_EMPTY[group]}</p>
            ) : (
              <div className="request-list">
                {section.map((row) => <RequestTile key={row.key} row={row} />)}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function RequestTile({ row }: { row: RequestRow }) {
  return (
    <article className="request" data-testid={`request-${row.key}`}>
      <div className="request-head">
        <div className="request-name">
          <h3>{row.title}</h3>
          {row.reference && <span className="lf-small lf-muted" data-testid="request-reference">{row.reference}</span>}
          <Badge tone={row.tone} data-testid="request-status">{row.status}</Badge>
        </div>
        {row.action && (
          <Link
            to={row.action.to}
            className={`lf-btn lf-btn-sm ${row.missing > 0 ? 'lf-btn-primary' : 'lf-btn-ghost'}`}
            data-testid="request-action"
          >
            {row.action.label}
          </Link>
        )}
      </div>
      {row.summary && <p className="lf-muted lf-small request-summary">{row.summary}</p>}
      {row.docs.length > 0 && (
        <div className="request-docs">
          <p className="lf-small" data-testid="request-docs-line">
            {row.missing > 0
              ? t('REQ_DOCS_MISSING', { count: row.missing })
              : t('REQ_DOCS_COMPLETE')}
          </p>
          <ul className="check-list" aria-label={t('REQ_DOCS_LABEL')}>
            {row.docs.map((doc) => (
              <li key={doc.type} className={doc.provided ? undefined : 'missing'} data-testid={`request-doc-${doc.type}`}>
                <span className={`tick ${doc.provided ? 'ok' : 'no'}`} aria-hidden="true">{doc.provided ? '✓' : ''}</span>
                {doc.label}
                <span className="lf-sr-only">{doc.provided ? t('REQ_DOC_DONE') : t('REQ_DOC_TODO')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {row.key === 'verification' && row.missing === 0 && row.docs.length === 0 && (
        <p className="lf-small lf-muted">{msg('NOT_VERIFIED')}</p>
      )}
    </article>
  );
}
