'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { use, useCallback, useEffect, useRef } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { ProgressBar } from '@/components/learning/progress-bar';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';
import { formatPercent } from '@/lib/format';
import { fetchFileDownloadUrl } from '@/lib/uploads';
import { QueryError, QueryLoading } from '@/components/feedback/query-states';
import { studentNav } from '@/lib/student-nav';

type LessonResponse = {
  lesson: {
    id: string;
    title: string;
    description: string;
    type: string;
    body: string | null;
    videoFileId: string | null;
    documentFileId: string | null;
    externalUrl: string | null;
    resources: { id: string; fileId: string; title: string }[];
  };
  course: { id: string; title: string };
  navigation: {
    previous: { id: string; title: string } | null;
    next: { id: string; title: string } | null;
  };
  progress: {
    completed: boolean;
    progressPercent: number;
    lastPositionSeconds: number | null;
  };
};

type PlayerOutline = {
  course: { title: string };
  courseProgress: { percent: number; lessonsCompleted: number; lessonsTotal: number } | null;
  sections: {
    id: string;
    title: string;
    lessons: {
      id: string;
      title: string;
      type: string;
      progress: { completed: boolean; progressPercent: number };
    }[];
  }[];
};

export default function LessonPlayerPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const didSeekVideo = useRef(false);

  const outlineQuery = useQuery({
    queryKey: ['learning-player', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<PlayerOutline>(`/learning/courses/${courseId}/player`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const lessonQuery = useQuery({
    queryKey: ['learning-lesson', lessonId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<LessonResponse>(`/learning/lessons/${lessonId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const videoQuery = useQuery({
    queryKey: ['lesson-video', lessonQuery.data?.lesson.videoFileId],
    enabled: Boolean(accessToken && lessonQuery.data?.lesson.videoFileId),
    queryFn: () => fetchFileDownloadUrl(accessToken!, lessonQuery.data!.lesson.videoFileId!),
  });

  const documentQuery = useQuery({
    queryKey: ['lesson-document', lessonQuery.data?.lesson.documentFileId],
    enabled: Boolean(accessToken && lessonQuery.data?.lesson.documentFileId),
    queryFn: () => fetchFileDownloadUrl(accessToken!, lessonQuery.data!.lesson.documentFileId!),
  });

  const progressMutation = useMutation({
    mutationFn: (body: {
      progressPercent?: number;
      lastPositionSeconds?: number;
      completed?: boolean;
    }) =>
      apiFetch(`/learning/lessons/${lessonId}/progress`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['learning-player', courseId] });
      void queryClient.invalidateQueries({ queryKey: ['learning-lesson', lessonId] });
      void queryClient.invalidateQueries({ queryKey: ['learning-dashboard'] });
    },
  });

  const scheduleSave = useCallback(
    (body: { progressPercent?: number; lastPositionSeconds?: number }) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        progressMutation.mutate(body);
      }, 800);
    },
    [progressMutation],
  );

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  useEffect(() => {
    didSeekVideo.current = false;
  }, [lessonId]);

  const lessonData = lessonQuery.data;

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell
        title={lessonData?.lesson.title ?? 'Lesson'}
        subtitle={lessonData?.course.title ?? 'Course player'}
        nav={studentNav}
        header={
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/student/learn/${courseId}/activities`}>Quizzes & assignments</Link>
            </Button>
            {outlineQuery.data?.courseProgress ? (
              <div className="w-full max-w-xs space-y-1">
                <ProgressBar value={outlineQuery.data.courseProgress.percent} />
                <p className="text-xs text-muted-foreground">
                  {outlineQuery.data.courseProgress.lessonsCompleted} /{' '}
                  {outlineQuery.data.courseProgress.lessonsTotal} lessons ·{' '}
                  {formatPercent(outlineQuery.data.courseProgress.percent)}
                </p>
              </div>
            ) : null}
          </div>
        }
      >
        {lessonQuery.isError ? (
          <QueryError
            message="Could not load this lesson."
            onRetry={() => void lessonQuery.refetch()}
          />
        ) : null}

        {lessonQuery.isLoading || !lessonData ? (
          <QueryLoading label="Loading lesson" />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,280px)_1fr] lg:gap-6">
            <Card className="order-2 h-fit lg:order-1 lg:sticky lg:top-6">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Course content</CardTitle>
              </CardHeader>
              <CardContent className="max-h-48 space-y-4 overflow-y-auto text-sm lg:max-h-[70vh]">
                {outlineQuery.isLoading ? (
                  <p className="text-muted-foreground">Loading outline…</p>
                ) : null}
                {outlineQuery.isError ? (
                  <p className="text-destructive">Could not load course outline.</p>
                ) : null}
                {outlineQuery.data?.sections.map((section) => (
                  <div key={section.id}>
                    <p className="mb-2 font-medium text-muted-foreground">{section.title}</p>
                    <ul className="space-y-1">
                      {section.lessons.map((item) => {
                        const active = item.id === lessonId;
                        return (
                          <li key={item.id}>
                            <Link
                              href={`/student/learn/${courseId}/lessons/${item.id}`}
                              className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${
                                active ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-muted'
                              }`}
                            >
                              {item.progress.completed ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                              ) : (
                                <span className="h-4 w-4 shrink-0 rounded-full border" />
                              )}
                              <span className="line-clamp-2">{item.title}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="order-1 space-y-6 lg:order-2">
              <div>
                <h2 className="text-xl font-semibold sm:text-2xl">{lessonData.lesson.title}</h2>
                <p className="mt-2 text-muted-foreground">{lessonData.lesson.description}</p>
              </div>

              <Card>
                <CardContent className="pt-6">
                  {lessonData.lesson.type === 'text' && lessonData.lesson.body ? (
                    <div className="prose prose-sm max-w-none dark:prose-invert whitespace-pre-wrap">
                      {lessonData.lesson.body}
                    </div>
                  ) : null}
                  {lessonData.lesson.type === 'video' && lessonData.lesson.videoFileId ? (
                    videoQuery.data ? (
                      <video
                        ref={videoRef}
                        className="aspect-video w-full rounded-lg bg-black"
                        controls
                        src={videoQuery.data.url}
                        onLoadedMetadata={() => {
                          const el = videoRef.current;
                          const start = lessonData.progress.lastPositionSeconds;
                          if (!el || didSeekVideo.current || start == null || start <= 0) return;
                          if (el.duration && start >= el.duration) return;
                          didSeekVideo.current = true;
                          el.currentTime = start;
                        }}
                        onTimeUpdate={(e) => {
                          const el = e.currentTarget;
                          if (!el.duration) return;
                          const pct = Math.round((el.currentTime / el.duration) * 100);
                          scheduleSave({
                            progressPercent: Math.min(99, pct),
                            lastPositionSeconds: Math.floor(el.currentTime),
                          });
                        }}
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">Loading video…</p>
                    )
                  ) : null}
                  {lessonData.lesson.type === 'document' && lessonData.lesson.documentFileId ? (
                    documentQuery.data ? (
                      <a
                        href={documentQuery.data.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline"
                      >
                        Download {documentQuery.data.originalName}
                      </a>
                    ) : (
                      <p className="text-sm text-muted-foreground">Loading document…</p>
                    )
                  ) : null}
                  {lessonData.lesson.type === 'external' && lessonData.lesson.externalUrl ? (
                    <Button asChild variant="outline">
                      <a href={lessonData.lesson.externalUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="mr-2 h-4 w-4" />
                        Open external resource
                      </a>
                    </Button>
                  ) : null}
                </CardContent>
              </Card>

              {lessonData.lesson.resources.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Downloads</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {lessonData.lesson.resources.map((resource) => (
                      <ResourceLink
                        key={resource.id}
                        accessToken={accessToken!}
                        fileId={resource.fileId}
                        title={resource.title}
                      />
                    ))}
                  </CardContent>
                </Card>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div className="flex gap-2">
                  {lessonData.navigation.previous ? (
                    <Button variant="outline" size="sm" asChild>
                      <Link
                        href={`/student/learn/${courseId}/lessons/${lessonData.navigation.previous.id}`}
                      >
                        <ChevronLeft className="mr-1 h-4 w-4" />
                        Previous
                      </Link>
                    </Button>
                  ) : null}
                  {lessonData.navigation.next ? (
                    <Button variant="outline" size="sm" asChild>
                      <Link
                        href={`/student/learn/${courseId}/lessons/${lessonData.navigation.next.id}`}
                      >
                        Next
                        <ChevronRight className="ml-1 h-4 w-4" />
                      </Link>
                    </Button>
                  ) : null}
                </div>
                <Button
                  disabled={lessonData.progress.completed || progressMutation.isPending}
                  onClick={() => progressMutation.mutate({ completed: true, progressPercent: 100 })}
                >
                  {lessonData.progress.completed ? 'Completed' : 'Mark complete'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}

function ResourceLink({
  accessToken,
  fileId,
  title,
}: {
  accessToken: string;
  fileId: string;
  title: string;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['resource', fileId],
    queryFn: () => fetchFileDownloadUrl(accessToken, fileId),
  });
  if (isLoading) return <p className="text-muted-foreground">{title}…</p>;
  if (!data) return null;
  return (
    <a href={data.url} target="_blank" rel="noreferrer" className="block text-primary underline">
      {title}
    </a>
  );
}
