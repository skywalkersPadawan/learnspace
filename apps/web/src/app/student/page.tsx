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
import { formatPercent } from '@/lib/format';
import { QueryError, QueryLoading } from '@/components/feedback/query-states';
import { studentNav } from '@/lib/student-nav';

type DashboardResponse = {
  enrolledCount: number;
  inProgressCount: number;
  completedCount: number;
  continueLearning: {
    course: { id: string; title: string };
    progress: { percent: number } | null;
    nextLesson: { id: string; title: string } | null;
  } | null;
  enrollments: {
    id: string;
    status: string;
    course: { id: string; title: string };
    progress: { percent: number } | null;
  }[];
};

export default function StudentDashboardPage() {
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
      <DashboardShell title="Student portal" subtitle="Your learning journey" nav={studentNav}>
        {isError ? (
          <QueryError message="Could not load your dashboard." onRetry={() => void refetch()} />
        ) : null}
        {isLoading || !data ? (
          <QueryLoading label="Loading dashboard" />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Continue learning</CardTitle>
                <CardDescription>Pick up where you left off</CardDescription>
              </CardHeader>
              <CardContent>
                {data.continueLearning?.nextLesson ? (
                  <div className="space-y-4">
                    <div>
                      <p className="font-semibold">{data.continueLearning.course.title}</p>
                      <p className="text-sm text-muted-foreground">
                        Next: {data.continueLearning.nextLesson.title}
                      </p>
                      {data.continueLearning.progress ? (
                        <div className="mt-3 space-y-1">
                          <ProgressBar value={data.continueLearning.progress.percent} />
                          <p className="text-xs text-muted-foreground">
                            {formatPercent(data.continueLearning.progress.percent)} complete
                          </p>
                        </div>
                      ) : null}
                    </div>
                    <Button asChild>
                      <Link
                        href={`/student/learn/${data.continueLearning.course.id}/lessons/${data.continueLearning.nextLesson.id}`}
                      >
                        Open lesson
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-start gap-3">
                    <p className="text-sm text-muted-foreground">
                      {data.enrolledCount === 0
                        ? 'Browse the catalog and enroll in your first course.'
                        : 'Start a lesson from My learning.'}
                    </p>
                    <Button variant="outline" asChild>
                      <Link
                        href={data.enrolledCount === 0 ? '/student/browse' : '/student/learning'}
                      >
                        {data.enrolledCount === 0 ? 'Browse courses' : 'My learning'}
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Overview</CardTitle>
                <CardDescription>Enrollment snapshot</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-2xl font-semibold">{data.enrolledCount}</p>
                  <p className="text-xs text-muted-foreground">Enrolled</p>
                </div>
                <div>
                  <p className="text-2xl font-semibold">{data.inProgressCount}</p>
                  <p className="text-xs text-muted-foreground">In progress</p>
                </div>
                <div>
                  <p className="text-2xl font-semibold">{data.completedCount}</p>
                  <p className="text-xs text-muted-foreground">Completed</p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
