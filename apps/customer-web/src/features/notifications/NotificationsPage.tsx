import { useEffect } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Card, EmptyState, PageHeader, Spinner, formatDateTime } from '@lendflow/ui';
import { Api, qk, useNotifications } from '../../api/endpoints';
import { errorText } from '../../api/client';
import { t } from '../../shared/text';

export default function NotificationsPage() {
  const q = useNotifications();
  const qc = useQueryClient();
  const hasUnread = q.data?.some((n) => !n.read);
  useEffect(() => {
    if (!hasUnread) return;
    const t = window.setTimeout(() => Api.readAllNotifications().then(() => qc.invalidateQueries({ queryKey: qk.me })), 1500);
    return () => window.clearTimeout(t);
  }, [hasUnread, qc]);
  return (
    <div className="page-medium lf-stack">
      <PageHeader title={t('NOTIFICATIONS_TITLE')} subtitle={t('NOTIFICATIONS_SUBTITLE')} />
      <Card flush>
        {q.isPending ? <div style={{ padding: 24 }}><Spinner /></div> : q.isError ? <Alert tone="error">{errorText(q.error)}</Alert> : q.data.length === 0 ? (
          <EmptyState title={t('NOTIFICATIONS_EMPTY_TITLE')}>{t('NOTIFICATIONS_EMPTY_BODY')}</EmptyState>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} data-testid="notifications">
            {q.data.map((n) => (
              <li key={n.id} style={{ padding: '14px 24px', borderBottom: '1px solid var(--lf-line-2)', background: n.read ? undefined : '#f3f9fa' }}>
                <div className="lf-row-between">
                  <strong>{!n.read && <span className="lf-sr-only">{t('NOTIFICATION_UNREAD')}</span>}{n.title}</strong>
                  <span className="lf-small lf-muted">{formatDateTime(n.at)}</span>
                </div>
                <p style={{ marginTop: 2, fontSize: 14 }}>{n.body}</p>
                {n.link && <Link to={n.link} className="lf-small">{t('NOTIFICATION_VIEW')}</Link>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
