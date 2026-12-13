'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useEffect, useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api';
import { studentNav } from '@/lib/student-nav';

type StudentAssessment = {
  assessment: {
    id: string;
    title: string;
    instructions: string;
    maxAttempts: number;
    passingScorePercent: number;
  };
  attempts: {
    id: string;
    attemptNumber: number;
    status: string;
    scorePercent: number | null;
    passed: boolean | null;
  }[];
  inProgressAttemptId: string | null;
  canStartNew: boolean;
  attemptsRemaining: number;
};

type TakeView = {
  attemptId: string;
  startedAt: string;
  title: string;
  instructions: string;
  timeLimitSeconds: number | null;
  questions: {
    id: string;
    type: string;
    prompt: string;
    points: number;
    options: { id: string; label: string }[];
  }[];
};

type ResultView = {
  status: string;
  scorePercent: number | null;
  passed: boolean | null;
  passingScorePercent: number;
  answers: {
    questionId: string;
    prompt: string;
    isCorrect: boolean | null;
    pointsAwarded: number | null;
  }[];
};

export default function StudentQuizPage({
  params,
}: {
  params: Promise<{ courseId: string; assessmentId: string }>;
}) {
  const { courseId, assessmentId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [takeData, setTakeData] = useState<TakeView | null>(null);
  const [result, setResult] = useState<ResultView | null>(null);
  const [answers, setAnswers] = useState<Record<string, { optionIds?: string[]; text?: string }>>(
    {},
  );

  const overviewQuery = useQuery({
    queryKey: ['student-assessment', assessmentId],
    enabled: Boolean(accessToken) && !takeData && !result,
    queryFn: () =>
      apiFetch<StudentAssessment>(`/assessments/${assessmentId}/student`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const startMutation = useMutation({
    mutationFn: () =>
      apiFetch<TakeView>(`/assessments/${assessmentId}/attempts`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
      }),
    onSuccess: (data) => {
      setTakeData(data);
      setResult(null);
    },
  });

  const resumeMutation = useMutation({
    mutationFn: (attemptId: string) =>
      apiFetch<TakeView | ResultView>(`/assessments/attempts/${attemptId}`, {
        accessToken: accessToken ?? undefined,
      }),
    onSuccess: (data) => {
      if ('questions' in data) {
        setTakeData(data as TakeView);
      } else {
        setResult(data as ResultView);
      }
    },
  });

  const submitMutation = useMutation({
    mutationFn: () => {
      if (!takeData) throw new Error('No active attempt');
      const payload = takeData.questions.map((q) => {
        const saved = answers[q.id];
        if (q.type === 'short_answer') {
          return { questionId: q.id, textAnswer: saved?.text ?? '' };
        }
        return { questionId: q.id, selectedOptionIds: saved?.optionIds ?? [] };
      });
      return apiFetch<ResultView>(`/assessments/attempts/${takeData.attemptId}/submit`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({ answers: payload }),
      });
    },
    onSuccess: (data) => {
      setTakeData(null);
      setResult(data);
      setAnswers({});
      void queryClient.invalidateQueries({ queryKey: ['student-assessment', assessmentId] });
    },
  });

  const headerTitle = useMemo(
    () => takeData?.title ?? overviewQuery.data?.assessment.title ?? 'Quiz',
    [takeData, overviewQuery.data],
  );

  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!takeData?.timeLimitSeconds || !takeData.startedAt) {
      setSecondsLeft(null);
      return;
    }
    const end = new Date(takeData.startedAt).getTime() + takeData.timeLimitSeconds * 1000;
    const tick = () => setSecondsLeft(Math.max(0, Math.floor((end - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [takeData]);

  function toggleOption(questionId: string, optionId: string, type: string) {
    setAnswers((prev) => {
      const current = prev[questionId]?.optionIds ?? [];
      if (type === 'multiple_select') {
        const next = current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId];
        return { ...prev, [questionId]: { optionIds: next } };
      }
      return { ...prev, [questionId]: { optionIds: [optionId] } };
    });
  }

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell
        title={headerTitle}
        subtitle="Course quiz"
        nav={studentNav}
        header={
          <Button variant="outline" asChild>
            <Link href={`/student/learn/${courseId}/activities`}>All activities</Link>
          </Button>
        }
      >
        {result ? (
          <Card>
            <CardHeader>
              <CardTitle>Results</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>
                Status: {result.status}
                {result.scorePercent !== null ? ` · Score ${result.scorePercent}%` : ''}
                {result.passed === true
                  ? ' · Passed'
                  : result.passed === false
                    ? ' · Not passed'
                    : ''}
                {result.scorePercent === null ? ' · Awaiting short-answer grading' : ''}
              </p>
              <ul className="space-y-2">
                {result.answers.map((a) => (
                  <li key={a.questionId} className="rounded-md border p-3">
                    <p className="font-medium">{a.prompt}</p>
                    <p className="text-muted-foreground">
                      {a.pointsAwarded !== null ? `${a.pointsAwarded} pts` : 'Pending review'}
                      {a.isCorrect === true
                        ? ' · Correct'
                        : a.isCorrect === false
                          ? ' · Incorrect'
                          : ''}
                    </p>
                  </li>
                ))}
              </ul>
              <Button variant="outline" onClick={() => setResult(null)}>
                Back to overview
              </Button>
            </CardContent>
          </Card>
        ) : takeData ? (
          <div className="space-y-4">
            {secondsLeft !== null ? (
              <p
                className={`text-sm font-medium ${secondsLeft < 60 ? 'text-destructive' : 'text-muted-foreground'}`}
              >
                Time remaining: {Math.floor(secondsLeft / 60)}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">
              {takeData.instructions}
            </p>
            {takeData.questions.map((q, index) => (
              <Card key={q.id}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {index + 1}. {q.prompt}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {q.type === 'short_answer' ? (
                    <textarea
                      className="min-h-24 w-full rounded-md border px-3 py-2 text-sm"
                      value={answers[q.id]?.text ?? ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: { text: e.target.value } }))
                      }
                    />
                  ) : (
                    q.options.map((opt) => {
                      const selected = answers[q.id]?.optionIds?.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${selected ? 'border-primary bg-primary/5' : ''}`}
                        >
                          <input
                            type={q.type === 'multiple_select' ? 'checkbox' : 'radio'}
                            name={q.id}
                            checked={Boolean(selected)}
                            onChange={() => toggleOption(q.id, opt.id, q.type)}
                          />
                          {opt.label}
                        </label>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            ))}
            {submitMutation.error instanceof ApiError ? (
              <p className="text-sm text-destructive">{submitMutation.error.message}</p>
            ) : null}
            <Button onClick={() => submitMutation.mutate()} disabled={submitMutation.isPending}>
              Submit attempt
            </Button>
          </div>
        ) : overviewQuery.data ? (
          <Card>
            <CardHeader>
              <CardTitle>{overviewQuery.data.assessment.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="whitespace-pre-wrap">{overviewQuery.data.assessment.instructions}</p>
              <p className="text-muted-foreground">
                Pass score: {overviewQuery.data.assessment.passingScorePercent}% · Attempts
                remaining: {overviewQuery.data.attemptsRemaining}
              </p>
              <ul className="space-y-1">
                {overviewQuery.data.attempts.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <span>
                      Attempt {a.attemptNumber} — {a.status}
                      {a.scorePercent !== null ? ` (${a.scorePercent}%)` : ''}
                    </span>
                    {a.status !== 'in_progress' ? (
                      <Button size="sm" variant="ghost" onClick={() => resumeMutation.mutate(a.id)}>
                        View
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => resumeMutation.mutate(a.id)}>
                        Resume
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {startMutation.error instanceof ApiError ? (
                <p className="text-destructive">{startMutation.error.message}</p>
              ) : null}
              {overviewQuery.data.inProgressAttemptId ? (
                <Button
                  onClick={() => resumeMutation.mutate(overviewQuery.data.inProgressAttemptId!)}
                >
                  Resume in-progress attempt
                </Button>
              ) : overviewQuery.data.canStartNew ? (
                <Button onClick={() => startMutation.mutate()} disabled={startMutation.isPending}>
                  Start new attempt
                </Button>
              ) : (
                <p className="text-muted-foreground">No attempts remaining.</p>
              )}
            </CardContent>
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">Loading quiz…</p>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
