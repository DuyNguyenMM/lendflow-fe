import { Link } from 'react-router';
import { EmptyState } from '@lendflow/ui';

export function NotFoundPage() {
  return (
    <EmptyState title="That screen does not exist" action={<Link className="lf-btn lf-btn-primary" to="/">Back to your queues</Link>}>
      The address may have been mistyped, or the record may have been removed by a reset.
    </EmptyState>
  );
}

export default NotFoundPage;
