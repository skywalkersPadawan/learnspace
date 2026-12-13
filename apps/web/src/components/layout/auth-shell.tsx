import { GraduationCap } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-2">
        <div className="relative hidden flex-col justify-between bg-gradient-to-br from-[#2B2F4A] via-[#343B63] to-[#635BDB] p-12 text-white lg:flex">
          <Link href="/" className="flex items-center gap-3 text-lg font-semibold">
            <GraduationCap className="h-8 w-8" />
            LearnSpace
          </Link>
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-white/70">Education SaaS</p>
            <h1 className="mt-4 text-4xl font-semibold leading-tight">
              Train teams with a platform that feels premium on day one.
            </h1>
          </div>
          <p className="text-sm text-white/70">
            Phase 1 foundation — auth, roles, and dashboard shells.
          </p>
        </div>
        <div className="flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-md space-y-8">
            <div className="space-y-2 lg:hidden">
              <Link href="/" className="flex items-center gap-2 font-semibold text-primary">
                <GraduationCap className="h-6 w-6" />
                LearnSpace
              </Link>
            </div>
            <div>
              <h2 className="text-2xl font-semibold">{title}</h2>
              {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
            </div>
            {children}
            {footer}
          </div>
        </div>
      </div>
    </div>
  );
}
