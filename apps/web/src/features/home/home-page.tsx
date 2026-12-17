import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/shared/components/page-header';

export function HomePage() {
  return (
    <>
      <PageHeader
        title="Assessment App"
        description="Application foundation: routing, data fetching, forms and accessible layout are in place."
      />
      <Button asChild>
        <Link to="/system-status">Check system status</Link>
      </Button>
    </>
  );
}
