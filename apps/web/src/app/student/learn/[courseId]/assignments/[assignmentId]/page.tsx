'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { studentNav } from '@/lib/student-nav';
import { fetchFileDownloadUrl, uploadFile } from '@/lib/uploads';

type StudentAssignment = {
  assignment: {
    id: string;
    title: string;
    instructions: string;
    dueAt: string | null;
    attachments: { fileId: string }[];
  };
  submissions: {
    id: string;
    status: string;
    isLate: boolean;
    submittedAt: string;
    grade: { score: number; feedback: string | null } | null;
  }[];
  canSubmit: boolean;
};

export default function StudentAssignmentPage({
  params,
}: {
  params: Promise<{ courseId: string; assignmentId: string }>;
}) {
  const { courseId, assignmentId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [fileLabel, setFileLabel] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['student-assignment', assignmentId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<StudentAssignment>(`/assignments/${assignmentId}/student`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/assignments/${assignmentId}/submit`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({ fileIds }),
      }),
    onSuccess: () => {
      setFileIds([]);
      setFileLabel('');
      void queryClient.invalidateQueries({ queryKey: ['student-assignment', assignmentId] });
    },
  });

  async function onPickFile(file: File | null) {
    if (!file || !accessToken) return;
    setUploading(true);
    try {
      const uploaded = await uploadFile(accessToken, file);
      setFileIds([uploaded.id]);
      setFileLabel(uploaded.originalName);
    } finally {
      setUploading(false);
    }
  }

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell
        title={data?.assignment.title ?? 'Assignment'}
        subtitle="Upload your work"
        nav={studentNav}
        header={
          <Button variant="outline" asChild>
            <Link href={`/student/learn/${courseId}/activities`}>All activities</Link>
          </Button>
        }
      >
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Instructions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="whitespace-pre-wrap">{data.assignment.instructions}</p>
                {data.assignment.dueAt ? (
                  <p className="text-muted-foreground">Due {formatDate(data.assignment.dueAt)}</p>
                ) : null}
                {data.assignment.attachments.length ? (
                  <ul className="space-y-1 pt-2">
                    {data.assignment.attachments.map((a) => (
                      <li key={a.fileId}>
                        <button
                          type="button"
                          className="text-primary underline-offset-2 hover:underline"
                          onClick={() => {
                            if (!accessToken) return;
                            void fetchFileDownloadUrl(accessToken, a.fileId).then(({ url }) => {
                              window.open(url, '_blank', 'noopener,noreferrer');
                            });
                          }}
                        >
                          Download staff attachment
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Your submissions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {data.submissions.map((s) => (
                  <div key={s.id} className="rounded-md border p-3">
                    <p>
                      {formatDate(s.submittedAt)} · {s.status}
                      {s.isLate ? ' · Late' : ''}
                    </p>
                    {s.grade ? (
                      <p className="text-muted-foreground">
                        Grade: {s.grade.score}% — {s.grade.feedback}
                      </p>
                    ) : null}
                  </div>
                ))}
                {!data.submissions.length ? (
                  <p className="text-muted-foreground">No submissions yet.</p>
                ) : null}
              </CardContent>
            </Card>

            {data.canSubmit ? (
              <Card>
                <CardHeader>
                  <CardTitle>Submit</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <input
                    type="file"
                    onChange={(e) => void onPickFile(e.target.files?.[0] ?? null)}
                  />
                  {uploading ? <p className="text-xs text-muted-foreground">Uploading…</p> : null}
                  {fileLabel ? <p className="text-sm">Attached: {fileLabel}</p> : null}
                  {submitMutation.error instanceof ApiError ? (
                    <p className="text-sm text-destructive">{submitMutation.error.message}</p>
                  ) : null}
                  <Button
                    disabled={!fileIds.length || submitMutation.isPending || uploading}
                    onClick={() => submitMutation.mutate()}
                  >
                    Submit assignment
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <p className="text-sm text-muted-foreground">
                Submission closed for this assignment.
              </p>
            )}
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
