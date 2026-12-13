'use client';

import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { adminNav } from '@/lib/admin-nav';

export default function AdminSettingsPage() {
  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Settings"
        subtitle="Organization configuration expands in Phase 5"
        nav={adminNav}
      >
        <Card>
          <CardHeader>
            <CardTitle>Organization settings</CardTitle>
            <CardDescription>
              Categories can be created while editing courses today. Full settings, roles, and
              notification preferences arrive with certificates and reports work.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Use the Courses and People areas to manage catalog and roster data for Phase 2.
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
