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

type ReviewAttempt = {
  id: string;
  status: string;
  scorePercent: number | null;
  passed: boolean | null;
  student: { firstName: string; lastName: string; email: string };
  assessment: { title: string; passingScorePercent: number };
  answers: {
    questionId: string;
    question: { prompt: string; type: string; points: number };
    textAnswer: string | null;
    pointsAwarded: number | null;
    feedback: string | null;
  }[];
};

export default function GradeAssessmentAttemptPage({
  params,
}: {
  params: Promise<{ assessmentId: string; attemptId: string }>;
}) {
  const { assessmentId, attemptId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [points, setPoints] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['attempt-review', attemptId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<ReviewAttempt>(`/assessments/attempts/${attemptId}/review`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const gradeMutation = useMutation({
    mutationFn: (questionId: string) => {
      const q = data?.answers.find((a) => a.questionId === questionId);
      const max = q?.question.points ?? 0;
      const awarded = points[questionId] ?? 0;
      return apiFetch(`/assessments/attempts/${attemptId}/grade`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          questionId,
          pointsAwarded: Math.min(awarded, max),
          isCorrect: awarded >= max,
          feedback: feedback[questionId] || undefined,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['attempt-review', attemptId] });
    },
  });

  const shortAnswers = data?.answers.filter((a) => a.question.type === 'short_answer') ?? [];

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="Grade attempt"
        subtitle={data?.assessment.title ?? 'Assessment attempt'}
        nav={adminNav}
        header={
          <Button variant="outline" asChild>
            <Link href={`/admin/assessments/${assessmentId}`}>Back to assessment</Link>
          </Button>
        }
      >
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>
                  {data.student.firstName} {data.student.lastName}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Status: {data.status}
                {data.scorePercent !== null ? ` · Score ${data.scorePercent}%` : ''}
                {data.passed !== null ? (data.passed ? ' · Passed' : ' · Not passed') : ''}
              </CardContent>
            </Card>

            {shortAnswers.map((a) => (
              <Card key={a.questionId}>
                <CardHeader>
                  <CardTitle className="text-base">{a.question.prompt}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="rounded-md bg-muted/50 p-3 text-sm">
                    {a.textAnswer ?? '(No answer)'}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <input
                      type="number"
                      className="w-28 rounded-md border px-3 py-2 text-sm"
                      placeholder={`/ ${a.question.points}`}
                      value={points[a.questionId] ?? a.pointsAwarded ?? ''}
                      onChange={(e) =>
                        setPoints((prev) => ({ ...prev, [a.questionId]: Number(e.target.value) }))
                      }
                    />
                    <input
                      className="min-w-[200px] flex-1 rounded-md border px-3 py-2 text-sm"
                      placeholder="Feedback"
                      value={feedback[a.questionId] ?? a.feedback ?? ''}
                      onChange={(e) =>
                        setFeedback((prev) => ({ ...prev, [a.questionId]: e.target.value }))
                      }
                    />
                    <Button size="sm" onClick={() => gradeMutation.mutate(a.questionId)}>
                      Save grade
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}

            {!shortAnswers.length ? (
              <p className="text-sm text-muted-foreground">
                No short-answer items on this attempt.
              </p>
            ) : null}

            {gradeMutation.error instanceof ApiError ? (
              <p className="text-sm text-destructive">{gradeMutation.error.message}</p>
            ) : null}
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
