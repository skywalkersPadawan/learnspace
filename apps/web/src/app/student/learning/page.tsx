'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { RequireAuth } from '@/components/auth/require-auth';
import { ProgressBar } from '@/components/learning/progress-bar';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';
import { formatDate, formatPercent } from '@/lib/format';
import { QueryError, QueryLoading } from '@/components/feedback/query-states';
import { studentNav } from '@/lib/student-nav';

type DashboardResponse = {
  enrollments: {
    id: string;
    status: string;
    enrolledAt: string;
    course: { id: string; title: string; difficulty: string };
    progress: { percent: number; lessonsCompleted: number; lessonsTotal: number } | null;
  }[];
};

export default function MyLearningPage() {
  const { accessToken } = useAuth();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['learning-dashboard'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<DashboardResponse>('/learning/dashboard', {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell title="My learning" subtitle="Courses you are enrolled in" nav={studentNav}>
        {isError ? (
          <QueryError message="Could not load enrollments." onRetry={() => void refetch()} />
        ) : null}
        {isLoading || !data ? (
          <QueryLoading label="Loading courses" />
        ) : data.enrollments.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>No enrollments yet</CardTitle>
              <CardDescription>
                Find a published course and enroll to start learning.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/student/browse">Browse catalog</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {data.enrollments.map((enrollment) => (
              <Card key={enrollment.id}>
                <CardHeader>
                  <CardTitle className="text-lg">{enrollment.course.title}</CardTitle>
                  <CardDescription>
                    {enrollment.course.difficulty} · enrolled {formatDate(enrollment.enrolledAt)} ·{' '}
                    {enrollment.status}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {enrollment.progress ? (
                    <div className="space-y-1">
                      <ProgressBar value={enrollment.progress.percent} />
                      <p className="text-xs text-muted-foreground">
                        {enrollment.progress.lessonsCompleted} / {enrollment.progress.lessonsTotal}{' '}
                        lessons · {formatPercent(enrollment.progress.percent)}
                      </p>
                    </div>
                  ) : null}
                  <div className="flex gap-2">
                    <Button asChild size="sm">
                      <Link href={`/student/learn/${enrollment.course.id}`}>Open player</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/student/courses/${enrollment.course.id}`}>Course details</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/student/learn/${enrollment.course.id}/activities`}>
                        Quizzes & assignments
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
