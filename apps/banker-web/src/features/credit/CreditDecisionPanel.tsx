import { useMemo, useState } from 'react';
import {
  Alert, Badge, Button, Card, Field, Modal, RadioCards, TextInput, Textarea, formatDate, formatVND,
  parseAmount,
} from '@lendflow/ui';
import { Api, useDecisionMutation } from '../../api/endpoints';
import { useAuth } from '../../auth/AuthProvider';
import type { ApplicationDetail, LoanDecisionRequest, LoanRejectionReason } from '../../api/types';
import {
  LOAN_REJECTION_REASONS, MANAGER_LIMIT, OFFICER_LIMIT, TEXT,
} from '../../shared/labels';
import { instalment } from '../../shared/money';
import { RefusalAlert, dateTime } from '../../shared/views';

type Action = 'APPROVED' | 'REJECTED' | 'COUNTER_OFFERED' | 'ESCALATE' | 'OVERRIDE';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const OVERRIDE_NOTE_MIN = 10;

/**
 * Where the permission rules of design section 6.7 show up: an officer's limit, a manager's
 * override, the collateral gates of 6.10, and the counter-offer that may only lower the amount or
 * lengthen the term. `banker-api` enforces every one of them; this panel makes them legible and
 * shows the server's refusal when one comes back anyway.
 */
export function CreditDecisionPanel({ detail, onDecided }: {
  detail: ApplicationDetail;
  onDecided: (d: ApplicationDetail) => void;
}) {
  const { has, banker } = useAuth();
  const isManager = has('credit_manager', 'admin');
  const isOfficer = has('credit_officer', 'credit_manager', 'admin');
  const { summary } = detail;
  const open = summary.status === 'MANUAL_REVIEW' || summary.status === 'ESCALATED' || summary.status === 'SUBMITTED';
  const autoRejected = summary.autoOutcome === 'AUTO_REJECTED';
  const overdueRefusal = (summary.reasonCodes ?? []).includes('OVERDUE_EXISTING');
  const secured = summary.product === 'SL';
  const appraisal = detail.appraisal;
  const collateralAppraised = !secured || appraisal?.status === 'APPRAISED';
  const collateralRefused = appraisal?.status === 'REJECTED' || appraisal?.status === 'EXPIRED';
  const maxAmount = detail.maxApprovableAmount ?? null;
  const myLimit = isManager ? MANAGER_LIMIT : OFFICER_LIMIT;

  /** What stops this banker approving the amount as it stands. */
  const approvalBlock = useMemo(() => {
    if (!collateralAppraised) {
      return appraisal?.status === 'UNDER_APPRAISAL'
        ? 'The collateral is still with an appraiser. A secured loan cannot be approved until it is valued.'
        : 'The collateral has not been appraised.';
    }
    if (collateralRefused) {
      return appraisal?.status === 'EXPIRED'
        ? 'The valuation expired. The collateral has to be appraised again.'
        : `The collateral did not pass appraisal${appraisal?.rejectionReason ? `: ${appraisal.rejectionReason}` : ''}.`;
    }
    if (maxAmount != null && summary.amount > maxAmount) {
      return `The request is above what the valuation allows (${formatVND(maxAmount)}). Offer that amount instead.`;
    }
    if (detail.requiresEscalation && !isManager) {
      return `This case is above your limit of ${formatVND(OFFICER_LIMIT)} or at a grade only a manager may take. Escalate it.`;
    }
    if (summary.amount > myLimit) {
      return `${formatVND(summary.amount)} is above your limit of ${formatVND(myLimit)}.`;
    }
    if (detail.creditProfile?.kycDecidedBy && banker && detail.creditProfile.kycDecidedBy === banker.username) {
      return 'You verified this customer’s onboarding, so another banker has to decide the loan.';
    }
    return null;
  }, [collateralAppraised, collateralRefused, appraisal, maxAmount, summary.amount, detail.requiresEscalation, detail.creditProfile?.kycDecidedBy, isManager, myLimit, banker]);

  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState<LoanRejectionReason>('BANKER_DECLINED');
  const [amountText, setAmountText] = useState(String(summary.amount));
  const [termText, setTermText] = useState(String(summary.termMonths));
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [key, setKey] = useState(newKey);

  const decide = useDecisionMutation(
    (body: LoanDecisionRequest, idempotencyKey) => Api.decideApplication(summary.id, body, idempotencyKey),
    { customerId: summary.customerId, onDone: (r) => { onDecided(r); reset(); } },
  );
  const escalate = useDecisionMutation(
    (body: { note: string }, idempotencyKey) => Api.escalate(summary.id, body.note, idempotencyKey),
    { customerId: summary.customerId, onDone: (r) => { onDecided(r); reset(); } },
  );
  const override = useDecisionMutation(
    (body: { note: string }, idempotencyKey) => Api.override(summary.id, body.note, idempotencyKey),
    { customerId: summary.customerId, onDone: (r) => { onDecided(r); reset(); } },
  );
  const busy = decide.isPending || escalate.isPending || override.isPending;
  const error = decide.error ?? escalate.error ?? override.error;

  function reset() {
    setAction(null);
    setNote('');
    setConfirming(false);
    setKey(newKey());
    decide.reset(); escalate.reset(); override.reset();
  }

  const amount = parseAmount(amountText) ?? 0;
  const term = Number.parseInt(termText, 10) || 0;
  const rate = summary.annualRate ?? detail.quote?.rate ?? 0;
  const previewEmi = amount > 0 && term > 0 && rate > 0 ? instalment(amount, rate, term) : null;

  /** A counter-offer may only lower the amount or lengthen the term (R-AUT-7). */
  const counterError = useMemo(() => {
    if (action !== 'COUNTER_OFFERED') return null;
    if (amount <= 0) return 'Enter the amount you can offer.';
    if (term <= 0) return 'Enter the term you can offer.';
    if (amount > summary.amount) return `A counter-offer cannot raise the amount above ${formatVND(summary.amount)}.`;
    if (term < summary.termMonths) return `A counter-offer cannot shorten the term below ${summary.termMonths} months.`;
    if (amount === summary.amount && term === summary.termMonths) return 'Change the amount or the term, or approve it as it stands.';
    if (maxAmount != null && amount > maxAmount) return `The valuation allows at most ${formatVND(maxAmount)}.`;
    return null;
  }, [action, amount, term, summary.amount, summary.termMonths, maxAmount]);

  const overrideError = action === 'OVERRIDE' && note.trim().length < OVERRIDE_NOTE_MIN
    ? `Write at least ${OVERRIDE_NOTE_MIN} characters saying why you are overturning this.`
    : null;

  const localError = counterError ?? overrideError;

  const customerSees = useMemo(() => {
    if (action === 'APPROVED') return `Good news: ${formatVND(summary.amount)} over ${summary.termMonths} months is approved. Your contract is ready to sign.`;
    if (action === 'REJECTED') return LOAN_REJECTION_REASONS.find((r) => r.code === reason)?.customerSees ?? '';
    if (action === 'COUNTER_OFFERED') return `We can offer ${formatVND(amount)} over ${term} months${previewEmi ? `, about ${formatVND(previewEmi)} a month` : ''}. You have 7 days to answer.`;
    if (action === 'ESCALATE') return 'Nothing yet: the customer waits while a manager looks at it.';
    if (action === 'OVERRIDE') return 'The earlier refusal is lifted and the application goes back to a decision.';
    return '';
  }, [action, reason, amount, term, previewEmi, summary.amount, summary.termMonths]);

  function run() {
    if (action === 'APPROVED') decide.mutate({ body: { decision: 'APPROVED', note: note.trim() || null }, idempotencyKey: key });
    if (action === 'REJECTED') decide.mutate({ body: { decision: 'REJECTED', reasonCode: reason, note: note.trim() || null }, idempotencyKey: key });
    if (action === 'COUNTER_OFFERED') decide.mutate({ body: { decision: 'COUNTER_OFFERED', amount, termMonths: term, note: note.trim() || null }, idempotencyKey: key });
    if (action === 'ESCALATE') escalate.mutate({ body: { note: note.trim() }, idempotencyKey: key });
    if (action === 'OVERRIDE') override.mutate({ body: { note: note.trim() }, idempotencyKey: key });
  }

  if (!isOfficer) {
    return (
      <Card title="Read only">
        <p data-testid="read-only">
          You can read this application, but deciding it needs a credit role.
        </p>
      </Card>
    );
  }

  if (!open) {
    const d = detail.decision;
    const canOverride = autoRejected && isManager && !overdueRefusal && summary.status === 'REJECTED';
    return (
      <div className="lf-stack">
        <Card title="Already decided" data-testid="decision-made">
          <div className="lf-stack-sm">
            <div className="lf-row">
              <Badge tone={summary.status === 'APPROVED' ? 'success' : summary.status === 'REJECTED' ? 'danger' : 'warning'}>
                {summary.status}
              </Badge>
              {d?.authorityLevel && <Badge tone="info">{d.authorityLevel.toLowerCase()}</Badge>}
            </div>
            {d && (
              <p className="lf-small lf-muted" data-testid="decided-by">
                {d.decidedBy ? `Decided by ${d.decidedBy}` : 'Decided'}{d.decidedAt ? ` on ${dateTime(d.decidedAt)}` : ''}
                {d.reasonCode ? ` · ${d.reasonCode}` : ''}
              </p>
            )}
            {detail.offer && (
              <p data-testid="offer-terms">
                Offered {formatVND(detail.offer.amount)} over {detail.offer.termMonths} months at{' '}
                {detail.offer.annualRate}% — answerable until {formatDate(detail.offer.expiresOn)}.
              </p>
            )}
            {d?.note && <p className="lf-muted">“{d.note}”</p>}
          </div>
        </Card>

        {autoRejected && (
          <Card title="Overturn this refusal" subtitle="Manager only, and never for an overdue loan.">
            {overdueRefusal ? (
              <Alert tone="warning" title="This one cannot be overturned" data-testid="override-not-allowed">
                The refusal was made because the customer has an overdue loan. No role may overturn that.
              </Alert>
            ) : !isManager ? (
              <Alert tone="info" data-testid="override-needs-manager">
                Only a credit manager may overturn an automatic refusal.
              </Alert>
            ) : canOverride ? (
              <div className="lf-stack">
                {error && <RefusalAlert error={error} testId="decision-error" />}
                <Field
                  label="Why are you overturning it?"
                  hint={`At least ${OVERRIDE_NOTE_MIN} characters. This goes into the audit trail.`}
                  error={action === 'OVERRIDE' ? overrideError : null}
                  required
                >
                  <Textarea data-testid="override-note" value={note} onChange={(e) => { setAction('OVERRIDE'); setNote(e.target.value); }} />
                </Field>
                <Button
                  data-testid="override-submit"
                  loading={busy}
                  disabled={note.trim().length < OVERRIDE_NOTE_MIN}
                  onClick={() => { setAction('OVERRIDE'); override.mutate({ body: { note: note.trim() }, idempotencyKey: key }); }}
                >
                  Overturn the refusal
                </Button>
              </div>
            ) : (
              <p className="lf-muted">This application is not in a state that can be overturned.</p>
            )}
          </Card>
        )}
      </div>
    );
  }

  const options = [
    {
      value: 'APPROVED' as Action,
      label: 'Approve',
      description: approvalBlock ?? `${formatVND(summary.amount)} over ${summary.termMonths} months`,
      disabled: !!approvalBlock,
    },
    { value: 'COUNTER_OFFERED' as Action, label: 'Offer different terms', description: 'Less money, or a longer term' },
    { value: 'REJECTED' as Action, label: 'Refuse', description: 'Needs a reason code' },
    {
      value: 'ESCALATE' as Action,
      label: 'Escalate to a manager',
      description: summary.status === 'ESCALATED' ? 'Already with a manager' : 'For anything above your limit',
      disabled: summary.status === 'ESCALATED',
    },
  ];

  return (
    <Card title="Your decision" subtitle={`Your limit is ${formatVND(myLimit)}.`}>
      <div className="lf-stack">
        {error && <RefusalAlert error={error} testId="decision-error" />}

        {approvalBlock && (
          <Alert tone="warning" title="Approving is not open to you here" data-testid="approval-blocked">
            {approvalBlock}
          </Alert>
        )}

        <RadioCards
          legend="What is your decision?"
          name="credit-decision"
          value={(action ?? '') as Action | ''}
          onChange={(v) => { setAction(v); decide.reset(); escalate.reset(); }}
          options={options}
        />

        {action === 'COUNTER_OFFERED' && (
          <div className="lf-stack">
            <Field
              label="Amount you can offer"
              hint={`At most ${formatVND(summary.amount)}${maxAmount != null ? `, and at most ${formatVND(maxAmount)} on this collateral` : ''}`}
              error={counterError}
              required
            >
              <TextInput
                data-testid="counter-amount"
                inputMode="numeric"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
              />
            </Field>
            <Field label="Term in months" hint={`At least ${summary.termMonths} months`} required>
              <TextInput
                data-testid="counter-term"
                inputMode="numeric"
                value={termText}
                onChange={(e) => setTermText(e.target.value)}
              />
            </Field>
            <Alert tone="info" title="What this comes to" data-testid="counter-preview">
              {previewEmi
                ? <>About <strong>{formatVND(previewEmi)}</strong> a month at {rate}% a year. The customer has 7 days to answer.</>
                : 'Enter an amount and a term to see the instalment.'}
            </Alert>
          </div>
        )}

        {action === 'REJECTED' && (
          <RadioCards
            legend="Why are you refusing?"
            name="credit-reason"
            value={reason}
            onChange={(v) => setReason(v as LoanRejectionReason)}
            options={LOAN_REJECTION_REASONS.map((r) => ({
              value: r.code,
              label: r.label,
              description: `The customer reads: “${r.customerSees}”`,
            }))}
          />
        )}

        <Field
          label={action === 'ESCALATE' ? 'Note for the manager' : 'Note for the file'}
          hint={action === 'ESCALATE' ? 'Say what you want a second opinion on.' : 'Optional. It goes into the audit trail.'}
        >
          <Textarea data-testid="decision-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <Button
          data-testid="decision-review"
          disabled={!action || !!localError}
          onClick={() => setConfirming(true)}
        >
          Review this decision
        </Button>
      </div>

      <Modal
        open={confirming && !!action}
        title={TEXT.confirmTitle}
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} data-testid="decision-cancel">Back</Button>
            <Button loading={busy} data-testid="decision-confirm" onClick={run}>
              {action === 'APPROVED' ? 'Approve the loan'
                : action === 'REJECTED' ? 'Refuse the loan'
                  : action === 'COUNTER_OFFERED' ? 'Send the offer'
                    : action === 'OVERRIDE' ? 'Overturn the refusal' : 'Escalate it'}
            </Button>
          </>
        }
      >
        <div className="lf-stack-sm">
          <p>
            Application <strong>{summary.id}</strong> for <strong>{summary.fullName ?? summary.customerId}</strong>.
          </p>
          <h3>{TEXT.whatCustomerSees}</h3>
          <Alert tone="info" data-testid="customer-sees">{customerSees}</Alert>
        </div>
      </Modal>
    </Card>
  );
}
