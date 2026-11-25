import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Badge, Button, formatDate, formatVND } from '@lendflow/ui';
import type { LoanApplication, OnboardingDocType } from '../api/types';
import { PERSONAS, personaByKey } from '../mocks/personas';
import { SEED_ACCOUNTS, SEED_PASSWORD } from '../mocks/seed';
import { COLLATERAL_RULES } from '../shared/rules';

/**
 * Test tools, only present with the mock API. Plays the people in apps B and C (KYC officer, credit
 * officer, appraiser, operations) and Lab Console functions (business date, fixed OTP, event delay, reset).
 */
interface MockState {
  businessDate: string;
  settings: { fixedOtp: boolean; eventDelay: boolean };
  mailbox: Array<{ id: string; to: string; subject: string; body: string; at: string }>;
  pendingTasks: number;
  customers: Array<{ id: string; phone: string; name: string | null; status: string; persona: string | null; aml: string; flags: string[]; infoRequestRounds: number }>;
  applications: Array<LoanApplication & { customerId: string }>;
  contracts: Array<{ contractNo: string; customerId: string; status: string; product: string; principal: number; collateralId: string | null; dpd: number; signed: boolean }>;
}

async function call(path: string, body?: unknown) {
  const res = await fetch(`/api/__mock/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
  return data;
}

const DOC_TYPES: OnboardingDocType[] = ['INCOME_PROOF', 'EMPLOYMENT_CONTRACT', 'RESIDENCE_CONFIRMATION'];

export default function DevPanel() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(() => sessionStorage.getItem('lendflow.devpanel') === 'open');
  const [state, setState] = useState<MockState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'staff' | 'lab' | 'data'>('staff');

  const load = useCallback(() => call('state').then(setState).catch((e: Error) => setError(e.message)), []);
  useEffect(() => {
    sessionStorage.setItem('lendflow.devpanel', open ? 'open' : 'closed');
    if (!open) return;
    load();
    const t = window.setInterval(load, 1000);
    return () => window.clearInterval(t);
  }, [open, load]);

  const run = async (path: string, body: unknown) => {
    setError(null);
    try {
      await call(path, body);
      await load();
      qc.invalidateQueries();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const act = (action: string, target: string, extra: Record<string, unknown> = {}) => run('action', { action, target, ...extra });

  return (
    <>
      <Button className="dev-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="dev-panel" data-testid="dev-toggle">
        {open ? 'Close test tools' : 'Test tools'}
      </Button>
      {open && (
        <aside id="dev-panel" className="dev-panel" aria-label="Test tools" data-testid="dev-panel">
          <header>
            <h2>Test tools (mock API)</h2>
            <span>Business date <strong data-testid="dev-business-date">{state ? formatDate(state.businessDate) : '…'}</strong></span>
          </header>
          <section>
            <div className="lf-row" role="tablist" aria-label="Test tool sections">
              {(['staff', 'lab', 'data'] as const).map((t) => (
                <Button key={t} size="sm" variant={tab === t ? 'primary' : 'secondary'} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
                  {t === 'staff' ? 'Bank staff' : t === 'lab' ? 'Lab & inbox' : 'Test data'}
                </Button>
              ))}
            </div>
            {error && <div className="lf-error" role="alert" data-testid="dev-error">{error}</div>}
            {state && state.pendingTasks > 0 && <span className="lf-syncing">{state.pendingTasks} event(s) in flight…</span>}
          </section>
          {state && tab === 'staff' && <StaffTab s={state} act={act} />}
          {state && tab === 'lab' && <LabTab s={state} run={run} />}
          {tab === 'data' && <DataTab />}
        </aside>
      )}
    </>
  );
}

function StaffTab({ s, act }: { s: MockState; act: (a: string, t: string, x?: Record<string, unknown>) => void }) {
  const kyc = s.customers.filter((c) => c.status === 'UNDER_REVIEW');
  const apps = s.applications.filter((a) => a.status === 'MANUAL_REVIEW' || a.status === 'ESCALATED');
  const appraisals = s.applications.filter((a) => a.collateral?.status === 'UNDER_APPRAISAL');
  const signed = s.contracts.filter((k) => k.status === 'SIGNED');
  const releasable = s.contracts.filter((k) => (k.status === 'SETTLED' || k.status === 'CLOSED') && k.collateralId && s.applications.some((a) => a.collateral?.id === k.collateralId && a.collateral.status === 'PLEDGED'));
  const nothing = !kyc.length && !apps.length && !appraisals.length && !signed.length && !releasable.length;
  return (
    <>
      {nothing && <section><p className="lf-muted">Nothing waiting for bank staff. Submit onboarding or a loan application first.</p></section>}
      {kyc.length > 0 && (
        <section>
          <h3>KYC officer · onboarding queue (app B)</h3>
          {kyc.map((c) => <KycItem key={c.id} c={c} act={act} />)}
        </section>
      )}
      {appraisals.length > 0 && (
        <section>
          <h3>Appraiser · collateral (app B)</h3>
          {appraisals.map((a) => <AppraisalItem key={a.id} a={a} act={act} />)}
        </section>
      )}
      {apps.length > 0 && (
        <section>
          <h3>Credit officer · loan applications (app B)</h3>
          {apps.map((a) => <LoanItem key={a.id} a={a} act={act} />)}
        </section>
      )}
      {(signed.length > 0 || releasable.length > 0) && (
        <section>
          <h3>Operations · contracts (app C)</h3>
          {signed.map((k) => {
            const col = s.applications.find((a) => a.collateral?.id === k.collateralId)?.collateral;
            return (
              <div className="dev-item" key={k.contractNo} data-testid={`dev-contract-${k.contractNo}`}>
                <div className="lf-row-between"><strong>{k.contractNo}</strong><span>{formatVND(k.principal)}</span></div>
                {col && <span className="lf-small">Collateral: <Badge tone={col.status === 'PLEDGED' ? 'brand' : 'warning'}>{col.status}</Badge></span>}
                <div className="lf-row">
                  {col && col.status === 'APPRAISED' && <Button size="sm" variant="secondary" onClick={() => act('contract.pledge', k.contractNo)} data-testid="dev-pledge">Register pledge (maker + checker)</Button>}
                  <Button size="sm" onClick={() => act('contract.disburse', k.contractNo)} data-testid="dev-disburse">Disburse (maker + checker)</Button>
                </div>
              </div>
            );
          })}
          {releasable.map((k) => (
            <div className="dev-item" key={k.contractNo}>
              <div className="lf-row-between"><strong>{k.contractNo}</strong><span>{k.status}</span></div>
              <Button size="sm" onClick={() => act('contract.release', k.contractNo)} data-testid="dev-release">Release collateral</Button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function KycItem({ c, act }: { c: MockState['customers'][number]; act: (a: string, t: string, x?: Record<string, unknown>) => void }) {
  const [docs, setDocs] = useState<OnboardingDocType[]>(['INCOME_PROOF']);
  const [note, setNote] = useState('The payslips are blurred. Please upload clear copies.');
  const label = c.aml === 'PEP' ? ['RED', 'danger'] : c.flags.length ? ['YELLOW', 'warning'] : ['GREEN', 'success'];
  return (
    <div className="dev-item" data-testid={`dev-kyc-${c.id}`}>
      <div className="lf-row-between">
        <strong>{c.name ?? c.phone}</strong>
        <Badge tone={label[1] as 'danger'}>{label[0]}</Badge>
      </div>
      <span className="lf-small lf-muted">{c.id} · {c.phone}{c.flags.length ? ` · flags: ${c.flags.join(', ')}` : ''} · info requests {c.infoRequestRounds}/2</span>
      <div className="lf-row">
        <Button size="sm" onClick={() => act('kyc.approve', c.id)} data-testid="dev-kyc-approve">Approve</Button>
        <Button size="sm" variant="danger" onClick={() => act('kyc.reject', c.id, { reasonCode: 'DOCUMENTS_INVALID' })} data-testid="dev-kyc-reject">Reject</Button>
      </div>
      {c.infoRequestRounds < 2 && (
        <details>
          <summary className="lf-small">Request more information</summary>
          <div className="lf-stack-sm" style={{ marginTop: 6 }}>
            {DOC_TYPES.map((t) => (
              <label key={t} className="lf-check lf-small">
                <input type="checkbox" checked={docs.includes(t)} onChange={(e) => setDocs((d) => (e.target.checked ? [...d, t] : d.filter((x) => x !== t)))} />
                {t}
              </label>
            ))}
            <textarea className="lf-textarea" style={{ minHeight: 56 }} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note to customer" />
            <div><Button size="sm" variant="secondary" disabled={!docs.length || note.trim().length < 10} onClick={() => act('kyc.request-info', c.id, { docTypes: docs, note })} data-testid="dev-kyc-request-info">Send request</Button></div>
          </div>
        </details>
      )}
    </div>
  );
}

function AppraisalItem({ a, act }: { a: MockState['applications'][number]; act: (a: string, t: string, x?: Record<string, unknown>) => void }) {
  const col = a.collateral!;
  const [value, setValue] = useState(String(col.estimatedValue));
  return (
    <div className="dev-item" data-testid={`dev-appraisal-${col.id}`}>
      <div className="lf-row-between"><strong>{col.id} · {COLLATERAL_RULES[col.type].label}</strong><span>{a.id}</span></div>
      <span className="lf-small lf-muted">{col.description}{col.manufactureYear ? ` · ${col.manufactureYear}` : ''} · estimate {formatVND(col.estimatedValue)}</span>
      <div className="lf-row">
        <input className="lf-input" style={{ width: 160 }} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} aria-label="Appraised value (VND)" data-testid="dev-appraisal-value" />
        <Button size="sm" onClick={() => act('collateral.appraise', col.id, { value: Number(value) })} data-testid="dev-appraise">Appraise</Button>
        <Button size="sm" variant="danger" onClick={() => act('collateral.reject', col.id, { reason: col.type === 'CAR' ? 'Car is older than 10 years' : 'Property is under dispute' })} data-testid="dev-appraisal-reject">Reject</Button>
      </div>
    </div>
  );
}

function LoanItem({ a, act }: { a: MockState['applications'][number]; act: (a: string, t: string, x?: Record<string, unknown>) => void }) {
  const max = a.collateral?.appraisal?.maxAmount;
  const [amount, setAmount] = useState(String(max && a.amount > max ? max : Math.max(10_000_000, Math.round((a.amount * 0.8) / 1_000_000) * 1_000_000)));
  const [term, setTerm] = useState(String(a.termMonths));
  return (
    <div className="dev-item" data-testid={`dev-loan-${a.id}`}>
      <div className="lf-row-between"><strong>{a.id} · {a.product}</strong><Badge tone="info">{a.status}</Badge></div>
      <span className="lf-small lf-muted">
        {formatVND(a.amount)} / {a.termMonths}m · score {a.assessment?.score} grade {a.assessment?.grade} · DTI {a.assessment?.dti}% · {a.assessment?.reasonCodes.join(', ')}
        {a.collateral ? ` · collateral ${a.collateral.status}${max ? `, max ${formatVND(max)}` : ''}` : ''}
      </span>
      <div className="lf-row">
        <Button size="sm" onClick={() => act('loan.approve', a.id)} data-testid="dev-loan-approve">Approve</Button>
        <Button size="sm" variant="danger" onClick={() => act('loan.reject', a.id)} data-testid="dev-loan-reject">Reject</Button>
        {a.status === 'MANUAL_REVIEW' && <Button size="sm" variant="secondary" onClick={() => act('loan.escalate', a.id)} data-testid="dev-loan-escalate">Escalate</Button>}
      </div>
      <div className="lf-row">
        <input className="lf-input" style={{ width: 140 }} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} aria-label="Offer amount (VND)" data-testid="dev-offer-amount" />
        <input className="lf-input" style={{ width: 70 }} inputMode="numeric" value={term} onChange={(e) => setTerm(e.target.value.replace(/\D/g, ''))} aria-label="Offer term (months)" data-testid="dev-offer-term" />
        <Button size="sm" variant="secondary" onClick={() => act('loan.counter', a.id, { amount: Number(amount), termMonths: Number(term) })} data-testid="dev-loan-counter">Counter-offer</Button>
      </div>
    </div>
  );
}

function LabTab({ s, run }: { s: MockState; run: (p: string, b: unknown) => void }) {
  return (
    <>
      <section>
        <h3>Business date</h3>
        <div className="lf-row">
          {[1, 3, 7, 30].map((d) => <Button key={d} size="sm" variant="secondary" onClick={() => run('business-date', { days: d })} data-testid={`dev-advance-${d}`}>+{d} day{d > 1 ? 's' : ''}</Button>)}
        </div>
        <span className="lf-small lf-muted">Runs end-of-day for each day: due dates, overdue, late charges, expiries, eKYC unlock.</span>
      </section>
      <section>
        <h3>Switches</h3>
        <label className="lf-check"><input type="checkbox" checked={s.settings.fixedOtp} onChange={(e) => run('settings', { fixedOtp: e.target.checked })} data-testid="dev-fixed-otp" />Fixed OTP 123456 (new codes)</label>
        <label className="lf-check"><input type="checkbox" checked={s.settings.eventDelay} onChange={(e) => run('settings', { eventDelay: e.target.checked })} data-testid="dev-event-delay" />Fault: event-delay (30 s instead of ~1 s)</label>
      </section>
      <section>
        <h3>Inbox (Mailpit stand-in)</h3>
        {s.mailbox.length === 0 && <span className="lf-muted">No messages yet.</span>}
        {s.mailbox.slice(0, 6).map((m) => {
          const code = /\b(\d{6})\b/.exec(m.subject)?.[1];
          return (
            <div className="dev-mail" key={m.id} data-testid="dev-mail">
              <div className="lf-row-between"><span className="lf-small">{m.to}</span><span className="lf-small lf-muted">{new Date(m.at).toLocaleTimeString('en-GB')}</span></div>
              <div>{code ? <>Code <code data-testid="dev-otp-code">{code}</code></> : m.subject}</div>
              {!code && <div className="lf-small lf-muted">{m.body}</div>}
            </div>
          );
        })}
      </section>
      <section>
        <h3>Reset</h3>
        <div><Button size="sm" variant="danger" onClick={() => { if (window.confirm('Delete all mock data and restore the seed?')) { run('reset', {}); sessionStorage.removeItem('lendflow.customer.token'); window.location.href = '/'; } }} data-testid="dev-reset">Reset all mock data</Button></div>
      </section>
    </>
  );
}

function DataTab() {
  return (
    <>
      <section>
        <h3>Seeded accounts · password {SEED_PASSWORD}</h3>
        {SEED_ACCOUNTS.map((a) => <div key={a.phone} className="lf-small"><strong className="lf-mono">{a.phone}</strong> {a.name} — {a.note}</div>)}
      </section>
      <section>
        <h3>eKYC personas (by file name)</h3>
        <span className="lf-small lf-muted">Images in test-data/ekyc: &lt;persona&gt;-id-front.png, -id-back.png, -selfie.png. Other names read as unreadable.</span>
        {PERSONAS.map((p) => (
          <div key={p.key} className="lf-small"><strong className="lf-mono">{p.key}</strong> {personaByKey(p.key)?.ocr.fullName} — {p.note}</div>
        ))}
      </section>
    </>
  );
}
