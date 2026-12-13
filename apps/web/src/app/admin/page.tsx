'use client';

import { BarChart3, BookOpen, Settings, Users } from 'lucide-react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const nav = [
  { href: '/admin', label: 'Dashboard', icon: BarChart3 },
  { href: '/admin', label: 'Courses', icon: BookOpen },
  { href: '/admin', label: 'People', icon: Users },
  { href: '/admin', label: 'Settings', icon: Settings },
];

export default function AdminDashboardPage() {
  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Admin dashboard"
        subtitle="Organization overview — widgets land in Phase 2"
        nav={nav}
      >
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {[
            ['Students', '—', 'Enrollments and profiles'],
            ['Courses', '—', 'Published catalog'],
            ['Completion rate', '—', 'From course progress'],
            ['Pending reviews', '—', 'Assignments awaiting grades'],
          ].map(([title, value, hint]) => (
            <Card key={title}>
              <CardHeader className="pb-2">
                <CardDescription>{title}</CardDescription>
                <CardTitle className="text-3xl">{value}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{hint}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Analytics preview</CardTitle>
            <CardDescription>
              Charts and live metrics will connect to real aggregates in Phase 2. This shell keeps
              the layout and navigation honest while data layers catch up.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed bg-muted/40 text-sm text-muted-foreground">
              Enrollment trend chart placeholder
            </div>
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
