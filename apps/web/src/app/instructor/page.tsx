'use client';

import { BookOpen, ClipboardList, LayoutDashboard } from 'lucide-react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const nav = [
  { href: '/instructor', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/instructor', label: 'My courses', icon: BookOpen },
  { href: '/instructor', label: 'Grading', icon: ClipboardList },
];

export default function InstructorDashboardPage() {
  return (
    <RequireAuth allowedRoles={['instructor', 'org_admin', 'super_admin']}>
      <DashboardShell title="Instructor workspace" subtitle="Course delivery and grading" nav={nav}>
        <Card>
          <CardHeader>
            <CardTitle>Assigned courses</CardTitle>
            <CardDescription>
              Course builder and learner insights arrive in Phases 2–3.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
              No assigned courses yet — seed catalog in Phase 2
            </div>
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
