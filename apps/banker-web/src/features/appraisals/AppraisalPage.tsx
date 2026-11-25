import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  Alert, Badge, Button, Card, DescriptionList, Field, Modal, PageHeader, RadioCards, Spinner,
  TextInput, Textarea, formatDate, formatVND, parseAmount,
} from '@lendflow/ui';
import { Api, useAppraisal, useDecisionMutation, useHealth, useSuggestedValue } from '../../api/endpoints';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import type { AppraisalResultRequest } from '../../api/types';
import {
  APPRAISAL_REJECTION_REASONS, COLLATERAL_RULES, COLLATERAL_TYPE_LABELS, OWNERSHIP_LABELS, TEXT,
} from '../../shared/labels';
import { maxLoanFor } from '../../shared/money';
import { AppraisalStatusBadge, DocumentList, RefusalAlert, SlaBadge, dateTime } from '../../shared/views';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Adds months to an ISO date, capped at the 28th the way the services do. */
function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const day = Math.min(d, 28);
  target.setUTCDate(day);
  return target.toISOString().slice(0, 10);
}

export function AppraisalPage() {
  const { appraisalId = '' } = useParams();
  const { has } = useAuth();
  const canSubmit = has('appraiser', 'admin');
  const query = useAppraisal(appraisalId);
  const health = useHealth();
  const detail = query.data;
  const open = detail?.status === 'UNDER_APPRAISAL';
  const suggested = useSuggestedValue(appraisalId, !!open);

  const [outcome, setOutcome] = useState<'APPRAISED' | 'REJECTED' | null>(null);
  const [valueText, setValueText] = useState('');
  const [reason, setReason] = useState('OTHER');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [key, setKey] = useState(newKey);

  const mutation = useDecisionMutation(
    (body: AppraisalResultRequest, idempotencyKey) => Api.submitAppraisal(appraisalId, body, idempotencyKey),
    { onDone: () => { setOutcome(null); setNote(''); setConfirming(false); setKey(newKey()); void query.refetch(); } },
  );

  const rules = detail ? COLLATERAL_RULES[detail.type] : null;
  const value = parseAmount(valueText) ?? 0;
  const preview = useMemo(() => {
    if (!rules || value <= 0) return null;
    const businessDate = health.data?.businessDate;
    return {
      maxAmount: maxLoanFor(value, rules.maxLtv),
      validUntil: businessDate ? addMonths(businessDate, rules.validityMonths) : null,
    };
  }, [rules, value, health.data?.businessDate]);

  const carTooOld = useMemo(() => {
    if (!detail || detail.type !== 'CAR' || detail.manufactureYear == null) return false;
    const year = Number((health.data?.businessDate ?? '').slice(0, 4)) || new Date().getUTCFullYear();
    return year - detail.manufactureYear > (COLLATERAL_RULES.CAR.maxAgeYears ?? 10);
  }, [detail, health.data?.businessDate]);

  if (query.isLoading) return <Card><Spinner label="Loading the job" /></Card>;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="lf-stack">
        <PageHeader title="Appraisal" back={<Link to="/appraisals">Back to the queue</Link>} />
        {notFound
          ? <Alert tone="warning" title="No such job" data-testid="appraisal-not-found">{TEXT.notFound}</Alert>
          : <RefusalAlert error={query.error} testId="appraisal-error" />}
      </div>
    );
  }
  if (!detail || !rules) return null;

  const localError = outcome === 'APPRAISED' && value <= 0
    ? 'Enter the value you have arrived at.'
    : outcome === 'REJECTED' && !reason
      ? 'Choose why it is not eligible.'
      : null;

  const body: AppraisalResultRequest | null = !outcome
    ? null
    : outcome === 'APPRAISED'
      ? { outcome: 'APPRAISED', value, note: note.trim() || null }
      : { outcome: 'REJECTED', rejectionReason: reason, note: note.trim() || null };

  const reasons = APPRAISAL_REJECTION_REASONS.filter((r) => !r.appliesTo || r.appliesTo === detail.type);

  return (
    <div className="lf-stack">
      <PageHeader
        title={`${COLLATERAL_TYPE_LABELS[detail.type]} · ${detail.description}`}
        subtitle={`${detail.id} · opened ${dateTime(detail.createdOn)} · due ${formatDate(detail.dueOn)}`}
        back={<Link to="/appraisals" data-testid="back-to-queue">Back to the queue</Link>}
      />

      <div className="lf-row">
        <AppraisalStatusBadge status={detail.status} />
        <SlaBadge breached={detail.slaBreached} what="Past its three working days" />
        <Badge tone="info">Loan to value {rules.maxLtv}%</Badge>
        <Badge tone="neutral">Valuation good for {rules.validityMonths} months</Badge>
        <Badge tone="neutral">Term up to {rules.maxTermMonths} months</Badge>
      </div>

      {carTooOld && (
        <Alert tone="warning" title="This car is over ten years old" data-testid="car-too-old">
          Made in {detail.manufactureYear}, which is more than the ten years the policy allows. Refusing it is the
          only way forward.
        </Alert>
      )}

      <div className="work-split">
        <div className="lf-stack">
          <Card title="What the customer declared">
            <DescriptionList
              columns={2}
              items={[
                { term: 'Type', value: COLLATERAL_TYPE_LABELS[detail.type] },
                { term: 'Described as', value: detail.description },
                { term: 'Declared value', value: <strong data-testid="declared-value">{formatVND(detail.declaredValue)}</strong> },
                { term: 'Ownership', value: OWNERSHIP_LABELS[detail.ownership] },
                { term: 'Year made', value: detail.manufactureYear ?? '—' },
                { term: 'Collateral id', value: <span className="lf-mono">{detail.collateralId}</span> },
              ]}
            />
          </Card>

          <Card title="Papers">
            <DocumentList documents={detail.documents} testId="collateral-documents" />
          </Card>

          {detail.status !== 'UNDER_APPRAISAL' && (
            <Card title="The valuation on file" data-testid="result-on-file">
              <DescriptionList
                columns={2}
                items={[
                  { term: 'Outcome', value: <AppraisalStatusBadge status={detail.status} /> },
                  { term: 'Value', value: detail.value != null ? formatVND(detail.value) : '—', testId: 'result-value' },
                  { term: 'Loan to value', value: detail.maxLtv != null ? `${detail.maxLtv}%` : '—' },
                  { term: 'Highest loan it allows', value: detail.maxAmount != null ? formatVND(detail.maxAmount) : '—', testId: 'result-max' },
                  { term: 'Good until', value: detail.validUntil ? formatDate(detail.validUntil) : '—' },
                  { term: 'Appraiser', value: detail.appraiser ?? '—' },
                  { term: 'Valued on', value: dateTime(detail.appraisedAt) },
                  { term: 'Refused because', value: detail.rejectionReason ?? '—', testId: 'result-reason' },
                ]}
              />
              {detail.note && <p className="lf-muted">“{detail.note}”</p>}
            </Card>
          )}
        </div>

        <div className="sticky-panel">
          {!open ? (
            <Card title="This job is finished">
              <p className="lf-muted">
                The result is on file and cannot be changed here. A valuation that has expired is appraised again as a
                new job.
              </p>
            </Card>
          ) : !canSubmit ? (
            <Card title="Read only">
              <p data-testid="read-only">Only an appraiser may enter a result. You can read the job and its papers.</p>
            </Card>
          ) : (
            <Card title="Your result">
              <div className="lf-stack">
                {mutation.isError && <RefusalAlert error={mutation.error} testId="result-error" />}

                {suggested.data?.suggestedValue != null && (
                  <Alert tone="info" title="What this test persona is expected to come to" data-testid="suggested-value">
                    <strong>{formatVND(suggested.data.suggestedValue)}</strong> — the figure the test data expects, so
                    a journey reaches the outcome it was written for.
                    <button
                      type="button"
                      className="lf-btn lf-btn-ghost lf-btn-sm"
                      data-testid="use-suggested"
                      onClick={() => { setOutcome('APPRAISED'); setValueText(String(suggested.data!.suggestedValue)); }}
                    >
                      Use it
                    </button>
                  </Alert>
                )}

                <RadioCards
                  legend="What is your result?"
                  name="appraisal-outcome"
                  value={outcome ?? ''}
                  onChange={(v) => { setOutcome(v as 'APPRAISED' | 'REJECTED'); mutation.reset(); }}
                  options={[
                    { value: 'APPRAISED', label: 'Valued', description: 'Enter the value you arrived at.' },
                    { value: 'REJECTED', label: 'Not eligible', description: 'Needs a ground.' },
                  ]}
                />

                {outcome === 'APPRAISED' && (
                  <>
                    <Field
                      label="Value you arrived at"
                      hint={`The highest loan is ${rules.maxLtv}% of this, rounded down to 10,000,000.`}
                      error={localError}
                      required
                    >
                      <TextInput
                        data-testid="appraisal-value"
                        inputMode="numeric"
                        value={valueText}
                        onChange={(e) => setValueText(e.target.value)}
                      />
                    </Field>
                    <Alert tone="info" title="What this value allows" data-testid="value-preview">
                      {preview
                        ? <>
                          Highest loan <strong data-testid="preview-max">{formatVND(preview.maxAmount)}</strong>
                          {preview.validUntil && <> · good until <strong data-testid="preview-valid">{formatDate(preview.validUntil)}</strong></>}
                        </>
                        : 'Enter a value to see the loan it allows.'}
                    </Alert>
                  </>
                )}

                {outcome === 'REJECTED' && (
                  <RadioCards
                    legend="Why is it not eligible?"
                    name="appraisal-reason"
                    value={reason}
                    onChange={setReason}
                    options={reasons.map((r) => ({ value: r.code, label: r.label }))}
                  />
                )}

                <Field label="Note" hint="What you saw, in a line or two. It stays on the file.">
                  <Textarea data-testid="appraisal-note" value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>

                <Button data-testid="result-review" disabled={!outcome || !!localError} onClick={() => setConfirming(true)}>
                  Review this result
                </Button>
              </div>

              <Modal
                open={confirming && !!body}
                title={TEXT.confirmTitle}
                onClose={() => setConfirming(false)}
                footer={
                  <>
                    <Button variant="secondary" onClick={() => setConfirming(false)} data-testid="result-cancel">Back</Button>
                    <Button
                      loading={mutation.isPending}
                      data-testid="result-confirm"
                      onClick={() => { if (body) mutation.mutate({ body, idempotencyKey: key }); }}
                    >
                      {outcome === 'APPRAISED' ? 'Record the valuation' : 'Refuse the collateral'}
                    </Button>
                  </>
                }
              >
                <div className="lf-stack-sm">
                  {outcome === 'APPRAISED' ? (
                    <>
                      <p>
                        Valuing this {COLLATERAL_TYPE_LABELS[detail.type].toLowerCase()} at{' '}
                        <strong>{formatVND(value)}</strong>.
                      </p>
                      {preview && (
                        <p>
                          The bank can then lend at most <strong>{formatVND(preview.maxAmount)}</strong>
                          {preview.validUntil && <> until <strong>{formatDate(preview.validUntil)}</strong></>}.
                        </p>
                      )}
                    </>
                  ) : (
                    <p>
                      Refusing this collateral as not eligible: <strong>{reasons.find((r) => r.code === reason)?.label}</strong>.
                      The secured loan cannot go ahead on it.
                    </p>
                  )}
                </div>
              </Modal>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default AppraisalPage;
