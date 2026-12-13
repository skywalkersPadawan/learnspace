'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { Button } from '@/components/ui/button';
import { apiFetch, ApiError } from '@/lib/api';

function VerifyEmailContent() {
  const params = useSearchParams();
  const token = params.get('token');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(token));

  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        const res = await apiFetch<{ message: string }>('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        setMessage(res.message);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Verification failed');
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  return (
    <AuthShell title="Verify email" subtitle="Confirm your address to unlock the full experience.">
      {loading ? <p className="text-sm text-muted-foreground">Verifying…</p> : null}
      {!token ? <p className="text-sm text-danger">Missing verification token.</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}
      <Button asChild className="mt-6 w-full">
        <Link href="/login">Continue to sign in</Link>
      </Button>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailContent />
    </Suspense>
  );
}
