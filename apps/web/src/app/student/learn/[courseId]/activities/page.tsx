'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { use } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { studentNav } from '@/lib/student-nav';

type AssessmentRow = {
  id: string;
  title: string;
  dueAt: string | null;
  maxAttempts: number;
  attempts: { attemptNumber: number; status: string; scorePercent: number | null }[];
};

type AssignmentRow = {
  id: string;
  title: string;
  dueAt: string | null;
  submissions: { status: string; grade: { score: number } | null }[];
};

export default function CourseActivitiesPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = use(params);
  const { accessToken } = useAuth();

  const assessmentsQuery = useQuery({
    queryKey: ['course-assessments', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AssessmentRow[]>(`/learning/courses/${courseId}/assessments`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const assignmentsQuery = useQuery({
    queryKey: ['course-assignments', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AssignmentRow[]>(`/learning/courses/${courseId}/assignments`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell
        title="Quizzes & assignments"
        subtitle="Assessments for this enrolled course"
        nav={studentNav}
        header={
          <Button variant="outline" asChild>
            <Link href={`/student/learn/${courseId}`}>Back to player</Link>
          </Button>
        }
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Quizzes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {assessmentsQuery.data?.map((a) => (
                <Link
                  key={a.id}
                  href={`/student/learn/${courseId}/assessments/${a.id}`}
                  className="block rounded-lg border p-3 hover:bg-muted/40"
                >
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.attempts.length}/{a.maxAttempts} attempts
                    {a.dueAt ? ` · Due ${formatDate(a.dueAt)}` : ''}
                  </p>
                </Link>
              ))}
              {!assessmentsQuery.data?.length ? (
                <p className="text-sm text-muted-foreground">No published quizzes.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Assignments</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {assignmentsQuery.data?.map((a) => (
                <Link
                  key={a.id}
                  href={`/student/learn/${courseId}/assignments/${a.id}`}
                  className="block rounded-lg border p-3 hover:bg-muted/40"
                >
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.submissions[0]?.grade
                      ? `Graded ${a.submissions[0].grade.score}%`
                      : a.submissions.length
                        ? 'Submitted'
                        : 'Not submitted'}
                    {a.dueAt ? ` · Due ${formatDate(a.dueAt)}` : ''}
                  </p>
                </Link>
              ))}
              {!assignmentsQuery.data?.length ? (
                <p className="text-sm text-muted-foreground">No published assignments.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </RequireAuth>
  );
}
