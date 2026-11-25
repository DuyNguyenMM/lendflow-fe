import { Link } from 'react-router';
import { EmptyState } from '@lendflow/ui';
import { t } from '../shared/text';

export function NotFoundPage() {
  return (
    <div className="page-narrow">
      <EmptyState
        title={t('NOT_FOUND_TITLE')}
        action={<Link className="lf-btn lf-btn-secondary" to="/">{t('NOT_FOUND_HOME')}</Link>}
      >
        {t('NOT_FOUND_BODY')}
      </EmptyState>
    </div>
  );
}
