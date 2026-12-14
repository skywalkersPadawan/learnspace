import { Award, Bell, BookOpen, Compass, LayoutDashboard } from 'lucide-react';
import type { NavItem } from '@/components/layout/app-sidebar';

export const studentNav: NavItem[] = [
  { href: '/student', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/student/learning', label: 'My learning', icon: BookOpen },
  { href: '/student/browse', label: 'Browse courses', icon: Compass },
  { href: '/student/certificates', label: 'Certificates', icon: Award },
  { href: '/student/notifications', label: 'Notifications', icon: Bell },
];
