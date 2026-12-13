import { Badge } from '@/components/ui/badge';

export function CourseStatusBadge({ status }: { status: string }) {
  const variant =
    status === 'published' ? 'success' : status === 'archived' ? 'muted' : 'warning';
  return <Badge variant={variant}>{status}</Badge>;
}