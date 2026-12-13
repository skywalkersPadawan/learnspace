'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { ApiError, apiFetch } from '@/lib/api';

type CourseList = { items: { id: string; title: string }[] };

export default function NewAssessmentPage() {
  const { accessToken } = useAuth();
  const router = useRouter();
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [passingScorePercent, setPassingScorePercent] = useState(70);
  const [maxAttempts, setMaxAttempts] = useState(2);

  const coursesQuery = useQuery({
    queryKey: ['courses-new-assessment'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseList>('/courses?pageSize=100', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>('/assessments', {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          courseId,
          title,
          instructions,
          passingScorePercent,
          maxAttempts,
          status: 'draft',
        }),
      }),
    onSuccess: (data) => {
      router.push(`/admin/assessments/${data.id}`);
    },
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="New assessment"
        subtitle="Create a quiz shell, then add questions"
        nav={adminNav}
        header={
          <Button variant="outline" asChild>
            <Link href="/admin/assessments">Back</Link>
          </Button>
        }
      >
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 max-w-xl">
            <label className="block space-y-1 text-sm">
              <span>Course</span>
              <select
                className="w-full rounded-md border bg-background px-3 py-2"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value="">Select course</option>
                {coursesQuery.data?.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span>Title</span>
              <input
                className="w-full rounded-md border bg-background px-3 py-2"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span>Instructions</span>
              <textarea
                className="min-h-24 w-full rounded-md border bg-background px-3 py-2"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block space-y-1 text-sm">
                <span>Passing score %</span>
                <input
                  type="number"
                  className="w-full rounded-md border bg-background px-3 py-2"
                  value={passingScorePercent}
                  onChange={(e) => setPassingScorePercent(Number(e.target.value))}
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span>Max attempts</span>
                <input
                  type="number"
                  className="w-full rounded-md border bg-background px-3 py-2"
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Number(e.target.value))}
                />
              </label>
            </div>
            {createMutation.error instanceof ApiError ? (
              <p className="text-sm text-destructive">{createMutation.error.message}</p>
            ) : null}
            <Button
              disabled={!courseId || !title || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Create assessment
            </Button>
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
