'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { ApiError, apiFetch } from '@/lib/api';
import { datetimeLocalToIso, toDatetimeLocalValue } from '@/lib/datetime-local';
import { formatDate } from '@/lib/format';
import { uploadFile } from '@/lib/uploads';

type AssignmentDetail = {
  id: string;
  title: string;
  instructions: string;
  status: string;
  dueAt: string | null;
  maxSubmissions: number;
  allowResubmit: boolean;
  attachments: { fileId: string }[];
  course: { title: string };
};

type SubmissionRow = {
  id: string;
  status: string;
  isLate: boolean;
  submittedAt: string;
  student: { firstName: string; lastName: string };
  grade: { score: number } | null;
};

export default function AdminAssignmentDetailPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [instructions, setInstructions] = useState('');
  const [maxSubmissions, setMaxSubmissions] = useState(1);
  const [allowResubmit, setAllowResubmit] = useState(false);
  const [dueAtLocal, setDueAtLocal] = useState('');
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const { data } = useQuery({
    queryKey: ['assignment', assignmentId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AssignmentDetail>(`/assignments/${assignmentId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  useEffect(() => {
    if (!data) return;
    setInstructions(data.instructions);
    setMaxSubmissions(data.maxSubmissions);
    setAllowResubmit(data.allowResubmit);
    setDueAtLocal(toDatetimeLocalValue(data.dueAt));
    setAttachmentIds(data.attachments.map((a) => a.fileId));
  }, [data]);

  const submissionsQuery = useQuery({
    queryKey: ['assignment-submissions', assignmentId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<SubmissionRow[]>(`/assignments/${assignmentId}/submissions`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/assignments/${assignmentId}`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({ status: 'published' }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['assignment', assignmentId] }),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/assignments/${assignmentId}`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          instructions,
          maxSubmissions,
          allowResubmit,
          dueAt: datetimeLocalToIso(dueAtLocal),
          attachmentFileIds: attachmentIds,
        }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['assignment', assignmentId] }),
  });

  async function onStaffFile(file: File | null) {
    if (!file || !accessToken) return;
    setUploading(true);
    try {
      const uploaded = await uploadFile(accessToken, file);
      setAttachmentIds((ids) => [...ids, uploaded.id]);
    } finally {
      setUploading(false);
    }
  }

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title={data?.title ?? 'Assignment'}
        subtitle={data?.course.title ?? 'Course assignment'}
        nav={adminNav}
        header={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/admin/assignments">Back</Link>
            </Button>
            {data?.status !== 'published' ? (
              <Button onClick={() => publishMutation.mutate()}>Publish</Button>
            ) : null}
          </div>
        }
      >
        {data ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Instructions & settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <textarea
                  className="min-h-24 w-full rounded-md border px-3 py-2"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Max submissions</span>
                    <input
                      type="number"
                      className="w-full rounded-md border px-3 py-2"
                      value={maxSubmissions}
                      onChange={(e) => setMaxSubmissions(Number(e.target.value))}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Due date</span>
                    <input
                      type="datetime-local"
                      className="w-full rounded-md border px-3 py-2"
                      value={dueAtLocal}
                      onChange={(e) => setDueAtLocal(e.target.value)}
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowResubmit}
                    onChange={(e) => setAllowResubmit(e.target.checked)}
                  />
                  Allow resubmission
                </label>
                <p className="text-muted-foreground">
                  {data.status}
                  {data.dueAt ? ` · Currently due ${formatDate(data.dueAt)}` : ''}
                </p>
                <div className="space-y-2">
                  <p className="font-medium">Staff attachments ({attachmentIds.length})</p>
                  <input
                    type="file"
                    onChange={(e) => void onStaffFile(e.target.files?.[0] ?? null)}
                  />
                  {uploading ? <p className="text-xs text-muted-foreground">Uploading…</p> : null}
                </div>
                {saveMutation.error instanceof ApiError ? (
                  <p className="text-destructive">{saveMutation.error.message}</p>
                ) : null}
                <Button
                  size="sm"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  Save settings
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Submissions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {submissionsQuery.data?.map((s) => (
                  <Link
                    key={s.id}
                    href={`/admin/assignments/${assignmentId}/submissions/${s.id}`}
                    className="flex justify-between rounded-lg border p-3 text-sm hover:bg-muted/40"
                  >
                    <span>
                      {s.student.firstName} {s.student.lastName}
                    </span>
                    <span className="text-muted-foreground">
                      {s.status}
                      {s.isLate ? ' · Late' : ''}
                      {s.grade ? ` · ${s.grade.score}%` : ''}
                    </span>
                  </Link>
                ))}
                {!submissionsQuery.data?.length ? (
                  <p className="text-sm text-muted-foreground">No submissions yet.</p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Loading…</p>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
