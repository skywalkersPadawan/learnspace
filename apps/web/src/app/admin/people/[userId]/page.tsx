'use client';

import { useQuery } from '@tanstack/react-query';
import { use } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDate, formatPercent } from '@/lib/format';

type Profile = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: string;
  createdAt: string;
  roles: { key: string; name: string }[];
  enrollments: {
    id: string;
    status: string;
    enrolledAt: string;
    course: { title: string };
    progress: { percent: number } | null;
  }[];
  instructedCourses: {
    id: string;
    title: string;
    status: string;
    enrollmentCount: number;
  }[];
};

export default function PersonProfilePage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  const { accessToken } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['person', userId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<Profile>(`/users/${userId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title={data ? `${data.firstName} ${data.lastName}` : 'Profile'}
        subtitle="Enrollment history, assigned courses, and account status"
        nav={adminNav}
      >
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading profile…</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>Overview</CardTitle>
                <CardDescription>{data.email}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>
                  <span className="font-medium">Phone:</span> {data.phone ?? '—'}
                </p>
                <p>
                  <span className="font-medium">Joined:</span> {formatDate(data.createdAt)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.roles.map((role) => (
                    <Badge key={role.key}>{role.name}</Badge>
                  ))}
                  <Badge variant="muted">{data.status}</Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Learning</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {data.enrollments.length === 0 ? (
                  <p className="text-muted-foreground">No enrollments yet.</p>
                ) : (
                  data.enrollments.map((enrollment) => (
                    <div key={enrollment.id} className="rounded-lg border p-3">
                      <p className="font-medium">{enrollment.course.title}</p>
                      <p className="text-muted-foreground">
                        {enrollment.status} · enrolled {formatDate(enrollment.enrolledAt)}
                      </p>
                      {enrollment.progress ? (
                        <p className="mt-1">
                          Progress {formatPercent(enrollment.progress.percent)}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {data.instructedCourses.length > 0 ? (
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Assigned courses</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-2">
                  {data.instructedCourses.map((course) => (
                    <div key={course.id} className="rounded-lg border p-4">
                      <p className="font-medium">{course.title}</p>
                      <p className="text-sm capitalize text-muted-foreground">
                        {course.status} · {course.enrollmentCount} learners
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
