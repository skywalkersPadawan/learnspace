'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDate, formatPercent } from '@/lib/format';

type EnrollmentItem = {
  id: string;
  status: string;
  source: string;
  enrolledAt: string;
  course: { id: string; title: string };
  student: { id: string; firstName: string; lastName: string; email: string };
  courseProgress: { percent: number } | null;
};

type EnrollmentList = {
  items: EnrollmentItem[];
  page: number;
  totalPages: number;
};

type CourseList = { items: { id: string; title: string; status: string }[] };
type UserList = {
  items: { id: string; firstName: string; lastName: string; email: string; roles: string[] }[];
};

export default function AdminEnrollmentsPage() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [courseId, setCourseId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (courseId) params.set('courseId', courseId);
    if (studentId) params.set('studentId', studentId);
    if (statusFilter) params.set('status', statusFilter);
    return params.toString();
  }, [page, courseId, studentId, statusFilter]);

  const { data, isLoading } = useQuery({
    queryKey: ['enrollments', queryString],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<EnrollmentList>(`/enrollments?${queryString}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const coursesQuery = useQuery({
    queryKey: ['courses-enroll-admin'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseList>('/courses?pageSize=100&status=published', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const studentsQuery = useQuery({
    queryKey: ['students-enroll-admin'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<UserList>('/users?pageSize=100&role=student', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const [newCourseId, setNewCourseId] = useState('');
  const [newStudentId, setNewStudentId] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/enrollments', {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({ courseId: newCourseId, studentId: newStudentId }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      setNewCourseId('');
      setNewStudentId('');
    },
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Enrollments"
        subtitle="Manual enrollment, history, and learner progress"
        nav={adminNav}
      >
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>Enrollment history</CardTitle>
              <CardDescription>Active, completed, and withdrawn records</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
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
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  value={studentId}
                  onChange={(e) => {
                    setStudentId(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All students</option>
                  {studentsQuery.data?.items.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.firstName} {s.lastName}
                    </option>
                  ))}
                </select>
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All statuses</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="withdrawn">Withdrawn</option>
                </select>
              </div>
              {isLoading || !data ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : data.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No enrollments match these filters.</p>
              ) : (
                <ul className="divide-y">
                  {data.items.map((row) => (
                    <li key={row.id} className="py-3 text-sm">
                      <p className="font-medium">
                        <Link
                          href={`/admin/enrollments/${row.id}`}
                          className="hover:text-primary hover:underline"
                        >
                          {row.student.firstName} {row.student.lastName}
                        </Link>{' '}
                        <span className="font-normal text-muted-foreground">
                          → {row.course.title}
                        </span>
                      </p>
                      <p className="text-muted-foreground">
                        {row.status} · {row.source} · {formatDate(row.enrolledAt)}
                        {row.courseProgress
                          ? ` · ${formatPercent(row.courseProgress.percent)}`
                          : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {data && data.totalPages > 1 ? (
                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= data.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Manual enroll</CardTitle>
              <CardDescription>Published courses only. Duplicates are rejected.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Course</span>
                <select
                  className="h-10 w-full rounded-md border bg-background px-3"
                  value={newCourseId}
                  onChange={(e) => setNewCourseId(e.target.value)}
                >
                  <option value="">Select course</option>
                  {coursesQuery.data?.items.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Student</span>
                <select
                  className="h-10 w-full rounded-md border bg-background px-3"
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                >
                  <option value="">Select student</option>
                  {studentsQuery.data?.items.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.firstName} {s.lastName} ({s.email})
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="w-full"
                disabled={!newCourseId || !newStudentId || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                Enroll student
              </Button>
              {createMutation.isError && createMutation.error instanceof ApiError ? (
                <p className="text-xs text-destructive">{createMutation.error.message}</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </RequireAuth>
  );
}
