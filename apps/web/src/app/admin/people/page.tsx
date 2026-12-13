'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/providers/auth-provider';
import { adminNav } from '@/lib/admin-nav';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';

type Person = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: string;
  createdAt: string;
  roles: { key: string; name: string }[];
};

type PeopleResponse = {
  items: Person[];
  page: number;
  totalPages: number;
};

export default function AdminPeoplePage() {
  const { accessToken } = useAuth();
  const [role, setRole] = useState<'student' | 'instructor'>('student');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({
    role,
    page: String(page),
    pageSize: '20',
  });
  if (search.trim()) params.set('search', search.trim());

  const { data, isLoading } = useQuery({
    queryKey: ['people', params.toString()],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<PeopleResponse>(`/users?${params.toString()}`, {
        accessToken: accessToken ?? undefined,
      }),
  });

  return (
    <RequireAuth allowedRoles={['org_admin', 'super_admin']}>
      <DashboardShell
        title="People"
        subtitle="Students and instructors across your organization"
        nav={adminNav}
      >
        <Card className="mb-6">
          <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center">
            <div className="flex gap-2">
              {(['student', 'instructor'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`rounded-full px-4 py-2 text-sm font-medium capitalize ${
                    role === tab ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
                  }`}
                  onClick={() => {
                    setRole(tab);
                    setPage(1);
                  }}
                >
                  {tab}s
                </button>
              ))}
            </div>
            <Input
              className="md:max-w-sm"
              placeholder={`Search ${role}s`}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="capitalize">{role} directory</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
            <div className="divide-y">
              {(data?.items ?? []).map((person) => (
                <Link
                  key={person.id}
                  href={`/admin/people/${person.id}`}
                  className="flex items-center justify-between gap-4 py-4 transition-colors hover:bg-muted/40"
                >
                  <div>
                    <p className="font-medium">
                      {person.firstName} {person.lastName}
                    </p>
                    <p className="text-sm text-muted-foreground">{person.email}</p>
                  </div>
                  <div className="text-right">
                    <Badge variant="muted">{person.status}</Badge>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Joined {formatDate(person.createdAt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
            {!isLoading && (data?.items.length ?? 0) === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No users found.</p>
            ) : null}
          </CardContent>
        </Card>

        {data && data.totalPages > 1 ? (
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              className="rounded-md border px-3 py-1 text-sm disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="text-sm text-muted-foreground">
              Page {data.page} of {data.totalPages}
            </span>
            <button
              type="button"
              className="rounded-md border px-3 py-1 text-sm disabled:opacity-40"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
      </DashboardShell>
    </RequireAuth>
  );
}
