'use client';

import { Award, BookOpen, LayoutDashboard } from 'lucide-react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const nav = [
  { href: '/student', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/student', label: 'My learning', icon: BookOpen },
  { href: '/student', label: 'Certificates', icon: Award },
];

export default function StudentDashboardPage() {
  return (
    <RequireAuth allowedRoles={['student', 'instructor', 'org_admin', 'super_admin']}>
      <DashboardShell title="Student portal" subtitle="Your learning journey" nav={nav}>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Continue learning</CardTitle>
              <CardDescription>
                Enrolled courses and the lesson player ship in Phase 3.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex h-36 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                No enrollments yet
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Upcoming</CardTitle>
              <CardDescription>Assessments and assignments appear after Phase 4.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex h-36 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                Schedule is clear
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </RequireAuth>
  );
}
