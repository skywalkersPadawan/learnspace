'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { CourseStatusBadge } from '@/components/courses/course-status-badge';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDurationMinutes } from '@/lib/format';

type CourseListItem = {
  id: string;
  title: string;
  slug: string;
  status: string;
  difficulty: string;
  durationMinutes: number;
  enrollmentOpen: boolean;
  updatedAt: string;
  category: { id: string; name: string } | null;
  instructor: { firstName: string; lastName: string };
  _count: { enrollments: number; lessons: number };
};

type CourseListResponse = {
  items: CourseListItem[];
  page: number;
  totalPages: number;
  total: number;
};

export default function AdminCoursesPage() {
  const { accessToken } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [page, setPage] = useState(1);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '12', sortBy: 'updatedAt' });
    if (search.trim()) params.set('search', search.trim());
    if (status !== 'all') params.set('status', status);
    return params.toString();
  }, [page, search, status]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['courses', queryString],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseListResponse>(`/courses?${queryString}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Courses"
        subtitle="Create, publish, and maintain your organization catalog"
        nav={adminNav}
        header={
          <Button asChild>
            <Link href="/admin/courses/new">
              <Plus className="mr-2 h-4 w-4" />
              New course
            </Link>
          </Button>
        }
      >
        <Card className="mb-6">
          <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search courses"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
              />
            </div>
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value);
              }}
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </CardContent>
        </Card>

        {error ? (
          <p className="text-sm text-destructive">Unable to load courses.</p>
        ) : null}

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {(data?.items ?? []).map((course) => (
            <Card key={course.id} className="flex flex-col">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="text-lg leading-snug">
                    <Link href={`/admin/courses/${course.id}`} className="hover:text-primary">
                      {course.title}
                    </Link>
                  </CardTitle>
                  <CourseStatusBadge status={course.status} />
                </div>
                <CardDescription>
                  {course.category?.name ?? 'Uncategorized'} · {course.instructor.firstName}{' '}
                  {course.instructor.lastName}
                </CardDescription>
              </CardHeader>
              <CardContent className="mt-auto space-y-4">
                <p className="text-sm text-muted-foreground">
                  {course._count.lessons} lessons · {course._count.enrollments} enrollments ·{' '}
                  {formatDurationMinutes(course.durationMinutes)}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/admin/courses/${course.id}/builder`}>Builder</Link>
                  </Button>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/admin/courses/${course.id}/preview`}>Preview</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {isLoading ? <p className="mt-6 text-sm text-muted-foreground">Loading courses…</p> : null}
        {!isLoading && (data?.items.length ?? 0) === 0 ? (
          <Card className="mt-6">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No courses match your filters yet. Create the first catalog entry to get started.
            </CardContent>
          </Card>
        ) : null}

        {data && data.totalPages > 1 ? (
          <div className="mt-8 flex items-center justify-center gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {data.page} of {data.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        ) : null}
      </DashboardShell>
    </RequireAuth>
  );
}