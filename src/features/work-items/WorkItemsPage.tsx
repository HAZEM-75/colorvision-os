import { Link } from 'react-router';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/Button';
import { WorkItemsList } from './WorkItemsList';

export function WorkItemsPage({
  kind,
  title,
  subtitle,
}: {
  kind: string;
  title: string;
  subtitle: string;
}) {
  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <Link to={`/work-items/new?kind=${kind}`}>
            <Button>أمر شغل جديد</Button>
          </Link>
        }
      />
      <WorkItemsList kind={kind} />
    </>
  );
}
