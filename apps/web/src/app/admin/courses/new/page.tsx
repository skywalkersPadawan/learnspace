'use client';

import { RequireAuth } from '@/components/auth/require-auth';
import { CourseForm } from '@/components/courses/course-form';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { adminNav } from '@/lib/admin-nav';

export default function NewCoursePage() {
  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="Create course"
        subtitle="Draft the catalog entry, then open the builder for sections and lessons"
        nav={adminNav}
      >
        <Card>
          <CardHeader>
            <CardTitle>Course details</CardTitle>
          </CardHeader>
          <CardContent>
            <CourseForm />
          </CardContent>
        </Card>
      </DashboardShell>
    </RequireAuth>
  );
}
