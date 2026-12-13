'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDurationMinutes } from '@/lib/format';
import { studentNav } from '@/lib/student-nav';

type CatalogItem = {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  durationMinutes: number;
  enrollmentOpen: boolean;
  enrollment: { id: string; status: string } | null;
  category: { name: string } | null;
  instructor: { firstName: string; lastName: string };
  _count: { lessons: number };
};

type CatalogResponse = {
  items: CatalogItem[];
  page: number;
  totalPages: number;
};

export default function BrowseCoursesPage() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '12' });
    if (search.trim()) params.set('search', search.trim());
    return params.toString();
  }, [page, search]);

  const { data, isLoading } = useQuery({
    queryKey: ['learning-catalog', queryString],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CatalogResponse>(`/learning/catalog?${queryString}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const enrollMutation = useMutation({
    mutationFn: (courseId: string) =>
      apiFetch(`/learning/courses/${courseId}/enroll`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['learning-catalog'] });
      void queryClient.invalidateQueries({ queryKey: ['learning-dashboard'] });
    },
  });

  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell
        title="Browse courses"
        subtitle="Published catalog in your organization"
        nav={studentNav}
      >
        <div className="mb-6 max-w-md">
          <Input
            placeholder="Search courses…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading catalog…</p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {data.items.map((course) => (
                <Card key={course.id} className="flex flex-col">
                  <CardHeader>
                    <CardTitle className="text-lg leading-snug">{course.title}</CardTitle>
                    <CardDescription className="line-clamp-2">{course.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-4">
                    <p className="text-xs text-muted-foreground">
                      {course.category?.name ?? 'Uncategorized'} · {course.difficulty} ·{' '}
                      {formatDurationMinutes(course.durationMinutes)} · {course._count.lessons}{' '}
                      lessons
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Instructor: {course.instructor.firstName} {course.instructor.lastName}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/student/courses/${course.id}`}>Details</Link>
                      </Button>
                      {course.enrollment ? (
                        <Button asChild size="sm">
                          <Link href={`/student/learn/${course.id}`}>Continue</Link>
                        </Button>
                      ) : course.enrollmentOpen ? (
                        <Button
                          size="sm"
                          disabled={enrollMutation.isPending}
                          onClick={() => enrollMutation.mutate(course.id)}
                        >
                          Enroll
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground self-center">
                          Enrollment by admin only
                        </span>
                      )}
                    </div>
                    {enrollMutation.isError &&
                    enrollMutation.variables === course.id &&
                    enrollMutation.error instanceof ApiError ? (
                      <p className="text-xs text-destructive">{enrollMutation.error.message}</p>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
            {data.totalPages > 1 ? (
              <div className="mt-8 flex justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span className="self-center text-sm text-muted-foreground">
                  Page {data.page} of {data.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </>
        )}
      </DashboardShell>
    </RequireAuth>
  );
}
