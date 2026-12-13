'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, ClipboardList, LayoutDashboard } from 'lucide-react';
import Link from 'next/link';
import { RequireAuth } from '@/components/auth/require-auth';
import { CourseStatusBadge } from '@/components/courses/course-status-badge';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';

const nav = [
  { href: '/instructor', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/instructor', label: 'My courses', icon: BookOpen },
  { href: '/instructor', label: 'Grading', icon: ClipboardList },
];

type CourseListItem = {
  id: string;
  title: string;
  status: string;
  _count: { enrollments: number; lessons: number };
};

export default function InstructorDashboardPage() {
  const { accessToken } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['instructor-courses'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<{ items: CourseListItem[] }>('/courses?mine=true&pageSize=50', {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['instructor', 'org_admin', 'super_admin']}>
      <DashboardShell title="Instructor workspace" subtitle="Course delivery and grading" nav={nav}>
        <Card>
          <CardHeader>
            <CardTitle>Assigned courses</CardTitle>
            <CardDescription>
              Open the builder to update lessons, uploads, and visibility.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading courses…</p>
            ) : null}
            {(data?.items ?? []).map((course) => (
              <div
                key={course.id}
                className="flex flex-col gap-3 rounded-lg border p-4 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{course.title}</p>
                    <CourseStatusBadge status={course.status} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {course._count.lessons} lessons · {course._count.enrollments} enrollments
                  </p>
                </div>
                <Button variant="outline" asChild>
                  <Link href={`/admin/courses/${course.id}/builder`}>Open builder</Link>
                </Button>
              </div>
            ))}
            {!isLoading && (data?.items.length ?? 0) === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                No assigned courses yet. Ask an admin to assign you as instructor.
              </div>
            ) : null}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}