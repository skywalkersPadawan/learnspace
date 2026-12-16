'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { RequireAuth } from '@/components/auth/require-auth';
import { EnrollmentTrendChart } from '@/components/admin/enrollment-trend-chart';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/providers/auth-provider';
import { QueryError, QueryLoading } from '@/components/feedback/query-states';
import { formatDate, formatNumber, formatPercent } from '@/lib/format';

type DashboardResponse = {
  metrics: {
    students: number;
    instructors: number;
    courses: number;
    publishedCourses: number;
    activeEnrollments: number;
    completedEnrollments: number;
    completionRate: number;
    pendingAssignmentReviews: number;
    certificatesIssued: number;
  };
  enrollmentTrend: { month: string; count: number }[];
  popularCourses: { id: string; title: string; status: string; enrollmentCount: number }[];
  recentEnrollments: {
    id: string;
    enrolledAt: string;
    status: string;
    student: { firstName: string; lastName: string };
    course: { id: string; title: string };
  }[];
};

export default function AdminDashboardPage() {
  const { accessToken } = useAuth();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-overview'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<DashboardResponse>('/admin/overview', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const metrics = data?.metrics;

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Admin dashboard"
        subtitle="Live organization metrics from your catalog and enrollments"
        nav={adminNav}
      >
        {error ? (
          <div className="mb-6">
            <QueryError
              message="Could not load dashboard metrics. Confirm the API is running."
              onRetry={() => void refetch()}
            />
          </div>
        ) : null}

        {isLoading && !data ? <QueryLoading label="Loading admin dashboard" /> : null}

        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {[
            ['Students', metrics?.students, 'Learners in this organization'],
            ['Courses', metrics?.publishedCourses, `${metrics?.courses ?? 0} total in catalog`],
            [
              'Completion rate',
              metrics ? formatPercent(metrics.completionRate) : '—',
              'Average course progress',
            ],
            ['Pending reviews', metrics?.pendingAssignmentReviews, 'Assignments awaiting grades'],
          ].map(([title, value, hint]) => (
            <Card key={title as string}>
              <CardHeader className="pb-2">
                <CardDescription>{title}</CardDescription>
                <CardTitle className="text-3xl">
                  {isLoading ? '…' : typeof value === 'number' ? formatNumber(value) : value}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{hint}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Enrollment trend</CardTitle>
              <CardDescription>New enrollments over the last six months</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading || !data ? (
                <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
                  Loading chart…
                </div>
              ) : (
                <EnrollmentTrendChart points={data.enrollmentTrend} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Popular courses</CardTitle>
              <CardDescription>By active enrollment count</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(data?.popularCourses ?? []).map((course) => (
                <div key={course.id} className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/admin/courses/${course.id}`}
                      className="text-sm font-medium hover:text-primary"
                    >
                      {course.title}
                    </Link>
                    <p className="text-xs capitalize text-muted-foreground">{course.status}</p>
                  </div>
                  <span className="text-sm font-semibold">{course.enrollmentCount}</span>
                </div>
              ))}
              {!isLoading && (data?.popularCourses.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Publish a course to see demand here.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Recent enrollments</CardTitle>
            <CardDescription>Latest students joining your programs</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y rounded-lg border">
              {(data?.recentEnrollments ?? []).map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {row.student.firstName} {row.student.lastName}
                    </p>
                    <p className="text-muted-foreground">{row.course.title}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">{formatDate(row.enrolledAt)}</p>
                </div>
              ))}
              {!isLoading && (data?.recentEnrollments.length ?? 0) === 0 ? (
                <p className="px-4 py-6 text-sm text-muted-foreground">No enrollments yet.</p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
