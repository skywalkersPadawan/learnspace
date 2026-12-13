'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';

type AssessmentList = {
  items: {
    id: string;
    title: string;
    status: string;
    dueAt: string | null;
    course: { id: string; title: string };
    _count: { questions: number; attempts: number };
  }[];
  totalPages: number;
};

type CourseList = { items: { id: string; title: string }[] };

export default function AdminAssessmentsPage() {
  const { accessToken } = useAuth();
  const [page, setPage] = useState(1);
  const [courseId, setCourseId] = useState('');

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (courseId) params.set('courseId', courseId);
    return params.toString();
  }, [page, courseId]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-assessments', queryString],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AssessmentList>(`/assessments?${queryString}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const coursesQuery = useQuery({
    queryKey: ['courses-assessments-admin'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseList>('/courses?pageSize=100', {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="Assessments"
        subtitle="Quizzes, timing, attempts, and question banks"
        nav={adminNav}
        header={
          <Button asChild>
            <Link href="/admin/assessments/new">New assessment</Link>
          </Button>
        }
      >
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Filters</CardTitle>
            <CardDescription>Scope to a course</CardDescription>
          </CardHeader>
          <CardContent>
            <select
              className="w-full max-w-md rounded-md border bg-background px-3 py-2 text-sm"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All courses</option>
              {coursesQuery.data?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Assessment catalog</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <div className="space-y-3">
                {data?.items.map((item) => (
                  <Link
                    key={item.id}
                    href={`/admin/assessments/${item.id}`}
                    className="block rounded-lg border p-4 transition hover:bg-muted/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">{item.title}</p>
                        <p className="text-sm text-muted-foreground">{item.course.title}</p>
                      </div>
                      <div className="text-right text-sm">
                        <p className="capitalize">{item.status}</p>
                        <p className="text-muted-foreground">
                          {item._count.questions} questions · {item._count.attempts} attempts
                        </p>
                        {item.dueAt ? (
                          <p className="text-muted-foreground">Due {formatDate(item.dueAt)}</p>
                        ) : null}
                      </div>
                    </div>
                  </Link>
                ))}
                {!data?.items.length ? (
                  <p className="text-sm text-muted-foreground">No assessments yet.</p>
                ) : null}
                {data && data.totalPages > 1 ? (
                  <div className="flex gap-2 pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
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
              </div>
            )}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
