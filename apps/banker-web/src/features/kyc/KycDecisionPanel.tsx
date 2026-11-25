import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Field, Modal, RadioCards, Textarea } from '@lendflow/ui';
import { Api, useDecisionMutation } from '../../api/endpoints';
import type { DocType, KycCaseDetail, KycDecisionRequest, KycRejectionReason } from '../../api/types';
import {
  DOC_REVIEW_TEXT, DOC_TYPE_LABELS, KYC_REJECTION_REASONS, ONBOARDING_DOC_TYPES, TEXT,
} from '../../shared/labels';
import { RefusalAlert, dateTime } from '../../shared/views';

type Action = 'VERIFIED' | 'REJECTED' | 'INFO_REQUESTED';

const NOTE_MIN = 10;
const NOTE_MAX = 500;
/** The service allows two information requests; the third is refused with INFO_REQUEST_LIMIT. */
const MAX_INFO_ROUNDS = 2;

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/**
 * The three outcomes of design section 6.4. Every rule here is also enforced by `banker-api`; the
 * form's job is to make the rule plain before the call and to show the server's words after it.
 */
export function KycDecisionPanel({ detail, onDecided }: { detail: KycCaseDetail; onDecided: (d: KycCaseDetail) => void }) {
  const caseId = detail.summary.id;
  const decided = detail.summary.status === 'DECIDED';
  const roundsUsed = detail.summary.infoRequestRounds;
  const canAskAgain = roundsUsed < MAX_INFO_ROUNDS;

  // What the officer has already said about the files decides what is open to them here.
  const files = detail.documents ?? [];
  const refused = files.filter((d) => d.review?.verdict === 'REJECTED');
  const unclean = files.filter((d) => d.scanStatus !== 'CLEAN' && d.scanStatus != null);
  const refusedTypes = [...new Set(refused.map((d) => d.type as DocType))];

  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState<KycRejectionReason>('DOCUMENTS_INVALID');
  const [docTypes, setDocTypes] = useState<DocType[]>([]);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [key, setKey] = useState(newKey);

  const mutation = useDecisionMutation(
    (body: KycDecisionRequest, idempotencyKey) => Api.decideKyc(caseId, body, idempotencyKey),
    { customerId: detail.summary.customerId, onDone: (result) => { onDecided(result); reset(); } },
  );

  function reset() {
    setAction(null);
    setDocTypes([]);
    setNote('');
    setConfirming(false);
    setKey(newKey());
    mutation.reset();
  }

  const noteTrimmed = note.trim();
  const localError = useMemo(() => {
    if (action !== 'INFO_REQUESTED') return null;
    if (docTypes.length === 0) return 'Choose at least one document to ask for.';
    if (noteTrimmed.length < NOTE_MIN) return `Write a note of at least ${NOTE_MIN} characters.`;
    if (noteTrimmed.length > NOTE_MAX) return `Keep the note under ${NOTE_MAX} characters.`;
    return null;
  }, [action, docTypes, noteTrimmed]);

  const body: KycDecisionRequest | null = useMemo(() => {
    if (!action) return null;
    if (action === 'VERIFIED') return { decision: 'VERIFIED' };
    if (action === 'REJECTED') return { decision: 'REJECTED', reasonCode: reason };
    return { decision: 'INFO_REQUESTED', docTypes, note: noteTrimmed };
  }, [action, reason, docTypes, noteTrimmed]);

  const customerSees = useMemo(() => {
    if (action === 'VERIFIED') return 'Your account is verified. You can apply for a loan.';
    if (action === 'REJECTED') return KYC_REJECTION_REASONS.find((r) => r.code === reason)?.customerSees ?? '';
    if (action === 'INFO_REQUESTED') {
      const names = docTypes.map((t) => DOC_TYPE_LABELS[t]).join(', ');
      return `We need a little more from you: ${names}. ${noteTrimmed}`;
    }
    return '';
  }, [action, reason, docTypes, noteTrimmed]);

  if (decided) {
    const d = detail.decision;
    return (
      <Card title="Already decided" data-testid="decision-made">
        <div className="lf-stack-sm">
          <div className="lf-row">
            <Badge tone={d?.decision === 'VERIFIED' ? 'success' : d?.decision === 'REJECTED' ? 'danger' : 'warning'}>
              {d?.decision ?? detail.summary.status}
            </Badge>
            {detail.kycLevel && <Badge tone="info">KYC level {detail.kycLevel}</Badge>}
          </div>
          <p className="lf-small lf-muted" data-testid="decided-by">
            {d?.decidedBy ? `Decided by ${d.decidedBy}` : 'Decided'}{d?.decidedAt ? ` on ${dateTime(d.decidedAt)}` : ''}
          </p>
          {d?.reasonCode && <p>Reason: <strong>{d.reasonCode}</strong></p>}
          {d?.note && <p className="lf-muted">“{d.note}”</p>}
          <p className="lf-small lf-muted">The actions are closed because this case has left the queue.</p>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Your decision" subtitle="Each one reaches the customer app as an event.">
      <div className="lf-stack">
        {mutation.isError && <RefusalAlert error={mutation.error} testId="decision-error" />}

        <RadioCards
          legend="What is your decision?"
          name="kyc-decision"
          value={action ?? ''}
          onChange={(v) => {
            const next = v as Action;
            setAction(next);
            // The files the officer refused are the request: prefill, but leave it editable.
            if (next === 'INFO_REQUESTED' && docTypes.length === 0) setDocTypes(refusedTypes);
            mutation.reset();
          }}
          options={[
            {
              value: 'VERIFIED',
              label: 'Approve',
              description: unclean.length > 0
                ? DOC_REVIEW_TEXT.notCleanBlocksApproval
                : refused.length > 0
                  ? DOC_REVIEW_TEXT.refusedBlocksApproval
                  : 'The customer becomes verified and can borrow.',
              disabled: refused.length > 0 || unclean.length > 0,
            },
            { value: 'REJECTED', label: 'Refuse', description: 'Needs a reason code.' },
            {
              value: 'INFO_REQUESTED',
              label: 'Ask for more',
              description: canAskAgain
                ? `Round ${roundsUsed + 1} of ${MAX_INFO_ROUNDS}.`
                : 'Already asked twice — only approve or refuse remain.',
              disabled: !canAskAgain,
            },
          ]}
        />

        {!canAskAgain && (
          <Alert tone="info" title="No third request" data-testid="info-limit-note">
            More information has been asked for {roundsUsed} times. The service refuses a third request with
            <strong> INFO_REQUEST_LIMIT</strong>.
          </Alert>
        )}

        {action === 'REJECTED' && (
          <RadioCards
            legend="Why are you refusing?"
            name="kyc-reason"
            value={reason}
            onChange={(v) => setReason(v as KycRejectionReason)}
            options={KYC_REJECTION_REASONS.map((r) => ({
              value: r.code,
              label: r.label,
              description: `The customer reads: “${r.customerSees}”`,
            }))}
          />
        )}

        {action === 'INFO_REQUESTED' && (
          <>
            <fieldset className="lf-radio-group" data-testid="doc-types">
              <legend>Which documents do you need?</legend>
              {ONBOARDING_DOC_TYPES.map((type) => (
                <Checkbox
                  key={type}
                  label={DOC_TYPE_LABELS[type]}
                  data-testid={`ask-${type}`}
                  checked={docTypes.includes(type)}
                  onChange={(e) =>
                    setDocTypes((list) => (e.target.checked ? [...list, type] : list.filter((t) => t !== type)))}
                />
              ))}
            </fieldset>
            {refusedTypes.length > 0 && (
              <p className="lf-small lf-muted" data-testid="prefilled-from-files">{DOC_REVIEW_TEXT.prefilled}</p>
            )}
            <Field
              label="Note for the customer"
              hint={`${TEXT.noteCount(noteTrimmed.length)} · between ${NOTE_MIN} and ${NOTE_MAX}`}
              error={mutation.isError ? (mutation.error as { fields?: Record<string, string> }).fields?.note ?? null : null}
              required
            >
              <Textarea
                data-testid="info-note"
                value={note}
                maxLength={NOTE_MAX + 50}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Say exactly what is wrong with the document and what you need instead."
              />
            </Field>
          </>
        )}

        {localError && action && <Alert tone="warning" data-testid="decision-local-error">{localError}</Alert>}

        <Button
          data-testid="decision-review"
          disabled={!action || !!localError}
          onClick={() => setConfirming(true)}
        >
          Review this decision
        </Button>
      </div>

      <Modal
        open={confirming && !!body}
        title={TEXT.confirmTitle}
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} data-testid="decision-cancel">Back</Button>
            <Button
              loading={mutation.isPending}
              data-testid="decision-confirm"
              onClick={() => { if (body) mutation.mutate({ body, idempotencyKey: key }); }}
            >
              {action === 'VERIFIED' ? 'Approve the customer' : action === 'REJECTED' ? 'Refuse the customer' : 'Send the request'}
            </Button>
          </>
        }
      >
        <div className="lf-stack-sm">
          <p>
            Case <strong>{caseId}</strong> for <strong>{detail.summary.fullName ?? detail.summary.customerId}</strong>.
          </p>
          <h3>{TEXT.whatCustomerSees}</h3>
          <Alert tone="info" data-testid="customer-sees">{customerSees}</Alert>
          {action === 'INFO_REQUESTED' && (
            <p className="lf-small lf-muted">
              The case stays out of the queue until the customer sends the documents again.
            </p>
          )}
        </div>
      </Modal>
    </Card>
  );
}
