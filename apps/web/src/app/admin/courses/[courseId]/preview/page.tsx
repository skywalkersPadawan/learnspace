'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { use } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { CourseStatusBadge } from '@/components/courses/course-status-badge';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDurationMinutes } from '@/lib/format';

type Lesson = {
  id: string;
  title: string;
  description: string;
  type: string;
  visibility: string;
};

type Section = { id: string; title: string; lessons: Lesson[] };

type CoursePreview = {
  id: string;
  title: string;
  description: string;
  status: string;
  difficulty: string;
  durationMinutes: number;
  objectives: string;
  prerequisites: string;
  sections: Section[];
};

export default function CoursePreviewPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const { accessToken } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['course', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CoursePreview>(`/courses/${courseId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="Course preview"
        subtitle="Student-facing outline — learners open the course player from the student portal"
        nav={adminNav}
        header={
          <Button variant="outline" asChild>
            <Link href={`/admin/courses/${courseId}/builder`}>Back to builder</Link>
          </Button>
        }
      >
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading preview…</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-2xl">{data.title}</CardTitle>
                    <CardDescription className="mt-2">{data.description}</CardDescription>
                  </div>
                  <CourseStatusBadge status={data.status} />
                </div>
              </CardHeader>
              <CardContent className="space-y-8">
                {data.sections.map((section) => (
                  <div key={section.id}>
                    <h3 className="text-lg font-semibold">{section.title}</h3>
                    <ul className="mt-3 space-y-3">
                      {section.lessons.map((lesson) => (
                        <li
                          key={lesson.id}
                          className="rounded-lg border bg-card px-4 py-3 shadow-sm"
                        >
                          <p className="font-medium">{lesson.title}</p>
                          <p className="text-sm text-muted-foreground">{lesson.description}</p>
                          <p className="mt-1 text-xs capitalize text-muted-foreground">
                            {lesson.type} · {lesson.visibility}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>At a glance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">Difficulty:</span> {data.difficulty}
                </p>
                <p>
                  <span className="font-medium text-foreground">Duration:</span>{' '}
                  {formatDurationMinutes(data.durationMinutes)}
                </p>
                <p>
                  <span className="font-medium text-foreground">Objectives:</span> {data.objectives}
                </p>
                <p>
                  <span className="font-medium text-foreground">Prerequisites:</span>{' '}
                  {data.prerequisites}
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
