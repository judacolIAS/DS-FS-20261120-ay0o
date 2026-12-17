import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/shared/components/page-header';

export function NotFoundPage() {
  return (
    <>
      <PageHeader
        title="Page not found"
        description="The page you are looking for does not exist."
      />
      <Button asChild>
        <Link to="/">Go to the home page</Link>
      </Button>
    </>
  );
}
