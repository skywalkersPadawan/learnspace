'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch } from '@/lib/api';
import { studentNav } from '@/lib/student-nav';
import { QueryEmpty, QueryError, QueryLoading } from '@/components/feedback/query-states';
import { formatDate } from '@/lib/format';

type NotificationList = {
  items: {
    id: string;
    type: string;
    title: string;
    body: string;
    link: string | null;
    readAt: string | null;
    createdAt: string;
  }[];
  unreadCount: number;
};

export default function StudentNotificationsPage() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<NotificationList>('/notifications?pageSize=50', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const readAll = useMutation({
    mutationFn: () =>
      apiFetch('/notifications/read-all', {
        method: 'POST',
        accessToken: accessToken ?? undefined,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markRead = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/notifications/${id}/read`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <RequireAuth allowedRoles={['student', 'org_admin', 'instructor', 'super_admin']}>
      <DashboardShell
        title="Notifications"
        subtitle={data ? `${data.unreadCount} unread` : 'In-app updates'}
        nav={studentNav}
        header={
          <Button
            variant="outline"
            size="sm"
            disabled={!data?.unreadCount || readAll.isPending}
            onClick={() => readAll.mutate()}
          >
            Mark all read
          </Button>
        }
      >
        <Card>
          <CardHeader>
            <CardTitle>Inbox</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? <QueryLoading label="Loading notifications" /> : null}
            {isError ? (
              <QueryError message="Could not load notifications." onRetry={() => void refetch()} />
            ) : null}
            {data?.items.map((n) => (
              <div key={n.id} className={`rounded-lg border p-3 ${n.readAt ? 'opacity-70' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{n.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {n.type} · {formatDate(n.createdAt)}
                    </p>
                  </div>
                  {!n.readAt && (
                    <Button size="sm" variant="ghost" onClick={() => markRead.mutate(n.id)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {data?.items.length === 0 && !isLoading && !isError ? (
              <QueryEmpty message="No notifications yet." />
            ) : null}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
