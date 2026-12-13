'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';

type SubmissionDetail = {
  id: string;
  status: string;
  isLate: boolean;
  submittedAt: string;
  student: { firstName: string; lastName: string; email: string };
  assignment: { title: string };
  files: { fileId: string }[];
  grade: { score: number; feedback: string | null } | null;
};

export default function GradeAssignmentSubmissionPage({
  params,
}: {
  params: Promise<{ assignmentId: string; submissionId: string }>;
}) {
  const { assignmentId, submissionId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [score, setScore] = useState(85);
  const [feedback, setFeedback] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['submission', submissionId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<SubmissionDetail>(`/assignments/submissions/${submissionId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const gradeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/assignments/submissions/${submissionId}/grade`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({ score, feedback: feedback || undefined }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['submission', submissionId] });
    },
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="Grade submission"
        subtitle={data?.assignment.title ?? 'Assignment submission'}
        nav={adminNav}
        header={
          <Button variant="outline" asChild>
            <Link href={`/admin/assignments/${assignmentId}`}>Back</Link>
          </Button>
        }
      >
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>
                {data.student.firstName} {data.student.lastName}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-muted-foreground">
                Submitted {formatDate(data.submittedAt)}
                {data.isLate ? ' · Late' : ''} · {data.files.length} file(s)
              </p>
              {data.grade ? (
                <p>
                  Current grade: {data.grade.score}% — {data.grade.feedback}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <input
                  type="number"
                  className="w-28 rounded-md border px-3 py-2"
                  value={score}
                  onChange={(e) => setScore(Number(e.target.value))}
                />
                <input
                  className="min-w-[200px] flex-1 rounded-md border px-3 py-2"
                  placeholder="Feedback"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                />
                <Button onClick={() => gradeMutation.mutate()}>Save grade</Button>
              </div>
              {gradeMutation.error instanceof ApiError ? (
                <p className="text-destructive">{gradeMutation.error.message}</p>
              ) : null}
            </CardContent>
          </Card>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
