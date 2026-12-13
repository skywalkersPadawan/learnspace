'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { use, useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { uploadFile } from '@/lib/uploads';

type Lesson = {
  id: string;
  sectionId: string;
  title: string;
  description: string;
  type: 'video' | 'text' | 'document' | 'external';
  body: string | null;
  externalUrl: string | null;
  videoFileId: string | null;
  documentFileId: string | null;
  visibility: 'visible' | 'hidden';
  position: number;
};

type Section = { id: string; title: string; position: number; lessons: Lesson[] };

type CourseStructure = {
  id: string;
  title: string;
  sections: Section[];
};

type Selection =
  | { kind: 'section'; sectionId: string }
  | { kind: 'lesson'; lessonId: string; sectionId: string }
  | null;

export default function CourseBuilderPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [selection, setSelection] = useState<Selection>(null);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['course', courseId],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseStructure>(`/courses/${courseId}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const selectedLesson = useMemo(() => {
    if (!data || !selection || selection.kind !== 'lesson') return null;
    return (
      data.sections.flatMap((s) => s.lessons).find((lesson) => lesson.id === selection.lessonId) ??
      null
    );
  }, [data, selection]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['course', courseId] });

  const createSection = useMutation({
    mutationFn: async (title: string) => {
      if (!accessToken) throw new Error('Not authenticated');
      return apiFetch(`/courses/${courseId}/sections`, {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ title }),
      });
    },
    onSuccess: () => {
      setNewSectionTitle('');
      invalidate();
    },
  });

  const createLesson = useMutation({
    mutationFn: async (sectionId: string) => {
      if (!accessToken) throw new Error('Not authenticated');
      return apiFetch(`/sections/${sectionId}/lessons`, {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          title: 'New lesson',
          description: 'Describe what learners will accomplish in this lesson.',
          type: 'text',
          body: '',
        }),
      });
    },
    onSuccess: invalidate,
  });

  const updateLesson = useMutation({
    mutationFn: async (lesson: Lesson) => {
      if (!accessToken) throw new Error('Not authenticated');
      return apiFetch(`/lessons/${lesson.id}`, {
        method: 'PATCH',
        accessToken,
        body: JSON.stringify({
          title: lesson.title,
          description: lesson.description,
          type: lesson.type,
          body: lesson.body,
          externalUrl: lesson.externalUrl,
          visibility: lesson.visibility,
          videoFileId: lesson.videoFileId,
          documentFileId: lesson.documentFileId,
        }),
      });
    },
    onSuccess: () => {
      setMessage('Lesson saved');
      invalidate();
    },
  });

  const deleteLesson = useMutation({
    mutationFn: async (lessonId: string) => {
      if (!accessToken) throw new Error('Not authenticated');
      return apiFetch(`/lessons/${lessonId}`, { method: 'DELETE', accessToken });
    },
    onSuccess: () => {
      setSelection(null);
      invalidate();
    },
  });

  async function moveSection(sectionId: string, direction: -1 | 1) {
    if (!data || !accessToken) return;
    const ids = data.sections.map((s) => s.id);
    const index = ids.indexOf(sectionId);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await apiFetch(`/courses/${courseId}/sections/reorder`, {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ sectionIds: ids }),
    });
    invalidate();
  }

  async function moveLesson(section: Section, lesson: Lesson, direction: -1 | 1) {
    if (!data || !accessToken) return;
    const ordered = [...section.lessons].sort((a, b) => a.position - b.position);
    const index = ordered.findIndex((l) => l.id === lesson.id);
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];

    const payload = data.sections.flatMap((s) => {
      const lessons =
        s.id === section.id ? ordered : [...s.lessons].sort((a, b) => a.position - b.position);
      return lessons.map((item, position) => ({
        id: item.id,
        sectionId: s.id,
        position,
      }));
    });

    await apiFetch(`/courses/${courseId}/lessons/reorder`, {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ lessons: payload }),
    });
    invalidate();
  }

  async function attachFile(lesson: Lesson, kind: 'video' | 'document', file: File) {
    if (!accessToken) return;
    const uploaded = await uploadFile(accessToken, file);
    const next = {
      ...lesson,
      videoFileId: kind === 'video' ? uploaded.id : lesson.videoFileId,
      documentFileId: kind === 'document' ? uploaded.id : lesson.documentFileId,
    };
    updateLesson.mutate(next);
  }

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title={data?.title ?? 'Course builder'}
        subtitle="Structure sections, lessons, uploads, and visibility"
        nav={adminNav}
        header={
          <Button variant="outline" asChild>
            <Link href={`/admin/courses/${courseId}/preview`}>Preview outline</Link>
          </Button>
        }
      >
        {isLoading ? <p className="text-sm text-muted-foreground">Loading builder…</p> : null}
        {data ? (
          <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Lesson tree</CardTitle>
                <CardDescription>Sections and lessons in delivery order</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.sections.map((section) => (
                  <div key={section.id} className="rounded-lg border bg-muted/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        className="text-left text-sm font-semibold hover:text-primary"
                        onClick={() => setSelection({ kind: 'section', sectionId: section.id })}
                      >
                        {section.title}
                      </button>
                      <div className="flex gap-1">
                        <IconButton
                          label="Move section up"
                          onClick={() => moveSection(section.id, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </IconButton>
                        <IconButton
                          label="Move section down"
                          onClick={() => moveSection(section.id, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </IconButton>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {section.lessons.map((lesson) => (
                        <li key={lesson.id}>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              className={`flex-1 rounded-md px-2 py-1.5 text-left text-sm ${
                                selection?.kind === 'lesson' && selection.lessonId === lesson.id
                                  ? 'bg-primary/10 text-primary'
                                  : 'hover:bg-background'
                              }`}
                              onClick={() =>
                                setSelection({
                                  kind: 'lesson',
                                  lessonId: lesson.id,
                                  sectionId: section.id,
                                })
                              }
                            >
                              {lesson.title}
                            </button>
                            <IconButton
                              label="Move lesson up"
                              onClick={() => moveLesson(section, lesson, -1)}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton
                              label="Move lesson down"
                              onClick={() => moveLesson(section, lesson, 1)}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </IconButton>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2 w-full justify-start"
                      onClick={() => createLesson.mutate(section.id)}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add lesson
                    </Button>
                  </div>
                ))}

                <div className="flex gap-2">
                  <Input
                    placeholder="New section title"
                    value={newSectionTitle}
                    onChange={(e) => setNewSectionTitle(e.target.value)}
                  />
                  <Button
                    type="button"
                    disabled={!newSectionTitle.trim()}
                    onClick={() => createSection.mutate(newSectionTitle.trim())}
                  >
                    Add
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Workspace</CardTitle>
                <CardDescription>
                  {selectedLesson ? 'Edit lesson content and uploads' : 'Select a lesson to edit'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {selectedLesson ? (
                  <LessonEditor
                    key={selectedLesson.id}
                    lesson={selectedLesson}
                    onChange={(lesson) => updateLesson.mutate(lesson)}
                    onDelete={() => deleteLesson.mutate(selectedLesson.id)}
                    onUpload={(kind, file) => attachFile(selectedLesson, kind, file)}
                    saving={updateLesson.isPending}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Choose a lesson from the tree to update its type, body, and materials.
                  </p>
                )}
                {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </DashboardShell>
    </RequireAuth>
  );
}

function LessonEditor({
  lesson,
  onChange,
  onDelete,
  onUpload,
  saving,
}: {
  lesson: Lesson;
  onChange: (lesson: Lesson) => void;
  onDelete: () => void;
  onUpload: (kind: 'video' | 'document', file: File) => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState(lesson);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onChange(draft);
      }}
    >
      <div className="space-y-2">
        <Label>Title</Label>
        <Input
          value={draft.title}
          onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
        />
      </div>
      <div className="space-y-2">
        <Label>Description</Label>
        <Textarea
          value={draft.description}
          onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label>Type</Label>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={draft.type}
            onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value as Lesson['type'] }))}
          >
            <option value="text">Text</option>
            <option value="video">Video</option>
            <option value="document">Document</option>
            <option value="external">External link</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label>Visibility</Label>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={draft.visibility}
            onChange={(e) =>
              setDraft((d) => ({ ...d, visibility: e.target.value as Lesson['visibility'] }))
            }
          >
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
          </select>
        </div>
      </div>

      {draft.type === 'text' ? (
        <div className="space-y-2">
          <Label>Lesson body</Label>
          <Textarea
            value={draft.body ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
          />
        </div>
      ) : null}

      {draft.type === 'external' ? (
        <div className="space-y-2">
          <Label>External URL</Label>
          <Input
            value={draft.externalUrl ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, externalUrl: e.target.value }))}
          />
        </div>
      ) : null}

      {draft.type === 'video' ? (
        <div className="space-y-2">
          <Label>Video file</Label>
          <Input
            type="file"
            accept="video/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload('video', file);
            }}
          />
          {draft.videoFileId ? (
            <p className="text-xs text-muted-foreground">Attached file id: {draft.videoFileId}</p>
          ) : null}
        </div>
      ) : null}

      {draft.type === 'document' ? (
        <div className="space-y-2">
          <Label>Document / PDF</Label>
          <Input
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload('document', file);
            }}
          />
          {draft.documentFileId ? (
            <p className="text-xs text-muted-foreground">
              Attached file id: {draft.documentFileId}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={saving}>
          Save lesson
        </Button>
        <Button type="button" variant="destructive" onClick={onDelete}>
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </Button>
      </div>
    </form>
  );
}

function IconButton({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="rounded-md border bg-background p-1 text-muted-foreground hover:text-foreground"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
