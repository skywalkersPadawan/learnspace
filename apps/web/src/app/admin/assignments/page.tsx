'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';

type AssignmentList = {
  items: {
    id: string;
    title: string;
    status: string;
    dueAt: string | null;
    course: { id: string; title: string };
    _count: { submissions: number };
  }[];
  totalPages: number;
};

export default function AdminAssignmentsPage() {
  const { accessToken } = useAuth();
  const [page, setPage] = useState(1);
  const [courseId, setCourseId] = useState('');

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (courseId) params.set('courseId', courseId);
    return params.toString();
  }, [page, courseId]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-assignments', queryString],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AssignmentList>(`/assignments?${queryString}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const coursesQuery = useQuery({
    queryKey: ['courses-assignments-admin'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<{ items: { id: string; title: string }[] }>('/courses?pageSize=100', {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="Assignments"
        subtitle="Due dates, uploads, and grading"
        nav={adminNav}
        header={
          <Button asChild>
            <Link href="/admin/assignments/new">New assignment</Link>
          </Button>
        }
      >
        <Card className="mb-6">
          <CardContent className="pt-6">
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
            <CardTitle>Assignment catalog</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <>
                {data?.items.map((item) => (
                  <Link
                    key={item.id}
                    href={`/admin/assignments/${item.id}`}
                    className="block rounded-lg border p-4 hover:bg-muted/40"
                  >
                    <p className="font-semibold">{item.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {item.course.title} · {item.status} · {item._count.submissions} submissions
                      {item.dueAt ? ` · Due ${formatDate(item.dueAt)}` : ''}
                    </p>
                  </Link>
                ))}
                {!data?.items.length ? (
                  <p className="text-sm text-muted-foreground">No assignments yet.</p>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
