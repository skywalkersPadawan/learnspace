'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { ProgressBar } from '@/components/learning/progress-bar';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDate, formatPercent } from '@/lib/format';

type EnrollmentDetail = {
  id: string;
  status: string;
  source: string;
  enrolledAt: string;
  completedAt: string | null;
  accessGranted: boolean;
  course: { id: string; title: string; slug: string };
  student: { id: string; firstName: string; lastName: string; email: string };
  courseProgress: {
    percent: number;
    lessonsCompleted: number;
    lessonsTotal: number;
  } | null;
  lessonProgress: {
    lessonId: string;
    completed: boolean;
    progressPercent: number;
    updatedAt: string;
    lesson: { title: string };
  }[];
};

export default function AdminEnrollmentDetailPage({
  params,
}: {
  params: Promise<{ enrollmentId: string }>;
}) {
  const { enrollmentId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['enrollment', enrollmentId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<EnrollmentDetail>(`/enrollments/${enrollmentId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const updateMutation = useMutation({
    mutationFn: (body: { status?: string; accessGranted?: boolean }) =>
      apiFetch<EnrollmentDetail>(`/enrollments/${enrollmentId}`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['enrollment', enrollmentId] });
      void queryClient.invalidateQueries({ queryKey: ['enrollments'] });
    },
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Enrollment details"
        subtitle="Progress snapshot and access controls"
        nav={adminNav}
        header={
          <Button variant="outline" asChild>
            <Link href="/admin/enrollments">Back to enrollments</Link>
          </Button>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : error || !data ? (
          <p className="text-sm text-destructive">Enrollment not found.</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>
                  {data.student.firstName} {data.student.lastName}
                </CardTitle>
                <CardDescription>
                  {data.course.title} · {data.status} · {data.source} · enrolled{' '}
                  {formatDate(data.enrolledAt)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {data.courseProgress ? (
                  <div className="space-y-2">
                    <ProgressBar value={data.courseProgress.percent} />
                    <p className="text-sm text-muted-foreground">
                      {data.courseProgress.lessonsCompleted} / {data.courseProgress.lessonsTotal}{' '}
                      lessons · {formatPercent(data.courseProgress.percent)}
                      {data.completedAt ? ` · completed ${formatDate(data.completedAt)}` : ''}
                    </p>
                  </div>
                ) : null}
                <div>
                  <h3 className="font-medium">Lesson progress</h3>
                  {data.lessonProgress.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">No lesson activity yet.</p>
                  ) : (
                    <ul className="mt-3 space-y-2 text-sm">
                      {data.lessonProgress.map((row) => (
                        <li
                          key={row.lessonId}
                          className="flex justify-between gap-3 rounded-md border px-3 py-2"
                        >
                          <span className="font-medium">{row.lesson.title}</span>
                          <span>
                            {row.completed ? 'Completed' : `${row.progressPercent}%`} ·{' '}
                            {formatDate(row.updatedAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Access</CardTitle>
                <CardDescription>Revoke or restore course access</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm">
                  Access:{' '}
                  <span className="font-medium">{data.accessGranted ? 'Granted' : 'Revoked'}</span>
                </p>
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={updateMutation.isPending}
                  onClick={() => updateMutation.mutate({ accessGranted: !data.accessGranted })}
                >
                  {data.accessGranted ? 'Revoke access' : 'Grant access'}
                </Button>
                {data.status === 'withdrawn' ? (
                  <Button
                    className="w-full"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ status: 'active', accessGranted: true })}
                  >
                    Reactivate enrollment
                  </Button>
                ) : data.status === 'active' || data.status === 'completed' ? (
                  <Button
                    variant="destructive"
                    className="w-full"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ status: 'withdrawn' })}
                  >
                    Withdraw enrollment
                  </Button>
                ) : null}
                {updateMutation.isError && updateMutation.error instanceof ApiError ? (
                  <p className="text-xs text-destructive">{updateMutation.error.message}</p>
                ) : null}
                <Link
                  href={`/admin/people/${data.student.id}`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View student profile
                </Link>
              </CardContent>
            </Card>
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
