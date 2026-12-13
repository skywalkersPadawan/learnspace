import { BarChart3, BookOpen, GraduationCap, Settings, Users } from 'lucide-react';
import type { NavItem } from '@/components/layout/app-sidebar';

export const adminNav: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: BarChart3 },
  { href: '/admin/courses', label: 'Courses', icon: BookOpen },
  { href: '/admin/enrollments', label: 'Enrollments', icon: GraduationCap },
  { href: '/admin/people', label: 'People', icon: Users },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];
