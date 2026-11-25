import { Link } from 'react-router';
import { Card, PageHeader, Stat } from '@lendflow/ui';
import { useAuth } from '../../auth/AuthProvider';
import { ROLE_LABELS } from '../../auth/tokens';
import { useApplications, useAppraisals, useKycQueue } from '../../api/endpoints';

/** What is waiting for the signed-in banker, and nothing that belongs to another role. */
export function HomePage() {
  const { banker, has } = useAuth();
  const canKyc = has('kyc_officer', 'admin');
  const canCredit = has('credit_officer', 'credit_manager', 'admin');
  const canAppraise = has('appraiser', 'credit_officer', 'credit_manager', 'admin');

  const kyc = useKycQueue('PENDING');
  const review = useApplications('review');
  const escalated = useApplications('escalated');
  const appraisals = useAppraisals('UNDER_APPRAISAL');

  const roles = banker?.roles.length ? banker.roles.map((r) => ROLE_LABELS[r]).join(' · ') : 'no banking role';

  return (
    <div className="lf-stack">
      <PageHeader
        title={`Good day, ${banker?.name ?? banker?.username ?? 'banker'}`}
        subtitle={`Signed in as ${banker?.username} — ${roles}`}
      />
      {!canKyc && !canCredit && !canAppraise && (
        <Card title="Nothing is assigned to your role">
          <p>
            Your account holds no banking role, so there is no queue to show. Sign in as one of the staff accounts
            listed on the sign-in screen.
          </p>
        </Card>
      )}
      <div className="kpis">
        {canKyc && (
          <Link to="/kyc" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-kyc">
            <Stat label="Onboarding cases waiting" value={kyc.data?.length ?? '—'} testId="count-kyc" />
            <span className="lf-small lf-muted">
              {kyc.data?.filter((c) => c.slaBreached).length ? `${kyc.data.filter((c) => c.slaBreached).length} past the two-day mark` : 'All inside the service level'}
            </span>
          </Link>
        )}
        {canCredit && (
          <>
            <Link to="/credit" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-review">
              <Stat label="Applications to review" value={review.data?.length ?? '—'} testId="count-review" />
              <span className="lf-small lf-muted">Rule R5: the ones the decision table left to a banker</span>
            </Link>
            <Link to="/credit?queue=escalated" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-escalated">
              <Stat label="Escalated to a manager" value={escalated.data?.length ?? '—'} testId="count-escalated" />
              <span className="lf-small lf-muted">Above an officer's limit, or grade D</span>
            </Link>
          </>
        )}
        {canAppraise && (
          <Link to="/appraisals" className="lf-card" style={{ textDecoration: 'none' }} data-testid="tile-appraisals">
            <Stat label="Collateral to value" value={appraisals.data?.length ?? '—'} testId="count-appraisals" />
            <span className="lf-small lf-muted">Three working days each</span>
          </Link>
        )}
      </div>
      <Card title="How this desk works" subtitle="The rules the screens enforce, in one place.">
        <ul className="lf-stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
          <li>A blacklist match never reaches the onboarding queue: the service refuses it by itself.</li>
          <li>More information can be asked for twice. On the third pass only approve and refuse remain.</li>
          <li>A credit officer decides up to 300,000,000 at grade A, B or C. Anything else is escalated.</li>
          <li>Only a manager overturns an automatic refusal, and never one made for an overdue loan.</li>
          <li>A secured loan is never approved before the collateral is appraised, nor above its loan-to-value.</li>
          <li>The banker who verified the onboarding may not decide that customer's loan.</li>
        </ul>
      </Card>
    </div>
  );
}

export default HomePage;
