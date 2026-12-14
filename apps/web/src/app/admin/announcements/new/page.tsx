'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';

type CourseList = { items: { id: string; title: string }[] };

export default function NewAnnouncementPage() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState('organization');
  const [courseId, setCourseId] = useState('');
  const [publishAt, setPublishAt] = useState('');

  const coursesQuery = useQuery({
    queryKey: ['courses-announcements'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseList>('/courses?pageSize=100', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/announcements', {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          title,
          body,
          audience,
          courseId: audience === 'course_students' ? courseId || undefined : undefined,
          publishAt: publishAt ? new Date(publishAt).toISOString() : undefined,
        }),
      }),
    onSuccess: () => router.push('/admin/announcements'),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="New announcement"
        subtitle="Notify learners immediately or schedule a publish time"
        nav={adminNav}
      >
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Compose</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea
              className="min-h-32 w-full rounded-md border bg-background px-3 py-2 text-sm"
              placeholder="Message"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <select
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
            >
              <option value="organization">Whole organization</option>
              <option value="course_students">Course students</option>
              <option value="instructors">Instructors and admins</option>
            </select>
            {audience === 'course_students' && (
              <select
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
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
            )}
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Publish at (optional — leave empty to publish now)
              </label>
              <Input
                type="datetime-local"
                value={publishAt}
                onChange={(e) => setPublishAt(e.target.value)}
              />
            </div>
            <Button
              disabled={!title || !body || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Saving…' : 'Publish'}
            </Button>
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
