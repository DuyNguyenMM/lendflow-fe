import { useState, type ReactNode } from 'react';
import { Alert, Badge, Button, Field, Select, Textarea, formatBytes, formatDateTime, formatVND } from '@lendflow/ui';
import { ApiError } from '../api/client';
import type {
  AppraisalStatus, ApplicationStatus, AutoOutcome, CaseStatus, DocReviewReason, DocumentReviewRequest,
  DocumentView, Grade, Priority, ScanStatus,
} from '../api/types';
import {
  APPLICATION_STATUS_LABELS, APPRAISAL_STATUS_LABELS, AUTO_OUTCOME_LABELS, CASE_STATUS_LABELS,
  DOC_REVIEW_REASON_LABELS, DOC_REVIEW_TEXT, DOC_TYPE_LABELS, DTI_MAX, DTI_REVIEW, FACE_FAIL_BELOW,
  FACE_REVIEW_BELOW, PRIORITY_LABELS, PRIORITY_SHORT, SCAN_STATUS_LABELS, flagLabel, refusalHelp,
} from './labels';

/* ---------------- queue signals ---------------- */

/** The colour of a case: the leading signal of a queue row. */
export function PriorityCell({ priority }: { priority: Priority }) {
  return (
    <span className="priority-cell" title={PRIORITY_LABELS[priority]} data-testid={`priority-${priority}`}>
      <span className={`dot dot-${priority}`} aria-hidden="true" />
      {PRIORITY_SHORT[priority]}
    </span>
  );
}

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const tone = status === 'DECIDED' ? 'neutral' : status === 'INFO_REQUESTED' ? 'warning' : 'info';
  return <Badge tone={tone} data-testid={`case-status-${status}`}>{CASE_STATUS_LABELS[status]}</Badge>;
}

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const tone =
    status === 'APPROVED' ? 'success'
      : status === 'REJECTED' || status === 'CANCELLED' || status === 'WITHDRAWN' ? 'danger'
        : status === 'ESCALATED' || status === 'COUNTER_OFFERED' ? 'warning' : 'info';
  return <Badge tone={tone} data-testid={`application-status-${status}`}>{APPLICATION_STATUS_LABELS[status]}</Badge>;
}

export function AppraisalStatusBadge({ status }: { status: AppraisalStatus }) {
  const tone =
    status === 'APPRAISED' ? 'success'
      : status === 'REJECTED' ? 'danger'
        : status === 'EXPIRED' ? 'warning' : 'info';
  return <Badge tone={tone} data-testid={`appraisal-status-${status}`}>{APPRAISAL_STATUS_LABELS[status]}</Badge>;
}

export function AutoOutcomeBadge({ outcome }: { outcome: AutoOutcome | null }) {
  if (!outcome) return <span className="lf-muted">—</span>;
  const tone = outcome === 'AUTO_APPROVED' ? 'success' : outcome === 'AUTO_REJECTED' ? 'danger' : 'info';
  return <Badge tone={tone}>{AUTO_OUTCOME_LABELS[outcome]}</Badge>;
}

export function GradeBadge({ grade }: { grade: Grade | null }) {
  if (!grade) return <span className="lf-muted">—</span>;
  const tone = grade === 'A' || grade === 'B' ? 'success' : grade === 'C' ? 'info' : grade === 'D' ? 'warning' : 'danger';
  return <Badge tone={tone} data-testid={`grade-${grade}`}>{grade}</Badge>;
}

export function SlaBadge({ breached, what = 'Late' }: { breached: boolean; what?: string }) {
  if (!breached) return null;
  return <Badge tone="danger" data-testid="sla-badge">{what}</Badge>;
}

export function FlagChips({ codes, testId }: { codes: string[] | null | undefined; testId?: string }) {
  if (!codes?.length) return <span className="lf-muted">None</span>;
  return (
    <span className="chips" data-testid={testId}>
      {codes.map((code) => (
        <span key={code} className="chip" title={flagLabel(code)} data-testid={`flag-${code}`}>
          {flagLabel(code)}
        </span>
      ))}
    </span>
  );
}

/* ---------------- numbers against their boundaries ---------------- */

/** Debt-to-income with the 40% and 50% gates of the decision table called out. */
export function Dti({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="lf-muted">—</span>;
  const band = value > DTI_MAX ? 'danger' : value > DTI_REVIEW ? 'warning' : 'success';
  const note = value > DTI_MAX ? 'above the 50% ceiling'
    : value > DTI_REVIEW ? 'between 40% and 50%, which is why a banker sees it'
      : 'inside the 40% comfort gate';
  return (
    <span data-testid="dti" title={note}>
      <strong>{value.toFixed(1)}%</strong>{' '}
      <Badge tone={band === 'success' ? 'success' : band === 'warning' ? 'warning' : 'danger'}>
        {value > DTI_MAX ? 'Over 50%' : value > DTI_REVIEW ? '40–50%' : 'Under 40%'}
      </Badge>
    </span>
  );
}

/** The face score against the 60 that fails and the 80 that needs no second look. */
export function FaceScoreMeter({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="lf-muted">No selfie yet</span>;
  const tone = score < FACE_FAIL_BELOW ? 'danger' : score < FACE_REVIEW_BELOW ? 'warning' : 'success';
  const verdict = score < FACE_FAIL_BELOW
    ? `Below ${FACE_FAIL_BELOW}: the match failed`
    : score < FACE_REVIEW_BELOW
      ? `Between ${FACE_FAIL_BELOW} and ${FACE_REVIEW_BELOW - 1}: passed, worth a closer look`
      : `${FACE_REVIEW_BELOW} or more: a clean match`;
  return (
    <div className="meter" data-testid="face-score">
      <div className="lf-row-between">
        <strong>{score} / 100</strong>
        <Badge tone={tone === 'success' ? 'success' : tone === 'warning' ? 'warning' : 'danger'}>{verdict}</Badge>
      </div>
      <div className="meter-track" role="img" aria-label={`Face match score ${score} out of 100. ${verdict}`}>
        <div className="meter-fill" data-tone={tone} style={{ width: `${Math.min(100, Math.max(2, score))}%` }} />
      </div>
      <div className="meter-scale"><span>0</span><span>{FACE_FAIL_BELOW}</span><span>{FACE_REVIEW_BELOW}</span><span>100</span></div>
    </div>
  );
}

/** The credit score on the 300–850 scale, with the grade boundaries as the scale. */
export function ScoreMeter({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="lf-muted">Not scored yet</span>;
  const pct = ((Math.min(850, Math.max(300, score)) - 300) / 550) * 100;
  const tone = score >= 700 ? 'success' : score >= 650 ? 'brand' : score >= 600 ? 'warning' : 'danger';
  return (
    <div className="meter" data-testid="credit-score">
      <strong style={{ fontSize: 22 }}>{score}</strong>
      <div className="meter-track" role="img" aria-label={`Credit score ${score} on a scale of 300 to 850`}>
        <div className="meter-fill" data-tone={tone === 'brand' ? undefined : tone} style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
      <div className="meter-scale"><span>300</span><span>600 D</span><span>650 C</span><span>700 B</span><span>750 A</span></div>
    </div>
  );
}

/* ---------------- plain helpers ---------------- */

export const money = (n: number | null | undefined) => (n == null ? '—' : formatVND(n));

/** How long a case has been waiting, from a timestamp, in the words a queue uses. */
export function waitedFor(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return '—';
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '—';
  const minutes = Math.max(0, Math.round((now - then) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
}

export const dateTime = (iso: string | null | undefined) => (iso ? formatDateTime(iso) : '—');

/** The server's refusal, with the workbench's own explanation of what to do about it. */
export function RefusalAlert({ error, testId = 'refusal' }: { error: unknown; testId?: string }) {
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : null;
  const message = error instanceof ApiError ? error.message : (error as Error).message;
  const help = refusalHelp(code);
  return (
    <Alert tone="error" title={code ? `Refused: ${code}` : 'Refused'} data-testid={testId}>
      <span data-testid={`${testId}-message`}>{message}</span>
      {help && <> <span className="lf-muted">{help}</span></>}
    </Alert>
  );
}

/** A list of documents with their signed links, grouped by when they arrived. */
/**
 * The files on a case, grouped by the round they arrived in.
 *
 * <p>Pass {@code onReview} on a screen where the officer may give a verdict on one file. Without
 * it the list is read-only, which is what the appraisal screens want.
 */
export function DocumentList({ documents, testId = 'documents', onReview, reviewing }: {
  documents: DocumentView[] | null;
  testId?: string;
  onReview?: (documentId: string, body: DocumentReviewRequest) => void;
  reviewing?: string | null;
}) {
  if (!documents?.length) return <p className="lf-muted">No documents.</p>;
  const first = documents.filter((d) => !d.afterInfoRequest);
  const later = documents.filter((d) => d.afterInfoRequest);
  return (
    <div className="lf-stack" data-testid={testId}>
      <DocGroup
        title="Provided with the submission"
        documents={first}
        testId={`${testId}-original`}
        onReview={onReview}
        reviewing={reviewing}
      />
      {later.length > 0 && (
        <DocGroup
          title="Sent after an information request"
          documents={later}
          testId={`${testId}-resubmitted`}
          onReview={onReview}
          reviewing={reviewing}
        />
      )}
    </div>
  );
}

function DocGroup({ title, documents, testId, onReview, reviewing }: {
  title: string;
  documents: DocumentView[];
  testId: string;
  onReview?: (documentId: string, body: DocumentReviewRequest) => void;
  reviewing?: string | null;
}) {
  if (!documents.length) return null;
  return (
    <div className="lf-stack-sm" data-testid={testId}>
      <h3>{title}</h3>
      <div className="doc-group">
        {documents.map((doc) => (
          <DocRow key={doc.id} doc={doc} onReview={onReview} busy={reviewing === doc.id} />
        ))}
      </div>
    </div>
  );
}

function DocRow({ doc, onReview, busy }: {
  doc: DocumentView;
  onReview?: (documentId: string, body: DocumentReviewRequest) => void;
  busy: boolean;
}) {
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState<DocReviewReason>('UNREADABLE');
  const [note, setNote] = useState('');
  const clean = doc.scanStatus === 'CLEAN' || doc.scanStatus == null;
  const verdict = doc.review?.verdict;
  return (
    <div className="doc-row doc-row-review" data-testid={`doc-${doc.type}`}>
      <div className="lf-stack-sm" style={{ minWidth: 0, flex: 1 }}>
        <div className="lf-row" style={{ gap: 8, flexWrap: 'nowrap' }}>
          <span className="name">{DOC_TYPE_LABELS[doc.type as keyof typeof DOC_TYPE_LABELS] ?? doc.type}</span>
          {!clean && (
            <Badge tone="danger" data-testid={`doc-scan-${doc.id}`}>
              {SCAN_STATUS_LABELS[doc.scanStatus as ScanStatus] ?? doc.scanStatus}
            </Badge>
          )}
          {verdict === 'ACCEPTED' && (
            <Badge tone="success" data-testid={`doc-verdict-${doc.id}`}>{DOC_REVIEW_TEXT.accepted}</Badge>
          )}
          {verdict === 'REJECTED' && (
            <Badge tone="danger" data-testid={`doc-verdict-${doc.id}`}>{DOC_REVIEW_TEXT.refused}</Badge>
          )}
        </div>
        <div className="meta">
          {doc.fileName}
          {doc.size != null && ` · ${formatBytes(doc.size)}`}
          {doc.contentType && ` · ${doc.contentType}`}
        </div>
        {!clean && <div className="meta lf-error" data-testid={`doc-withheld-${doc.id}`}>{DOC_REVIEW_TEXT.withheld}</div>}
        {doc.review && (
          <div className="meta" data-testid={`doc-review-${doc.id}`}>
            {doc.review.reasonCode
              && `${DOC_REVIEW_REASON_LABELS[doc.review.reasonCode as DocReviewReason] ?? doc.review.reasonCode} · `}
            {DOC_REVIEW_TEXT.by(doc.review.decidedBy ?? '—',
              doc.review.decidedAt ? formatDateTime(doc.review.decidedAt) : '—')}
            {doc.review.note && <div>{doc.review.note}</div>}
          </div>
        )}
        {refusing && onReview && (
          <div className="lf-stack-sm doc-refuse-form" data-testid={`doc-refuse-form-${doc.id}`}>
            <Field label={DOC_REVIEW_TEXT.reasonLabel}>
              <Select
                value={reason}
                onChange={(e) => setReason(e.target.value as DocReviewReason)}
                data-testid={`doc-reason-${doc.id}`}
              >
                {(Object.keys(DOC_REVIEW_REASON_LABELS) as DocReviewReason[]).map((key) => (
                  <option key={key} value={key}>{DOC_REVIEW_REASON_LABELS[key]}</option>
                ))}
              </Select>
            </Field>
            <Field label={DOC_REVIEW_TEXT.noteLabel}>
              <Textarea
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                data-testid={`doc-note-${doc.id}`}
              />
            </Field>
            <div className="lf-row" style={{ gap: 8 }}>
              <Button
                variant="danger"
                size="sm"
                loading={busy}
                onClick={() => {
                  onReview(doc.id, { verdict: 'REJECTED', reasonCode: reason, note: note.trim() || null });
                  setRefusing(false);
                }}
                data-testid={`doc-refuse-save-${doc.id}`}
              >
                {DOC_REVIEW_TEXT.save}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setRefusing(false)} data-testid={`doc-refuse-cancel-${doc.id}`}>
                {DOC_REVIEW_TEXT.cancel}
              </Button>
            </div>
          </div>
        )}
      </div>
      <div className="lf-row" style={{ gap: 8, flexWrap: 'nowrap' }}>
        {doc.url ? (
          <a
            className="lf-btn lf-btn-secondary lf-btn-sm"
            href={doc.url}
            target="_blank"
            rel="noreferrer"
            data-testid={`open-doc-${doc.id}`}
          >
            Open
          </a>
        ) : (
          <span className="lf-muted lf-small">No link</span>
        )}
        {onReview && !refusing && (
          <>
            {verdict !== 'ACCEPTED' && (
              <Button
                variant="secondary"
                size="sm"
                loading={busy}
                disabled={!clean}
                onClick={() => onReview(doc.id, { verdict: 'ACCEPTED' })}
                data-testid={`doc-accept-${doc.id}`}
              >
                {DOC_REVIEW_TEXT.accept}
              </Button>
            )}
            {verdict !== 'REJECTED' && (
              <Button variant="ghost" size="sm" onClick={() => setRefusing(true)} data-testid={`doc-refuse-${doc.id}`}>
                {DOC_REVIEW_TEXT.refuse}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Two numbers side by side, used wherever a figure is read against a limit. */
export function Pair({ term, value, testId }: { term: ReactNode; value: ReactNode; testId?: string }) {
  return (
    <div className="lf-row-between" data-testid={testId}>
      <span className="lf-muted">{term}</span>
      <span>{value}</span>
    </div>
  );
}
