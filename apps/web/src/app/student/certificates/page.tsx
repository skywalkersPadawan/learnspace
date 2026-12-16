'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';
import { studentNav } from '@/lib/student-nav';
import { QueryEmpty, QueryError, QueryLoading } from '@/components/feedback/query-states';
import { formatDate } from '@/lib/format';

type CertificateRow = {
  id: string;
  status: string;
  certificateNumber: string;
  publicToken: string;
  issuedAt: string | null;
  fileId: string | null;
  course: { title: string; slug: string };
};

export default function StudentCertificatesPage() {
  const { accessToken } = useAuth();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['student-certificates'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<CertificateRow[]>('/student/certificates', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const retryMutation = useMutation({
    mutationFn: (certificateId: string) =>
      apiFetch<{ ok: boolean }>(`/student/certificates/${certificateId}/retry`, {
        method: 'POST',
        accessToken: accessToken ?? undefined,
      }),
    onSuccess: () => {
      void refetch();
    },
  });

  const downloadMutation = useMutation({
    mutationFn: async (fileId: string) => {
      const res = await apiFetch<{ url: string; originalName: string }>(
        `/files/${fileId}/download`,
        { accessToken: accessToken ?? undefined },
      );
      window.open(res.url, '_blank', 'noopener,noreferrer');
    },
  });

  return (
    <RequireAuth allowedRoles={['student']}>
      <DashboardShell
        title="Certificates"
        subtitle="Download completed course credentials"
        nav={studentNav}
      >
        <Card>
          <CardHeader>
            <CardTitle>Your certificates</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? <QueryLoading label="Loading certificates" /> : null}
            {isError ? (
              <QueryError message="Could not load certificates." onRetry={() => void refetch()} />
            ) : null}
            {data?.map((cert) => (
              <div
                key={cert.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div>
                  <p className="font-medium">{cert.course.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {cert.certificateNumber}
                    {cert.issuedAt ? ` · Issued ${formatDate(cert.issuedAt)}` : ''}
                  </p>
                  <a
                    className="text-xs text-primary underline"
                    href={`/verify/${cert.publicToken}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Public verification link
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      cert.status === 'failed'
                        ? 'warning'
                        : cert.status === 'issued'
                          ? 'success'
                          : 'muted'
                    }
                  >
                    {cert.status}
                  </Badge>
                  {cert.status === 'queued' ? (
                    <span className="text-xs text-muted-foreground">Generating…</span>
                  ) : null}
                  {cert.status === 'failed' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={retryMutation.isPending}
                      onClick={() => retryMutation.mutate(cert.id)}
                    >
                      Retry generation
                    </Button>
                  ) : null}
                  {cert.fileId && cert.status === 'issued' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={downloadMutation.isPending}
                      onClick={() => downloadMutation.mutate(cert.fileId!)}
                    >
                      Download PDF
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {data?.length === 0 && !isLoading && !isError ? (
              <QueryEmpty message="Complete a course to earn a certificate. Generation runs in the background worker." />
            ) : null}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
