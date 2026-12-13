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
import { ApiError, apiFetch } from '@/lib/api';
import { formatDurationMinutes, formatPercent } from '@/lib/format';
import { studentNav } from '@/lib/student-nav';

type CourseDetails = {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  durationMinutes: number;
  objectives: string;
  prerequisites: string;
  enrollmentOpen: boolean;
  sections: { id: string; title: string; lessons: { id: string; title: string; type: string }[] }[];
  enrollment: {
    id: string;
    status: string;
    progress: { percent: number } | null;
  } | null;
};

export default function StudentCourseDetailsPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['learning-course', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseDetails>(`/learning/courses/${courseId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const enrollMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/learning/courses/${courseId}/enroll`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['learning-course', courseId] });
      void queryClient.invalidateQueries({ queryKey: ['learning-dashboard'] });
    },
  });

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell
        title={data?.title ?? 'Course'}
        subtitle="Course overview and syllabus"
        nav={studentNav}
        header={
          <Button variant="outline" asChild>
            <Link href="/student/browse">Back to browse</Link>
          </Button>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Course not found or not published.</p>
        ) : data ? (
          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">{data.title}</CardTitle>
                <CardDescription>{data.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-8">
                {data.sections.map((section) => (
                  <div key={section.id}>
                    <h3 className="text-lg font-semibold">{section.title}</h3>
                    <ul className="mt-3 space-y-2">
                      {section.lessons.map((lesson) => (
                        <li key={lesson.id} className="rounded-lg border px-4 py-3 text-sm">
                          <span className="font-medium">{lesson.title}</span>
                          <span className="ml-2 capitalize text-muted-foreground">
                            {lesson.type}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Enroll</CardTitle>
                <CardDescription>
                  {data.difficulty} · {formatDurationMinutes(data.durationMinutes)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.enrollment?.progress ? (
                  <div className="space-y-1">
                    <ProgressBar value={data.enrollment.progress.percent} />
                    <p className="text-xs text-muted-foreground">
                      {formatPercent(data.enrollment.progress.percent)} complete
                    </p>
                  </div>
                ) : null}
                {data.enrollment ? (
                  <Button asChild className="w-full">
                    <Link href={`/student/learn/${data.id}`}>Open course player</Link>
                  </Button>
                ) : data.enrollmentOpen ? (
                  <>
                    <Button
                      className="w-full"
                      disabled={enrollMutation.isPending}
                      onClick={() => enrollMutation.mutate()}
                    >
                      Enroll now
                    </Button>
                    {enrollMutation.isError && enrollMutation.error instanceof ApiError ? (
                      <p className="text-xs text-destructive">{enrollMutation.error.message}</p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Self-enrollment is closed. Ask an administrator to enroll you.
                  </p>
                )}
                <div className="text-sm">
                  <p className="font-medium">Objectives</p>
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                    {data.objectives}
                  </p>
                </div>
                <div className="text-sm">
                  <p className="font-medium">Prerequisites</p>
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                    {data.prerequisites}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </DashboardShell>
    </RequireAuth>
  );
}
