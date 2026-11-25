import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { Badge, formatDate } from '@lendflow/ui';
import { useAuth } from '../auth/AuthProvider';
import { ROLE_LABELS } from '../auth/tokens';
import { useLabState } from '../api/endpoints';

const NAV = [
  { to: '/', label: 'Where it stands', end: true, testId: 'nav-state' },
  { to: '/faults', label: 'Faults', testId: 'nav-faults' },
  { to: '/journey', label: 'Journey', testId: 'nav-journey' },
  { to: '/dead-letters', label: 'Dead letters', testId: 'nav-dlq' },
  { to: '/data', label: 'Test data', testId: 'nav-data' },
];

function Logo() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark" aria-hidden="true">L</span>
      <span className="brand-name">LendFlow</span>
      <span className="brand-sub">Lab Console</span>
    </Link>
  );
}

export function PublicShell() {
  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="site-header">
        <div className="container header-row"><Logo /></div>
      </header>
      <main id="main" tabIndex={-1} className="site-main"><Outlet /></main>
    </div>
  );
}

export function AppShell() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const state = useLabState();

  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="site-header">
        <div className="container header-row">
          <Logo />
          <nav aria-label="Lab" className="main-nav">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} data-testid={item.testId}>{item.label}</NavLink>
            ))}
          </nav>
          <div className="lf-row">
            {user && (
              <span className="user-chip" data-testid="user-chip">
                <strong>{user.name ?? user.username}</strong>
                <span data-testid="user-role">
                  {user.roles.length ? user.roles.map((r) => ROLE_LABELS[r]).join(' · ') : 'no role'}
                </span>
              </span>
            )}
            <button
              type="button"
              className="lf-btn lf-btn-ghost lf-btn-sm"
              data-testid="sign-out"
              onClick={async () => { await signOut(); nav('/sign-in'); }}
            >
              Sign out
            </button>
          </div>
        </div>
        <div className="env-bar" role="note">
          <div className="container lf-row-between">
            <span>
              Business date{' '}
              <strong data-testid="business-date">
                {state.data ? formatDate(state.data.businessDate) : 'asking the Lab'}
              </strong>
              {state.data && !state.data.businessDateInStep && (
                <> <Badge tone="warning" data-testid="date-out-of-step">The services are not on the same date</Badge></>
              )}
            </span>
            {state.data && (
              <span data-testid="lab-counters">
                {state.data.eventsRecorded} events · {state.data.deadLetters} dead letters ·{' '}
                {state.data.pendingOutboxEvents} in the outboxes
              </span>
            )}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="site-main">
        <div className="container"><Outlet /></div>
      </main>
      <footer className="site-footer">
        <div className="container lf-row-between">
          <span>© 2026 LendFlow Bank (test system). Everything here is meant to be broken on purpose.</span>
          <span className="lf-muted">lab-api on port 8100</span>
        </div>
      </footer>
    </div>
  );
}
