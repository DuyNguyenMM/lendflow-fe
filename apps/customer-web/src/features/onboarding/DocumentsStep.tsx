import { useNavigate } from 'react-router';
import { Button, Card, PageHeader } from '@lendflow/ui';
import { qk } from '../../api/endpoints';
import type { OnboardingView } from '../../api/types';
import { OnboardingStepper } from './OnboardingRoutes';
import { DocUploader } from './DocUploader';
import { t } from '../../shared/text';

export default function DocumentsStep({ view }: { view: OnboardingView }) {
  const nav = useNavigate();
  const complete = view.requiredDocTypes.every((docType) => view.documents.some((d) => d.type === docType));
  return (
    <div className="wizard page-medium">
      <PageHeader title={t('DOCS_TITLE')} subtitle={t('DOCS_SUBTITLE')} />
      <OnboardingStepper current="documents" view={view} />
      <Card>
        <div className="lf-stack" data-testid="documents-step">
          {view.requiredDocTypes.map((docType) => (
            <DocUploader
              key={docType}
              type={docType}
              required
              docs={view.documents.filter((d) => d.type === docType)}
              invalidate={[[...qk.onboarding]]}
            />
          ))}
          <div className="wizard-actions">
            <Button variant="secondary" onClick={() => nav('/app/onboarding/details')}>{t('BACK')}</Button>
            <Button onClick={() => nav('/app/onboarding/review')} disabled={!complete} data-testid="documents-continue">{t('CONTINUE')}</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
