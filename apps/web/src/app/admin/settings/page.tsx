'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';

type Organization = {
  id: string;
  name: string;
  slug: string;
  settings: Record<string, unknown>;
};

type RoleRow = {
  id: string;
  key: string;
  name: string;
  memberCount: number;
  permissions: { key: string; description: string }[];
};

type AuditList = {
  items: {
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
    actor: { firstName: string; lastName: string; email: string } | null;
  }[];
};

export default function AdminSettingsPage() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [orgName, setOrgName] = useState('');
  const [signatureName, setSignatureName] = useState('');

  const orgQuery = useQuery({
    queryKey: ['settings-org'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<Organization>('/settings/organization', {
        accessToken: accessToken ?? undefined,
      }),
  });

  useEffect(() => {
    if (!orgQuery.data) return;
    setOrgName(orgQuery.data.name);
    setSignatureName(String((orgQuery.data.settings?.certificateSignature as string) ?? ''));
  }, [orgQuery.data]);

  const rolesQuery = useQuery({
    queryKey: ['settings-roles'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<RoleRow[]>('/settings/roles', { accessToken: accessToken ?? undefined }),
  });

  const auditQuery = useQuery({
    queryKey: ['audit-logs'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<AuditList>('/audit-logs?pageSize=25', {
        accessToken: accessToken ?? undefined,
      }),
  });

  const saveOrg = useMutation({
    mutationFn: () =>
      apiFetch('/settings/organization', {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        body: JSON.stringify({
          name: orgName,
          settings: {
            ...(orgQuery.data?.settings ?? {}),
            certificateSignature: signatureName,
          },
        }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['settings-org'] }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Settings"
        subtitle="Organization profile, roles, and audit trail"
        nav={adminNav}
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Organization</CardTitle>
              <CardDescription>Name and certificate signature label</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} />
              <Input
                placeholder="Certificate signature line"
                value={signatureName}
                onChange={(e) => setSignatureName(e.target.value)}
              />
              <Button disabled={saveOrg.isPending} onClick={() => saveOrg.mutate()}>
                Save organization
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Roles</CardTitle>
              <CardDescription>Permission bundles assigned in this organization</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {rolesQuery.data?.map((role) => (
                <div key={role.id} className="rounded-md border p-3">
                  <p className="font-medium">
                    {role.name}{' '}
                    <span className="text-muted-foreground">
                      ({role.key}) · {role.memberCount} members
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {role.permissions.map((p) => p.key).join(', ')}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Audit log</CardTitle>
            <CardDescription>
              Sensitive enrollment, grading, certificate, and settings events
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {auditQuery.data?.items.map((row) => (
              <div key={row.id} className="flex flex-wrap justify-between gap-2 border-b py-2">
                <span>
                  {row.action} · {row.entityType} · {row.entityId.slice(0, 8)}…
                </span>
                <span className="text-muted-foreground">
                  {row.actor ? `${row.actor.firstName} ${row.actor.lastName}` : 'System'} ·{' '}
                  {formatDate(row.createdAt)}
                </span>
              </div>
            ))}
            {auditQuery.data?.items.length === 0 && (
              <p className="text-muted-foreground">No audit entries yet.</p>
            )}
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
