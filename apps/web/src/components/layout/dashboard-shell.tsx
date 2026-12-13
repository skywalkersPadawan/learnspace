import type { ReactNode } from 'react';
import { AppSidebar, type NavItem } from './app-sidebar';

export function DashboardShell({
  title,
  subtitle,
  nav,
  children,
  header,
}: {
  title: string;
  subtitle: string;
  nav: NavItem[];
  header?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar title={title} subtitle={subtitle} items={nav} />
      <div className="flex min-h-screen flex-1 flex-col">
        <header className="border-b bg-card px-8 py-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold">{title}</h1>
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            </div>
            {header}
          </div>
        </header>
        <main className="flex-1 p-8">{children}</main>
      </div>
    </div>
  );
}
