import { Link } from 'react-router';
import { Card, PageHeader, Stat, formatVND } from '@lendflow/ui';
import { useAuth } from '../../auth/AuthProvider';
import { ROLE_LABELS } from '../../auth/tokens';
import { useContracts, usePendingOrders, usePledges } from '../../api/endpoints';

/** What the desk has to deal with today, and nothing that belongs to another desk. */
export function HomePage() {
  const { user } = useAuth();
  const orders = usePendingOrders();
  const pledges = usePledges();
  const signed = useContracts('SIGNED');
  const overdue = useContracts('OVERDUE');

  const roles = user?.roles.length ? user.roles.map((r) => ROLE_LABELS[r]).join(' · ') : 'no operations role';
  const overdueTotal = (overdue.data ?? []).reduce((sum, k) => sum + k.overdueAmount, 0);

  return (
    <div className="lf-stack">
      <PageHeader
        title={`Good day, ${user?.name ?? user?.username ?? 'operations'}`}
        subtitle={`Signed in as ${user?.username} — ${roles}`}
      />
      <div className="kpis">
        <Link to="/disbursements" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-signed">
          <Stat label="Signed, waiting to be paid out" value={signed.data?.length ?? '—'} testId="count-signed" />
          <span className="lf-small lf-muted">Raise an order, then a second person approves it</span>
        </Link>
        <Link to="/disbursements" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-orders">
          <Stat label="Orders waiting for a checker" value={orders.data?.length ?? '—'} testId="count-orders" />
          <span className="lf-small lf-muted">Never the person who raised them</span>
        </Link>
        <Link to="/collateral" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-pledges">
          <Stat label="Security to register" value={pledges.data?.length ?? '—'} testId="count-pledges" />
          <span className="lf-small lf-muted">A secured loan waits for this before it is paid out</span>
        </Link>
        <Link to="/contracts?status=OVERDUE" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-overdue">
          <Stat label="Overdue loans" value={overdue.data?.length ?? '—'} testId="count-overdue" />
          <span className="lf-small lf-muted">{overdueTotal > 0 ? `${formatVND(overdueTotal)} outstanding` : 'Nothing overdue'}</span>
        </Link>
      </div>
      <Card title="How this desk works" subtitle="The rules the screens enforce, in one place.">
        <ul className="lf-stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
          <li>A disbursement order is raised by one person and approved by a different one.</li>
          <li>A secured loan is never paid out before the security is registered and confirmed.</li>
          <li>A loan is disbursed once; a second order on the same contract is refused.</li>
          <li>Money is allocated in order: late charges, overdue interest, overdue principal, then the instalments to come.</li>
          <li>Settling early costs the principal left, the interest to today, anything overdue, and a fee of 3% in the first year or 1% after.</li>
          <li>The security is released within five working days of the loan closing or being settled.</li>
        </ul>
      </Card>
    </div>
  );
}

export default HomePage;
