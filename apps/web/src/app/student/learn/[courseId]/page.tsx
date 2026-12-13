'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useEffect } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';
import { studentNav } from '@/lib/student-nav';

type PlayerOutline = {
  sections: { lessons: { id: string; progress: { completed: boolean } }[] }[];
};

export default function LearnCourseEntryPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = use(params);
  const router = useRouter();
  const { accessToken } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['learning-player', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<PlayerOutline>(`/learning/courses/${courseId}/player`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  useEffect(() => {
    if (!data) return;
    const lessons = data.sections.flatMap((s) => s.lessons);
    const next =
      lessons.find((l) => !l.progress.completed) ?? lessons[0];
    if (next) {
      router.replace(`/student/learn/${courseId}/lessons/${next.id}`);
    }
  }, [data, courseId, router]);

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell title="Opening course" subtitle="Loading your lesson player" nav={studentNav}>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading player…</p>
        ) : error ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">
              You need an active enrollment to open this course.
            </p>
            <Button asChild variant="outline">
              <Link href={`/student/courses/${courseId}`}>Course details</Link>
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Redirecting to your lesson…</p>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}