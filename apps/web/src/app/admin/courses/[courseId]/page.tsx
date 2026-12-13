'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { use } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { CourseForm, type CourseFormValues } from '@/components/courses/course-form';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';

type CourseDetail = {
  id: string;
  title: string;
  description: string;
  categoryId: string | null;
  instructorId: string;
  difficulty: CourseFormValues['difficulty'];
  durationMinutes: number;
  objectives: string;
  prerequisites: string;
  status: CourseFormValues['status'];
  enrollmentOpen: boolean;
  thumbnailFileId: string | null;
};

export default function EditCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const { accessToken } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['course', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseDetail>(`/courses/${courseId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title={data?.title ?? 'Course details'}
        subtitle="Update metadata, publication status, and thumbnail"
        nav={adminNav}
        header={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href={`/admin/courses/${courseId}/builder`}>Open builder</Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link href={`/admin/courses/${courseId}/preview`}>Preview</Link>
            </Button>
          </div>
        }
      >
        <Card>
          <CardHeader>
            <CardTitle>Course settings</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
            {error ? <p className="text-sm text-destructive">Course not found.</p> : null}
            {data ? (
              <CourseForm
                courseId={courseId}
                initial={{
                  title: data.title,
                  description: data.description,
                  categoryId: data.categoryId ?? undefined,
                  instructorId: data.instructorId,
                  difficulty: data.difficulty,
                  durationMinutes: data.durationMinutes,
                  objectives: data.objectives,
                  prerequisites: data.prerequisites,
                  status: data.status,
                  enrollmentOpen: data.enrollmentOpen,
                  thumbnailFileId: data.thumbnailFileId ?? undefined,
                }}
              />
            ) : null}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
