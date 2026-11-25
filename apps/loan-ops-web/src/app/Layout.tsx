import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { formatDate } from '@lendflow/ui';
import { useAuth } from '../auth/AuthProvider';
import { ROLE_LABELS, type Role } from '../auth/tokens';
import { useHealth } from '../api/endpoints';

interface NavItem { to: string; label: string; roles: Role[]; testId: string }

/** Everybody in operations sees the same desk; what they may *do* is decided per action. */
export const NAV: NavItem[] = [
  { to: '/disbursements', label: 'Disbursement', roles: ['ops_maker', 'ops_checker', 'admin'], testId: 'nav-disbursements' },
  { to: '/contracts', label: 'Contracts', roles: ['ops_maker', 'ops_checker', 'admin'], testId: 'nav-contracts' },
  { to: '/collateral', label: 'Collateral', roles: ['ops_maker', 'ops_checker', 'admin'], testId: 'nav-collateral' },
  { to: '/end-of-day', label: 'End of day', roles: ['ops_maker', 'ops_checker', 'admin'], testId: 'nav-eod' },
];

function Logo() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark" aria-hidden="true">L</span>
      <span className="brand-name">LendFlow</span>
      <span className="brand-sub">Operations</span>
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
  const { user, signOut, has } = useAuth();
  const nav = useNavigate();
  const health = useHealth();
  const items = NAV.filter((item) => has(...item.roles));

  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="site-header">
        <div className="container header-row">
          <Logo />
          <nav aria-label="Operations" className="main-nav">
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} data-testid={item.testId}>{item.label}</NavLink>
            ))}
          </nav>
          <div className="lf-row">
            {user && (
              <span className="user-chip" data-testid="user-chip">
                <strong>{user.name ?? user.username}</strong>
                <span data-testid="user-role">
                  {user.roles.length ? user.roles.map((r) => ROLE_LABELS[r]).join(' · ') : 'no operations role'}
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
              Test environment · Business date{' '}
              <strong data-testid="business-date">
                {health.data ? formatDate(health.data.businessDate) : 'waiting for the loan service'}
              </strong>
            </span>
            {health.data && (
              <span data-testid="api-health">
                {health.data.service} {health.data.status.toLowerCase()}
                {health.data.pendingOutboxEvents > 0 && ` · ${health.data.pendingOutboxEvents} events in the outbox`}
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
          <span>© 2026 LendFlow Bank (test system). Every loan here is fictitious.</span>
          <span className="lf-muted">loan-api on port 8103</span>
        </div>
      </footer>
    </div>
  );
}
