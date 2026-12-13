'use client';

import { Building2, LayoutDashboard, Shield } from 'lucide-react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const nav = [
  { href: '/platform', label: 'Overview', icon: LayoutDashboard },
  { href: '/platform', label: 'Organizations', icon: Building2 },
  { href: '/platform', label: 'Platform settings', icon: Shield },
];

export default function PlatformDashboardPage() {
  return (
    <RequireAuth allowedRoles={['super_admin']}>
      <DashboardShell
        title="Platform control"
        subtitle="Super Admin — cross-tenant operations"
        nav={nav}
      >
        <Card>
          <CardHeader>
            <CardTitle>Organizations</CardTitle>
            <CardDescription>Multi-tenant management UI expands in later phases.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
              Platform metrics and org list placeholder
            </div>
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
