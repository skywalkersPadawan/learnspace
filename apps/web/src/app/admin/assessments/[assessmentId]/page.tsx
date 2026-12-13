'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { ApiError, apiFetch } from '@/lib/api';
import { datetimeLocalToIso, toDatetimeLocalValue } from '@/lib/datetime-local';
import { formatDate } from '@/lib/format';

type Question = {
  id: string;
  type: string;
  prompt: string;
  position: number;
  points: number;
  options: { id: string; label: string; isCorrect: boolean; position: number }[];
};

type AssessmentDetail = {
  id: string;
  title: string;
  instructions: string;
  status: string;
  passingScorePercent: number;
  maxAttempts: number;
  timeLimitSeconds: number | null;
  shuffleQuestions: boolean;
  availableAt: string | null;
  dueAt: string | null;
  course: { id: string; title: string };
  questions: Question[];
};

type AttemptRow = {
  id: string;
  attemptNumber: number;
  status: string;
  scorePercent: number | null;
  passed: boolean | null;
  student: { firstName: string; lastName: string; email: string };
};

export default function AdminAssessmentDetailPage({
  params,
}: {
  params: Promise<{ assessmentId: string }>;
}) {
  const { assessmentId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['assessment', assessmentId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AssessmentDetail>(`/assessments/${assessmentId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const attemptsQuery = useQuery({
    queryKey: ['assessment-attempts', assessmentId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AttemptRow[]>(`/assessments/${assessmentId}/attempts`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const [instructions, setInstructions] = useState('');
  const [passingScorePercent, setPassingScorePercent] = useState(70);
  const [maxAttempts, setMaxAttempts] = useState(2);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [availableAtLocal, setAvailableAtLocal] = useState('');
  const [dueAtLocal, setDueAtLocal] = useState('');

  useEffect(() => {
    if (!data) return;
    setInstructions(data.instructions);
    setPassingScorePercent(data.passingScorePercent);
    setMaxAttempts(data.maxAttempts);
    setTimeLimitMinutes(
      data.timeLimitSeconds ? String(Math.round(data.timeLimitSeconds / 60)) : '',
    );
    setShuffleQuestions(data.shuffleQuestions);
    setAvailableAtLocal(toDatetimeLocalValue(data.availableAt));
    setDueAtLocal(toDatetimeLocalValue(data.dueAt));
  }, [data]);

  const [qType, setQType] = useState('single_choice');
  const [qPrompt, setQPrompt] = useState('');
  const [qPoints, setQPoints] = useState(10);
  const [optA, setOptA] = useState('Option A');
  const [optB, setOptB] = useState('Option B');
  const [optC, setOptC] = useState('Option C');
  const [correctOpt, setCorrectOpt] = useState<'A' | 'B'>('A');
  const [multiCorrect, setMultiCorrect] = useState({ A: true, B: false, C: true });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/assessments/${assessmentId}`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({ status: 'published' }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['assessment', assessmentId] });
    },
  });

  const saveSettingsMutation = useMutation({
    mutationFn: () => {
      const minutes = timeLimitMinutes.trim() ? Number(timeLimitMinutes) : NaN;
      const timeLimitSeconds =
        !Number.isNaN(minutes) && minutes > 0 ? Math.round(minutes * 60) : null;
      return apiFetch(`/assessments/${assessmentId}`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          instructions,
          passingScorePercent,
          maxAttempts,
          shuffleQuestions,
          timeLimitSeconds,
          availableAt: datetimeLocalToIso(availableAtLocal),
          dueAt: datetimeLocalToIso(dueAtLocal),
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['assessment', assessmentId] });
    },
  });

  const addQuestionMutation = useMutation({
    mutationFn: () => {
      const position = data?.questions.length ?? 0;
      let options: { label: string; isCorrect: boolean; position: number }[] | undefined;

      if (qType === 'short_answer') {
        options = undefined;
      } else if (qType === 'true_false') {
        options = [
          { label: 'True', isCorrect: correctOpt === 'A', position: 0 },
          { label: 'False', isCorrect: correctOpt === 'B', position: 1 },
        ];
      } else if (qType === 'multiple_select') {
        options = [
          { label: optA, isCorrect: multiCorrect.A, position: 0 },
          { label: optB, isCorrect: multiCorrect.B, position: 1 },
          { label: optC, isCorrect: multiCorrect.C, position: 2 },
        ];
      } else {
        options = [
          { label: optA, isCorrect: correctOpt === 'A', position: 0 },
          { label: optB, isCorrect: correctOpt === 'B', position: 1 },
        ];
      }

      return apiFetch(`/assessments/${assessmentId}/questions`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          type: qType,
          prompt: qPrompt,
          position,
          points: qPoints,
          options,
        }),
      });
    },
    onSuccess: () => {
      setQPrompt('');
      void queryClient.invalidateQueries({ queryKey: ['assessment', assessmentId] });
    },
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title={data?.title ?? 'Assessment'}
        subtitle={data ? data.course.title : 'Loading…'}
        nav={adminNav}
        header={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/admin/assessments">Back</Link>
            </Button>
            {data?.status !== 'published' ? (
              <Button onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending}>
                Publish
              </Button>
            ) : null}
          </div>
        }
      >
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Settings</CardTitle>
                <CardDescription>
                  {data.status}
                  {data.dueAt ? ` · Due ${formatDate(data.dueAt)}` : ''}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <textarea
                  className="min-h-24 w-full rounded-md border bg-background px-3 py-2"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Pass %</span>
                    <input
                      type="number"
                      className="w-full rounded-md border px-3 py-2"
                      value={passingScorePercent}
                      onChange={(e) => setPassingScorePercent(Number(e.target.value))}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Max attempts</span>
                    <input
                      type="number"
                      className="w-full rounded-md border px-3 py-2"
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(Number(e.target.value))}
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-muted-foreground">Time limit (minutes, empty = none)</span>
                  <input
                    type="number"
                    className="w-full rounded-md border px-3 py-2"
                    value={timeLimitMinutes}
                    onChange={(e) => setTimeLimitMinutes(e.target.value)}
                  />
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                  />
                  Shuffle question order per attempt
                </label>
                <label className="block space-y-1">
                  <span className="text-muted-foreground">Available from</span>
                  <input
                    type="datetime-local"
                    className="w-full rounded-md border px-3 py-2"
                    value={availableAtLocal}
                    onChange={(e) => setAvailableAtLocal(e.target.value)}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-muted-foreground">Due date</span>
                  <input
                    type="datetime-local"
                    className="w-full rounded-md border px-3 py-2"
                    value={dueAtLocal}
                    onChange={(e) => setDueAtLocal(e.target.value)}
                  />
                </label>
                {saveSettingsMutation.error instanceof ApiError ? (
                  <p className="text-destructive">{saveSettingsMutation.error.message}</p>
                ) : null}
                <Button
                  size="sm"
                  onClick={() => saveSettingsMutation.mutate()}
                  disabled={saveSettingsMutation.isPending}
                >
                  Save settings
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Questions ({data.questions.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.questions.map((q) => (
                  <div key={q.id} className="rounded-lg border p-3 text-sm">
                    <p className="font-medium">
                      {q.position + 1}. {q.prompt}
                    </p>
                    <p className="text-muted-foreground capitalize">
                      {q.type.replaceAll('_', ' ')} · {q.points} pts
                    </p>
                    {q.options.length ? (
                      <ul className="mt-2 list-disc pl-5">
                        {q.options.map((o) => (
                          <li
                            key={o.id}
                            className={o.isCorrect ? 'font-semibold text-emerald-700' : ''}
                          >
                            {o.label}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}

                <hr className="border-border" />

                <p className="text-sm font-semibold">Add question</p>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={qType}
                  onChange={(e) => setQType(e.target.value)}
                >
                  <option value="single_choice">Single choice</option>
                  <option value="multiple_select">Multiple select</option>
                  <option value="true_false">True / false</option>
                  <option value="short_answer">Short answer</option>
                </select>
                <textarea
                  className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  placeholder="Prompt"
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                />
                <input
                  type="number"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={qPoints}
                  onChange={(e) => setQPoints(Number(e.target.value))}
                />
                {qType !== 'short_answer' ? (
                  <div className="space-y-2">
                    {(qType === 'single_choice' || qType === 'multiple_select') && (
                      <>
                        <input
                          className="w-full rounded-md border px-3 py-2 text-sm"
                          value={optA}
                          onChange={(e) => setOptA(e.target.value)}
                        />
                        <input
                          className="w-full rounded-md border px-3 py-2 text-sm"
                          value={optB}
                          onChange={(e) => setOptB(e.target.value)}
                        />
                        {qType === 'multiple_select' ? (
                          <input
                            className="w-full rounded-md border px-3 py-2 text-sm"
                            value={optC}
                            onChange={(e) => setOptC(e.target.value)}
                          />
                        ) : null}
                      </>
                    )}
                    {qType === 'multiple_select' ? (
                      <div className="space-y-1 text-xs">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={multiCorrect.A}
                            onChange={(e) =>
                              setMultiCorrect((m) => ({ ...m, A: e.target.checked }))
                            }
                          />
                          Mark option A correct
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={multiCorrect.B}
                            onChange={(e) =>
                              setMultiCorrect((m) => ({ ...m, B: e.target.checked }))
                            }
                          />
                          Mark option B correct
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={multiCorrect.C}
                            onChange={(e) =>
                              setMultiCorrect((m) => ({ ...m, C: e.target.checked }))
                            }
                          />
                          Mark option C correct
                        </label>
                      </div>
                    ) : (
                      <select
                        className="w-full rounded-md border px-3 py-2 text-sm"
                        value={correctOpt}
                        onChange={(e) => setCorrectOpt(e.target.value as 'A' | 'B')}
                      >
                        <option value="A">Correct: first option</option>
                        <option value="B">Correct: second option</option>
                      </select>
                    )}
                  </div>
                ) : null}
                {addQuestionMutation.error instanceof ApiError ? (
                  <p className="text-sm text-destructive">{addQuestionMutation.error.message}</p>
                ) : null}
                <Button
                  size="sm"
                  disabled={!qPrompt || addQuestionMutation.isPending}
                  onClick={() => addQuestionMutation.mutate()}
                >
                  Add question
                </Button>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Student attempts</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {attemptsQuery.data?.map((a) => (
                  <Link
                    key={a.id}
                    href={`/admin/assessments/${assessmentId}/attempts/${a.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm hover:bg-muted/40"
                  >
                    <span>
                      {a.student.firstName} {a.student.lastName} · Attempt {a.attemptNumber}
                    </span>
                    <span className="capitalize text-muted-foreground">
                      {a.status}
                      {a.scorePercent !== null ? ` · ${a.scorePercent}%` : ''}
                      {a.passed === true ? ' · Passed' : a.passed === false ? ' · Not passed' : ''}
                    </span>
                  </Link>
                ))}
                {!attemptsQuery.data?.length ? (
                  <p className="text-sm text-muted-foreground">No attempts recorded yet.</p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
