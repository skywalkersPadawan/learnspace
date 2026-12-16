'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { QueryError, QueryLoading } from '@/components/feedback/query-states';
import { apiFetch } from '@/lib/api';

type Summary = Record<string, number>;

type CourseList = { items: { id: string; title: string }[] };

export default function AdminReportsPage() {
  const { accessToken } = useAuth();
  const [courseId, setCourseId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');

  const params = new URLSearchParams();
  if (courseId) params.set('courseId', courseId);
  if (from) params.set('from', new Date(from).toISOString());
  if (to) params.set('to', new Date(to).toISOString());
  const qs = params.toString();

  const enrollmentSummary = useQuery({
    queryKey: ['report-enrollments', qs],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<Summary>(`/reports/enrollments/summary${qs ? `?${qs}` : ''}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const certificateSummary = useQuery({
    queryKey: ['report-certificates', qs],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<Summary>(`/reports/certificates/summary${qs ? `?${qs}` : ''}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  const coursesQuery = useQuery({
    queryKey: ['courses-reports'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CourseList>('/courses?pageSize=100', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const exportMutation = useMutation({
    mutationFn: (format: 'csv' | 'xlsx' | 'pdf') =>
      apiFetch<{ message: string }>('/reports/export', {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          reportKey: 'enrollments',
          format,
          courseId: courseId || undefined,
          from: from ? new Date(from).toISOString() : undefined,
          to: to ? new Date(to).toISOString() : undefined,
        }),
      }),
    onSuccess: (data) => setMessage(data.message),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="Reports"
        subtitle="Enrollment and certificate metrics with queued exports"
        nav={adminNav}
      >
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Filters</CardTitle>
            <CardDescription>Date range and course scope</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-3">
            <select
              className="rounded-md border bg-background px-3 py-2 text-sm"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">All courses</option>
              {coursesQuery.data?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </CardContent>
        </Card>

        <div className="mb-6 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Enrollments</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {enrollmentSummary.isLoading ? <QueryLoading label="Loading enrollments" /> : null}
              {enrollmentSummary.isError ? (
                <QueryError
                  message="Could not load enrollment summary."
                  onRetry={() => void enrollmentSummary.refetch()}
                />
              ) : null}
              {enrollmentSummary.data && (
                <ul className="space-y-1">
                  <li>Total: {enrollmentSummary.data.total}</li>
                  <li>Active: {enrollmentSummary.data.active}</li>
                  <li>Completed: {enrollmentSummary.data.completed}</li>
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Certificates issued</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {certificateSummary.isLoading ? <QueryLoading label="Loading certificates" /> : null}
              {certificateSummary.isError ? (
                <QueryError
                  message="Could not load certificate summary."
                  onRetry={() => void certificateSummary.refetch()}
                />
              ) : null}
              {certificateSummary.data && <p>Issued: {certificateSummary.data.issued}</p>}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Export enrollment report</CardTitle>
            <CardDescription>Worker generates the file and notifies you when ready</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => exportMutation.mutate('csv')}>
              CSV
            </Button>
            <Button variant="outline" onClick={() => exportMutation.mutate('xlsx')}>
              Excel
            </Button>
            <Button variant="outline" onClick={() => exportMutation.mutate('pdf')}>
              PDF
            </Button>
            {exportMutation.isError ? (
              <p className="w-full text-sm text-destructive">
                Export could not be queued. Confirm the worker and Redis are running.
              </p>
            ) : null}
            {message && <p className="w-full text-sm text-muted-foreground">{message}</p>}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
