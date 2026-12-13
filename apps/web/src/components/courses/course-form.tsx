'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';
import { uploadFile } from '@/lib/uploads';

type InstructorOption = { id: string; firstName: string; lastName: string; email: string };
type Category = { id: string; name: string };

export type CourseFormValues = {
  title: string;
  description: string;
  categoryId?: string;
  instructorId: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  durationMinutes: number;
  objectives: string;
  prerequisites: string;
  status: 'draft' | 'published' | 'archived';
  enrollmentOpen: boolean;
  thumbnailFileId?: string;
};

const defaultValues: CourseFormValues = {
  title: '',
  description: '',
  instructorId: '',
  difficulty: 'beginner',
  durationMinutes: 60,
  objectives: '',
  prerequisites: 'None',
  status: 'draft',
  enrollmentOpen: false,
};

export function CourseForm({
  courseId,
  initial,
}: {
  courseId?: string;
  initial?: Partial<CourseFormValues>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { accessToken } = useAuth();
  const [values, setValues] = useState<CourseFormValues>({ ...defaultValues, ...initial });
  const [thumbnailName, setThumbnailName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: instructors } = useQuery({
    queryKey: ['instructors'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<{ items: InstructorOption[] }>('/users?role=instructor&pageSize=100', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<Category[]>('/course-categories', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!accessToken) throw new Error('Not authenticated');
      const payload = {
        ...values,
        durationMinutes: Number(values.durationMinutes),
        categoryId: values.categoryId || undefined,
      };
      if (courseId) {
        return apiFetch(`/courses/${courseId}`, {
          method: 'PATCH',
          accessToken,
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<{ id: string }>('/courses', {
        method: 'POST',
        accessToken,
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['courses'] });
      const id = courseId ?? (result as { id: string }).id;
      router.push(`/admin/courses/${id}`);
    },
    onError: (err: Error) => setError(err.message),
  });

  async function onThumbnailChange(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file || !accessToken) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadFile(accessToken, file);
      setValues((v) => ({ ...v, thumbnailFileId: uploaded.id }));
      setThumbnailName(uploaded.originalName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        saveMutation.mutate();
      }}
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="Title">
          <Input
            required
            value={values.title}
            onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))}
          />
        </Field>
        <Field label="Instructor">
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            required
            value={values.instructorId}
            onChange={(e) => setValues((v) => ({ ...v, instructorId: e.target.value }))}
          >
            <option value="" disabled>
              Select instructor
            </option>
            {(instructors?.items ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {person.firstName} {person.lastName}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Description">
        <Textarea
          required
          value={values.description}
          onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
        />
      </Field>

      <div className="grid gap-6 md:grid-cols-3">
        <Field label="Category">
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={values.categoryId ?? ''}
            onChange={(e) =>
              setValues((v) => ({ ...v, categoryId: e.target.value || undefined }))
            }
          >
            <option value="">Uncategorized</option>
            {(categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Difficulty">
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={values.difficulty}
            onChange={(e) =>
              setValues((v) => ({
                ...v,
                difficulty: e.target.value as CourseFormValues['difficulty'],
              }))
            }
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </Field>
        <Field label="Duration (minutes)">
          <Input
            type="number"
            min={1}
            required
            value={values.durationMinutes}
            onChange={(e) =>
              setValues((v) => ({ ...v, durationMinutes: Number(e.target.value) }))
            }
          />
        </Field>
      </div>

      <Field label="Learning objectives">
        <Textarea
          required
          value={values.objectives}
          onChange={(e) => setValues((v) => ({ ...v, objectives: e.target.value }))}
        />
      </Field>

      <Field label="Prerequisites">
        <Textarea
          value={values.prerequisites}
          onChange={(e) => setValues((v) => ({ ...v, prerequisites: e.target.value }))}
        />
      </Field>

      <div className="grid gap-6 md:grid-cols-3">
        <Field label="Status">
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={values.status}
            onChange={(e) =>
              setValues((v) => ({ ...v, status: e.target.value as CourseFormValues['status'] }))
            }
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </Field>
        <Field label="Enrollment">
          <label className="flex h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.enrollmentOpen}
              onChange={(e) => setValues((v) => ({ ...v, enrollmentOpen: e.target.checked }))}
            />
            Open for enrollment
          </label>
        </Field>
        <Field label="Thumbnail">
          <Input type="file" accept="image/*" onChange={(e) => onThumbnailChange(e.target.files)} />
          {uploading ? <p className="text-xs text-muted-foreground">Uploading…</p> : null}
          {thumbnailName ? (
            <p className="text-xs text-muted-foreground">Uploaded {thumbnailName}</p>
          ) : null}
        </Field>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex gap-3">
        <Button type="submit" disabled={saveMutation.isPending || uploading}>
          {courseId ? 'Save changes' : 'Create course'}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}