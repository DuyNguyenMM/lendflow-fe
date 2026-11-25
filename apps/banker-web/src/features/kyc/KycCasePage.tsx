import { Link, useNavigate, useParams } from 'react-router';
import {
  Alert, Badge, Card, DescriptionList, PageHeader, Spinner, Timeline, formatDate, formatVND,
} from '@lendflow/ui';
import { useKycCase, useReviewDocument } from '../../api/endpoints';
import { ApiError } from '../../api/client';
import type { KycCaseDetail } from '../../api/types';
import { DOC_REVIEW_TEXT, FLAG_LABELS, TEXT, flagLabel } from '../../shared/labels';
import {
  CaseStatusBadge, DocumentList, FaceScoreMeter, FlagChips, PriorityCell, RefusalAlert, SlaBadge,
  dateTime,
} from '../../shared/views';
import { IdCompare } from './IdCompare';
import { KycDecisionPanel } from './KycDecisionPanel';

const AML_TONE: Record<string, 'success' | 'warning' | 'danger'> = {
  CLEAR: 'success',
  PEP: 'warning',
  BLACKLIST: 'danger',
};

/** A value the customer changed away from what the OCR read is marked, because it is a reason to look twice. */
function OcrValue({ value, edited }: { value: string | null | undefined; edited?: boolean }) {
  if (!value) return <span className="lf-muted">—</span>;
  if (!edited) return <>{value}</>;
  return (
    <span>
      <span className="edited">{value}</span>
      <span className="edited-mark" data-testid="edited-mark">edited</span>
    </span>
  );
}

export function KycCasePage() {
  const { caseId = '' } = useParams();
  const nav = useNavigate();
  const query = useKycCase(caseId);
  const review = useReviewDocument(caseId);
  const detail = query.data;

  if (query.isLoading) return <Card><Spinner label="Loading the case" /></Card>;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="lf-stack">
        <PageHeader title="Onboarding case" back={<Link to="/kyc">Back to the queue</Link>} />
        {notFound
          ? <Alert tone="warning" title="No such case" data-testid="case-not-found">{TEXT.notFound}</Alert>
          : <RefusalAlert error={query.error} testId="case-error" />}
      </div>
    );
  }
  if (!detail) return null;

  const { summary, ocr, profile } = detail;
  const decided = summary.status === 'DECIDED';
  const flags = summary.reviewFlags ?? [];
  const dataEdited = flags.includes('DATA_EDITED');

  return (
    <div className="lf-stack">
      <PageHeader
        title={summary.fullName ?? summary.customerId}
        subtitle={`Case ${summary.id} · submitted ${dateTime(summary.submittedAt)}`}
        back={<Link to="/kyc" data-testid="back-to-queue">Back to the queue</Link>}
        actions={
          <>
            <Link className="lf-btn lf-btn-secondary lf-btn-sm" to={`/customers/${summary.customerId}`} data-testid="open-360">
              Customer file
            </Link>
            <button type="button" className="lf-btn lf-btn-ghost lf-btn-sm" onClick={() => void query.refetch()} data-testid="refresh-case">
              Refresh
            </button>
          </>
        }
      />

      <div className="lf-row">
        <PriorityCell priority={summary.priority} />
        <CaseStatusBadge status={summary.status} />
        <SlaBadge breached={summary.slaBreached} what="Past two working days" />
        {summary.amlResult && (
          <Badge tone={AML_TONE[summary.amlResult] ?? 'neutral'} data-testid="aml-result">
            AML: {summary.amlResult === 'CLEAR' ? 'nothing found' : summary.amlResult === 'PEP' ? 'politically exposed' : 'blacklist match'}
          </Badge>
        )}
        {detail.manualData && <Badge tone="warning" data-testid="manual-data">Details typed by hand</Badge>}
        {detail.persona && <Badge tone="info" data-testid="persona">Test persona: {detail.persona}</Badge>}
      </div>

      {detail.manualData && (
        <Alert tone="warning" title="These details were typed, not read" data-testid="manual-data-note">
          The card could not be read twice, so the customer entered the details themselves and the case carries the
          <strong> MANUAL_DATA</strong> flag. Check every field against the photograph.
        </Alert>
      )}

      <div className="work-split">
        <div className="lf-stack">
          <IdCompare detail={detail} onReload={() => void query.refetch()} />

          <Card title="What the OCR read" subtitle={dataEdited ? 'A marked value is one the customer changed.' : undefined}>
            <DescriptionList
              columns={2}
              items={[
                { term: 'Full name', value: <OcrValue value={ocr?.fullName} edited={dataEdited} />, testId: 'ocr-fullName' },
                { term: 'ID number', value: <span className="lf-mono">{ocr?.idNumber ?? '—'}</span>, testId: 'ocr-idNumber' },
                { term: 'Date of birth', value: <OcrValue value={ocr?.dateOfBirth ? formatDate(ocr.dateOfBirth) : null} edited={dataEdited} />, testId: 'ocr-dateOfBirth' },
                { term: 'Gender', value: ocr?.gender ?? '—' },
                { term: 'Card expires', value: ocr?.expiryDate ? formatDate(ocr.expiryDate) : '—', testId: 'ocr-expiryDate' },
                { term: 'Address on the card', value: ocr?.address ?? '—', testId: 'ocr-address' },
              ]}
            />
          </Card>

          <Card title="Face match and attempts">
            <div className="lf-stack">
              <FaceScoreMeter score={summary.faceScore} />
              <DescriptionList
                columns={2}
                items={[
                  { term: 'eKYC attempts', value: detail.ekycAttempts, testId: 'ekyc-attempts' },
                  { term: 'KYC level this would give', value: detail.kycLevel ?? '—', testId: 'kyc-level' },
                  { term: 'Review flags', value: <FlagChips codes={flags} testId="case-flags" /> },
                  { term: 'Information requests so far', value: summary.infoRequestRounds },
                ]}
              />
              {flags.length > 0 && (
                <ul className="lf-stack-sm lf-small" style={{ margin: 0, paddingLeft: 20 }} data-testid="flag-reasons">
                  {flags.map((f) => <li key={f}>{FLAG_LABELS[f] ? flagLabel(f) : f}</li>)}
                </ul>
              )}
            </div>
          </Card>

          <Card title="What the customer declared">
            <DescriptionList
              columns={2}
              items={[
                { term: 'Employment', value: profile?.employmentType ?? '—', testId: 'profile-employment' },
                { term: 'Occupation', value: profile?.occupation ?? '—' },
                { term: 'Employer', value: profile?.employerName ?? '—' },
                { term: 'Monthly income', value: profile ? formatVND(profile.monthlyIncome) : '—', testId: 'profile-income' },
                { term: 'Existing monthly debt', value: profile ? formatVND(profile.existingMonthlyDebt) : '—', testId: 'profile-debt' },
                {
                  term: 'Current address',
                  value: profile?.currentAddressSameAsId ? 'Same as the card' : (profile?.currentAddress ?? '—'),
                  testId: 'profile-address',
                },
                { term: 'Phone', value: summary.phone ?? '—' },
                { term: 'Customer id', value: <span className="lf-mono">{summary.customerId}</span> },
              ]}
            />
          </Card>

          <Card title="Documents" subtitle={decided ? undefined : DOC_REVIEW_TEXT.hint}>
            {review.error ? <RefusalAlert error={review.error} testId="doc-review-error" /> : null}
            <DocumentList
              documents={detail.documents}
              onReview={decided ? undefined : (documentId, body) => review.mutate({ documentId, body })}
              reviewing={review.isPending ? review.variables?.documentId : null}
            />
          </Card>
        </div>

        <div className="sticky-panel">
          <KycDecisionPanel
            detail={detail}
            onDecided={(updated: KycCaseDetail) => {
              // Approving sends the customer on their way; the queue no longer holds this case.
              if (updated.summary.status === 'DECIDED') nav('/kyc');
            }}
          />
          {detail.decision?.requestedDocTypes?.length ? (
            <Card title="Last information request">
              <Timeline
                items={[{
                  title: `Asked for ${detail.decision.requestedDocTypes.join(', ')}`,
                  meta: detail.decision.decidedAt ? dateTime(detail.decision.decidedAt) : undefined,
                  tone: 'warning',
                  body: detail.decision.note ?? undefined,
                }]}
              />
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default KycCasePage;
