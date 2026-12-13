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
import { datetimeLocalToIso } from '@/lib/datetime-local';

export default function NewAssignmentPage() {
  const { accessToken } = useAuth();
  const router = useRouter();
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [maxSubmissions, setMaxSubmissions] = useState(1);
  const [allowResubmit, setAllowResubmit] = useState(false);
  const [dueAtLocal, setDueAtLocal] = useState('');

  const coursesQuery = useQuery({
    queryKey: ['courses-new-assignment'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<{ items: { id: string; title: string }[] }>('/courses?pageSize=100', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>('/assignments', {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          courseId,
          title,
          instructions,
          maxSubmissions,
          allowResubmit,
          dueAt: datetimeLocalToIso(dueAtLocal),
          status: 'draft',
        }),
      }),
    onSuccess: (data) => router.push(`/admin/assignments/${data.id}`),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="New assignment"
        subtitle="Create an assignment and publish when ready"
        nav={adminNav}
        header={
          <Button variant="outline" asChild>
            <Link href="/admin/assignments">Back</Link>
          </Button>
        }
      >
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="max-w-xl space-y-4">
            <select
              className="w-full rounded-md border px-3 py-2 text-sm"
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
            <input
              className="w-full rounded-md border px-3 py-2 text-sm"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <textarea
              className="min-h-24 w-full rounded-md border px-3 py-2 text-sm"
              placeholder="Instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
            <input
              type="number"
              className="w-full rounded-md border px-3 py-2 text-sm"
              value={maxSubmissions}
              onChange={(e) => setMaxSubmissions(Number(e.target.value))}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={allowResubmit}
                onChange={(e) => setAllowResubmit(e.target.checked)}
              />
              Allow resubmission (up to max submissions)
            </label>
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground">Due date</span>
              <input
                type="datetime-local"
                className="w-full rounded-md border px-3 py-2"
                value={dueAtLocal}
                onChange={(e) => setDueAtLocal(e.target.value)}
              />
            </label>
            {createMutation.error instanceof ApiError ? (
              <p className="text-sm text-destructive">{createMutation.error.message}</p>
            ) : null}
            <Button
              disabled={!courseId || !title || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Create
            </Button>
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
