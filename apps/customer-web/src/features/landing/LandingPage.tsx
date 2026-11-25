import { Link } from 'react-router';
import { Card, formatVND } from '@lendflow/ui';
import { PRODUCTS, PL_MIN_INCOME } from '../../shared/rules';
import { t } from '../../shared/text';

const STEPS = [
  { title: t('LANDING_STEP_1'), body: t('LANDING_STEP_1_BODY') },
  { title: t('LANDING_STEP_2'), body: t('LANDING_STEP_2_BODY') },
  { title: t('LANDING_STEP_3'), body: t('LANDING_STEP_3_BODY') },
  { title: t('LANDING_STEP_4'), body: t('LANDING_STEP_4_BODY') },
];

const whoCanApply = (code: string) =>
  code === 'PL' ? t('LANDING_WHO_PL', { amount: formatVND(PL_MIN_INCOME) })
    : code === 'SA' ? t('LANDING_WHO_SA')
      : t('LANDING_WHO_SL');

export default function LandingPage() {
  return (
    <div className="container">
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <h1 id="hero-title">{t('LANDING_TITLE')}</h1>
          <p className="lead">{t('LANDING_LEAD')}</p>
          <div className="lf-row" style={{ marginTop: 24 }}>
            <Link to="/register" className="lf-btn lf-btn-primary" data-testid="hero-register">{t('NAV_REGISTER')}</Link>
            <Link to="/sign-in" className="lf-btn lf-btn-secondary">{t('LANDING_HAVE_ACCOUNT')}</Link>
          </div>
        </div>
        <div className="hero-art" aria-label={t('LANDING_EXAMPLE_LABEL')}>
          <div style={{ fontSize: 13, opacity: 0.85 }}>{t('LANDING_EXAMPLE_TITLE')}</div>
          <div className="big">{formatVND(120_000_000)}</div>
          <dl>
            <div><dt>{t('LANDING_TERM')}</dt><dd>{t('LANDING_TERM_VALUE')}</dd></div>
            <div><dt>{t('LANDING_RATE_FROM')}</dt><dd>{t('LANDING_RATE_VALUE')}</dd></div>
            <div><dt>{t('LANDING_MONTHLY')}</dt><dd>{t('LANDING_MONTHLY_PREFIX')} {formatVND(5_762_000)}</dd></div>
            <div><dt>{t('LANDING_DECISION')}</dt><dd>{t('LANDING_DECISION_VALUE')}</dd></div>
          </dl>
        </div>
      </section>

      <section className="section" aria-labelledby="how">
        <h2 id="how">{t('LANDING_HOW_TITLE')}</h2>
        <ol className="steps-list">
          {STEPS.map((step) => (
            <li key={step.title}><strong>{step.title}</strong><span>{step.body}</span></li>
          ))}
        </ol>
      </section>

      <section className="section" aria-labelledby="products">
        <h2 id="products">{t('LANDING_PRODUCTS_TITLE')}</h2>
        <div className="lf-grid-3">
          {Object.values(PRODUCTS).map((p) => (
            <Card key={p.code} data-testid={`product-${p.code}`}>
              <div className="product-card">
                <h3>{p.name}</h3>
                <p className="lf-muted">{p.tagline}</p>
                <ul className="facts">
                  <li><span>{t('LANDING_AMOUNT')}</span><strong>{formatVND(p.minAmount)} – {formatVND(p.maxAmount)}</strong></li>
                  <li><span>{t('LANDING_TERM')}</span><strong>{p.minTerm}–{p.maxTerm} {t('MONTHS_SUFFIX')}</strong></li>
                  <li><span>{t('LANDING_WHO')}</span><strong>{whoCanApply(p.code)}</strong></li>
                </ul>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
