import { Link, useParams } from 'react-router';
import {
  Alert, Badge, Card, DescriptionList, EmptyState, PageHeader, Spinner, Stat, Timeline,
  formatDate, formatVND,
} from '@lendflow/ui';
import { useCustomer360 } from '../../api/endpoints';
import { ApiError } from '../../api/client';
import { COLLATERAL_TYPE_LABELS, PRODUCT_LABELS, TEXT } from '../../shared/labels';
import {
  ApplicationStatusBadge, AppraisalStatusBadge, AutoOutcomeBadge, CaseStatusBadge, Dti, FlagChips,
  GradeBadge, PriorityCell, RefusalAlert, dateTime,
} from '../../shared/views';

/** Who this customer is and everything that has happened to them, reachable from any queue. */
export function Customer360Page() {
  const { customerId = '' } = useParams();
  const query = useCustomer360(customerId);
  const file = query.data;

  if (query.isLoading) return <Card><Spinner label="Loading the customer file" /></Card>;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="lf-stack">
        <PageHeader title="Customer file" />
        {notFound ? (
          <div data-testid="customer-not-found">
            <EmptyState
              title="No such customer"
              action={<Link className="lf-btn lf-btn-secondary" to="/">Back to your queues</Link>}
            >
              Nothing in this service knows the id <span className="lf-mono">{customerId}</span>. A reset may have
              removed it, or it may be a customer who never submitted an onboarding.
            </EmptyState>
          </div>
        ) : <RefusalAlert error={query.error} testId="customer-error" />}
      </div>
    );
  }
  if (!file) return null;

  const credit = file.creditProfile;

  return (
    <div className="lf-stack">
      <PageHeader
        title={file.ocr?.fullName ?? file.customerId}
        subtitle={`Customer file · ${file.customerId}`}
      />

      <div className="lf-row">
        {credit?.verified
          ? <Badge tone="success" data-testid="verified">Onboarding verified</Badge>
          : <Badge tone="warning" data-testid="not-verified">Not verified yet</Badge>}
        {credit?.hasOverdue && <Badge tone="danger" data-testid="has-overdue">Has an overdue loan</Badge>}
        {credit?.kycDecidedBy && <Badge tone="neutral">Verified by {credit.kycDecidedBy}</Badge>}
      </div>

      {credit?.hasOverdue && (
        <Alert tone="warning" title="An overdue loan refuses a new one by itself" data-testid="overdue-note">
          Rule R1 of the decision table: while anything is overdue, every new application is refused with
          <strong> OVERDUE_EXISTING</strong>, whatever the score says.
        </Alert>
      )}

      <div className="kpis">
        <Card><Stat label="Outstanding with the bank" value={credit ? formatVND(credit.outstandingTotal) : '—'} testId="outstanding" /></Card>
        <Card><Stat label="Monthly commitment" value={credit ? formatVND(credit.monthlyCommitment) : '—'} testId="commitment" /></Card>
        <Card><Stat label="Worst days past due" value={credit?.maxDpd ?? '—'} testId="max-dpd" /></Card>
        <Card><Stat label="Settled on time" value={credit?.settledOnTime ?? '—'} testId="settled-on-time" /></Card>
        <Card><Stat label="Live loans" value={credit?.activeContracts ?? '—'} testId="active-contracts" /></Card>
      </div>

      <div className="compare">
        <Card title="Identity">
          {file.ocr ? (
            <DescriptionList
              items={[
                { term: 'Full name', value: file.ocr.fullName },
                { term: 'ID number', value: <span className="lf-mono">{file.ocr.idNumber}</span> },
                { term: 'Date of birth', value: formatDate(file.ocr.dateOfBirth) },
                { term: 'Card expires', value: formatDate(file.ocr.expiryDate) },
                { term: 'Address on the card', value: file.ocr.address },
              ]}
            />
          ) : <p className="lf-muted">No identity data has reached this service.</p>}
        </Card>
        <Card title="Declared profile">
          {file.profile ? (
            <DescriptionList
              items={[
                { term: 'Employment', value: file.profile.employmentType },
                { term: 'Occupation', value: file.profile.occupation ?? '—' },
                { term: 'Employer', value: file.profile.employerName ?? '—' },
                { term: 'Monthly income', value: formatVND(file.profile.monthlyIncome) },
                { term: 'Existing monthly debt', value: formatVND(file.profile.existingMonthlyDebt) },
                {
                  term: 'Current address',
                  value: file.profile.currentAddressSameAsId ? 'Same as the card' : (file.profile.currentAddress ?? '—'),
                },
              ]}
            />
          ) : <p className="lf-muted">The customer has not filled in a profile.</p>}
        </Card>
      </div>

      <Card title="Onboarding cases" flush>
        {file.kycCases.length === 0 ? (
          <p className="lf-muted" style={{ padding: '0 24px 20px' }}>No onboarding case.</p>
        ) : (
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="customer-kyc-cases">
              <thead>
                <tr><th scope="col">Case</th><th scope="col">Colour</th><th scope="col">Face</th><th scope="col">Flags</th><th scope="col">Submitted</th><th scope="col">Status</th></tr>
              </thead>
              <tbody>
                {file.kycCases.map((c) => (
                  <tr key={c.id} className="queue-row">
                    <td><Link to={`/kyc/${c.id}`}>{c.id}</Link></td>
                    <td><PriorityCell priority={c.priority} /></td>
                    <td className="num">{c.faceScore ?? '—'}</td>
                    <td><FlagChips codes={c.reviewFlags} /></td>
                    <td>{dateTime(c.submittedAt)}</td>
                    <td><CaseStatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Applications" flush>
        {file.applications.length === 0 ? (
          <p className="lf-muted" style={{ padding: '0 24px 20px' }}>No application yet.</p>
        ) : (
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="customer-applications">
              <thead>
                <tr>
                  <th scope="col">Application</th><th scope="col">Product</th><th scope="col" className="num">Amount</th>
                  <th scope="col">Grade</th><th scope="col">DTI</th><th scope="col">Automatic outcome</th>
                  <th scope="col">Reasons</th><th scope="col">Asked for</th><th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {file.applications.map((a) => (
                  <tr key={a.id} className="queue-row" data-testid={`customer-application-${a.id}`}>
                    <td><Link to={`/credit/${a.id}`}>{a.id}</Link></td>
                    <td>{PRODUCT_LABELS[a.product]}</td>
                    <td className="num">{formatVND(a.amount)}</td>
                    <td><GradeBadge grade={a.riskGrade} /></td>
                    <td><Dti value={a.dti} /></td>
                    <td><AutoOutcomeBadge outcome={a.autoOutcome} /></td>
                    <td><FlagChips codes={a.reasonCodes} /></td>
                    <td>{dateTime(a.createdAt)}</td>
                    <td><ApplicationStatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {file.appraisals.length > 0 && (
        <Card title="Collateral" flush>
          <div className="lf-table-wrap">
            <table className="lf-table" data-testid="customer-appraisals">
              <thead>
                <tr>
                  <th scope="col">Job</th><th scope="col">Type</th><th scope="col">What it is</th>
                  <th scope="col" className="num">Declared</th><th scope="col" className="num">Appraised</th>
                  <th scope="col" className="num">Highest loan</th><th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {file.appraisals.map((a) => (
                  <tr key={a.id} className="queue-row">
                    <td><Link to={`/appraisals/${a.id}`}>{a.id}</Link></td>
                    <td>{COLLATERAL_TYPE_LABELS[a.type]}</td>
                    <td>{a.description}</td>
                    <td className="num">{formatVND(a.declaredValue)}</td>
                    <td className="num">{a.value != null ? formatVND(a.value) : '—'}</td>
                    <td className="num">{a.maxAmount != null ? formatVND(a.maxAmount) : '—'}</td>
                    <td><AppraisalStatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title="Everything that has happened">
        {file.auditTrail?.length ? (
          <div data-testid="customer-audit">
            <Timeline
              items={file.auditTrail.map((row) => ({
                title: `${row.action}${row.toStatus ? ` → ${row.toStatus}` : ''}`,
                meta: `${dateTime(row.at)}${row.actor ? ` · ${row.actor}` : ''}${row.role ? ` (${row.role})` : ''}`,
                tone: row.toStatus === 'APPROVED' || row.toStatus === 'VERIFIED' ? 'success'
                  : row.toStatus === 'REJECTED' ? 'danger' : 'info',
                body: row.reason ?? undefined,
              }))}
            />
          </div>
        ) : <p className="lf-muted">{TEXT.queueClear}</p>}
      </Card>
    </div>
  );
}

export default Customer360Page;
