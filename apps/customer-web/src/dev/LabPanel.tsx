import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Badge, Button, TextInput, formatDate } from '@lendflow/ui';
import { useAuth } from '../auth/AuthProvider';
import {
  type LabState, type MailMessage, LabError, inbox, journeyUrl, labFaults, labState, labUrls,
  moveBusinessDate, readStaffToken, resetSystem, setLabFault, signInStaff, signOutStaff,
} from './lab';

/**
 * The Lab Console, as a panel inside the customer app, for when the app runs against the real
 * services. It does none of the bank's work — apps B and C have their own screens for that — and
 * only the Lab's own functions: the business date, the fault switchboard, a reset, the inbox and a
 * link into the journey view.
 *
 * It renders only while `lab-api` answers, so it disappears by itself wherever the Lab is off.
 */

const BANKER_URL = import.meta.env.VITE_BANKER_URL ?? 'http://localhost:5102';
const FAULT_NOTES: Record<string, string> = {
  'event-delay': 'Every event waits 30 seconds, so the syncing states stay on screen',
  'fixed-otp': 'Every one-time code is 123456',
  'slow-api': 'Each call takes 3 seconds',
  'flaky-errors': 'One call in five fails with a 500',
  'ekyc-timeout': 'App B answers the identity check too late',
  'upload-size-off': 'The upload size check lets 15 MB through',
  'otp-expiry-ignored': 'An expired code is accepted',
};
/** The switches a customer-side tester reaches for; the rest live in the Lab Console itself. */
const FRONT_OF_HOUSE = ['event-delay', 'fixed-otp', 'slow-api', 'flaky-errors', 'ekyc-timeout', 'upload-size-off', 'otp-expiry-ignored'];

export default function LabPanel() {
  const qc = useQueryClient();
  const { status, signOut } = useAuth();
  const [open, setOpen] = useState(() => sessionStorage.getItem('lendflow.devpanel') === 'open');
  const [tab, setTab] = useState<'lab' | 'inbox'>('lab');
  const [state, setState] = useState<LabState | null>(null);
  const [reachable, setReachable] = useState<boolean | null>(null);
  const [faults, setFaults] = useState<Set<string>>(() => new Set());
  const [mail, setMail] = useState<MailMessage[]>([]);
  const [token, setToken] = useState<string | null>(() => readStaffToken());
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('Lendflow1');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await labState();
      setState(next);
      setReachable(true);
      if (token) {
        try {
          setFaults(await labFaults(token));
        } catch {
          setToken(null);
          signOutStaff();
        }
      }
    } catch {
      setReachable(false);
    }
  }, [token]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!open) return undefined;
    const id = window.setInterval(() => { void refresh(); }, 5000);
    return () => window.clearInterval(id);
  }, [open, refresh]);
  useEffect(() => { sessionStorage.setItem('lendflow.devpanel', open ? 'open' : 'closed'); }, [open]);
  useEffect(() => {
    if (!open || tab !== 'inbox') return;
    inbox().then(setMail).catch((e: LabError) => setError(e.message));
  }, [open, tab]);

  async function run(what: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await what();
      await refresh();
      await qc.invalidateQueries();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // Nothing is shown until the Lab answers: that is what "absent when the Lab is off" means.
  if (reachable === false) return null;

  return (
    <>
      <Button className="dev-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="dev-panel" data-testid="dev-toggle">
        {open ? 'Hide Lab Console' : 'Lab Console'}
      </Button>
      {open && (
        <aside id="dev-panel" className="dev-panel" aria-label="Lab Console" data-testid="lab-panel">
          <header>
            <h2>Lab Console</h2>
            <span className="lf-row" style={{ gap: 8 }}>
              <span data-testid="lab-business-date">{state ? formatDate(state.businessDate) : '—'}</span>
              <button type="button" className="lf-btn lf-btn-ghost lf-btn-sm" style={{ color: '#fff' }} onClick={() => setOpen(false)}>Close</button>
            </span>
          </header>

          <nav className="lf-row" style={{ padding: '8px 14px 0', gap: 6 }}>
            <Button size="sm" variant={tab === 'lab' ? 'primary' : 'ghost'} onClick={() => setTab('lab')} data-testid="lab-tab-lab">Lab</Button>
            <Button size="sm" variant={tab === 'inbox' ? 'primary' : 'ghost'} onClick={() => setTab('inbox')} data-testid="lab-tab-inbox">Inbox</Button>
          </nav>

          {error && <section><Alert tone="error" data-testid="lab-error">{error}</Alert></section>}

          {tab === 'lab' && (
            <>
              <section>
                <h3>Where the system stands</h3>
                {state ? (
                  <>
                    <div className="lf-row-between">
                      <span>Business date</span>
                      <strong>{formatDate(state.businessDate)}</strong>
                    </div>
                    <div className="lf-row-between">
                      <span>Events recorded</span><span>{state.eventsRecorded}</span>
                    </div>
                    <div className="lf-row-between">
                      <span>Dead letters</span>
                      <span>{state.deadLetters > 0 ? <Badge tone="danger">{state.deadLetters}</Badge> : '0'}</span>
                    </div>
                    <div className="lf-row-between">
                      <span>Events still in an outbox</span><span>{state.pendingOutboxEvents}</span>
                    </div>
                    <div className="lf-row" style={{ gap: 6 }}>
                      {state.services.map((s) => (
                        <Badge key={s.service} tone={s.businessDate === state.businessDate ? 'success' : 'warning'}>
                          {s.service.replace('-api', '')}
                        </Badge>
                      ))}
                    </div>
                  </>
                ) : <span className="lf-muted">Asking the Lab…</span>}
              </section>

              {!token ? (
                <section>
                  <h3>Staff sign-in for Lab actions</h3>
                  <p className="lf-muted">
                    Moving the business date, switching a fault and resetting need the admin role. This is separate
                    from the customer's own session.
                  </p>
                  <TextInput value={username} onChange={(e) => setUsername(e.target.value)} aria-label="Lab username" data-testid="lab-username" />
                  <TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Lab password" data-testid="lab-password" />
                  <Button
                    size="sm"
                    loading={busy}
                    data-testid="lab-sign-in"
                    onClick={() => run(async () => { setToken(await signInStaff(username.trim(), password)); })}
                  >
                    Sign in to the Lab
                  </Button>
                </section>
              ) : (
                <>
                  <section>
                    <h3>Business date</h3>
                    <p className="lf-muted">Every service follows, and app C runs end of day once per day moved.</p>
                    <div className="lf-row" style={{ gap: 6 }}>
                      {[1, 3, 7, 30].map((days) => (
                        <Button
                          key={days}
                          size="sm"
                          variant="secondary"
                          loading={busy}
                          data-testid={`lab-days-${days}`}
                          onClick={() => run(() => moveBusinessDate(token, days))}
                        >
                          +{days}d
                        </Button>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3>Faults</h3>
                    {FRONT_OF_HOUSE.filter((key) => state?.availableFaults.includes(key)).map((key) => (
                      <label className="lf-check" key={key}>
                        <input
                          type="checkbox"
                          checked={faults.has(key)}
                          data-testid={`lab-fault-${key}`}
                          onChange={(e) => run(() => setLabFault(token, key, e.target.checked))}
                        />
                        <span>
                          <strong>{key}</strong>
                          <span className="lf-small lf-muted" style={{ display: 'block' }}>{FAULT_NOTES[key] ?? ''}</span>
                        </span>
                      </label>
                    ))}
                    <p className="lf-small lf-muted">The other {(state?.availableFaults.length ?? 22) - FRONT_OF_HOUSE.length} switches live in the Lab Console itself.</p>
                  </section>

                  <section>
                    <h3>Start again</h3>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busy}
                      data-testid="lab-reset"
                      onClick={() => run(async () => {
                        await resetSystem(token);
                        if (status === 'signedIn') await signOut();
                      })}
                    >
                      Reset the whole system
                    </Button>
                    <p className="lf-small lf-muted">
                      Empties the three databases and the file store, and signs this customer out, because the
                      customer no longer exists.
                    </p>
                    <Button size="sm" variant="ghost" onClick={() => { signOutStaff(); setToken(null); }} data-testid="lab-sign-out">
                      Sign out of the Lab
                    </Button>
                  </section>
                </>
              )}

              <section>
                <h3>Elsewhere</h3>
                <a href={BANKER_URL} target="_blank" rel="noreferrer">The banker workbench (port 5102)</a>
                <a href={`${labUrls.lab}/lab/state`} target="_blank" rel="noreferrer">The Lab's own state</a>
                <a href={journeyUrl('CUS-000001')} target="_blank" rel="noreferrer">A customer's event journey</a>
              </section>
            </>
          )}

          {tab === 'inbox' && (
            <section>
              <h3>Mailpit</h3>
              <p className="lf-muted">Every message the bank sent, newest first. A six-digit code is pulled out for you.</p>
              <Button size="sm" variant="secondary" onClick={() => inbox().then(setMail).catch((e: LabError) => setError(e.message))} data-testid="lab-inbox-refresh">
                Refresh
              </Button>
              {mail.length === 0 && <span className="lf-muted">Nothing yet.</span>}
              {mail.map((m) => (
                <div className="dev-mail" key={m.id} data-testid="lab-mail">
                  <div className="lf-row-between">
                    <strong>{m.to}</strong>
                    <span className="lf-small lf-muted">{new Date(m.at).toLocaleTimeString()}</span>
                  </div>
                  <div>{m.subject}</div>
                  {m.code && <code data-testid="lab-mail-code">{m.code}</code>}
                </div>
              ))}
              <a href={labUrls.mailpit} target="_blank" rel="noreferrer">Open Mailpit</a>
            </section>
          )}
        </aside>
      )}
    </>
  );
}
