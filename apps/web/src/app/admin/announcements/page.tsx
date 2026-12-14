'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';

type AnnouncementList = {
  items: {
    id: string;
    title: string;
    status: string;
    audience: string;
    publishAt: string;
    course: { id: string; title: string } | null;
  }[];
  totalPages: number;
};

export default function AdminAnnouncementsPage() {
  const { accessToken } = useAuth();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-announcements', page],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AnnouncementList>(`/announcements?page=${page}&pageSize=20`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin', 'instructor']}>
      <DashboardShell
        title="Announcements"
        subtitle="Organization and course updates with scheduled publish"
        nav={adminNav}
        header={
          <Button asChild>
            <Link href="/admin/announcements/new">New announcement</Link>
          </Button>
        }
      >
        <Card>
          <CardHeader>
            <CardTitle>Recent announcements</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {data?.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.course ? item.course.title : 'Organization'} · {item.audience} ·{' '}
                    {formatDate(item.publishAt)}
                  </p>
                </div>
                <Badge variant="muted">{item.status}</Badge>
              </div>
            ))}
            {data && data.items.length === 0 && (
              <p className="text-sm text-muted-foreground">No announcements yet.</p>
            )}
            {data && data.totalPages > 1 && (
              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
