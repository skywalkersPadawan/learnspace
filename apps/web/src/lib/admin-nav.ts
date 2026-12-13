import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Settings,
  Users,
} from 'lucide-react';
import type { NavItem } from '@/components/layout/app-sidebar';

export const adminNav: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: BarChart3 },
  { href: '/admin/courses', label: 'Courses', icon: BookOpen },
  { href: '/admin/assessments', label: 'Assessments', icon: ClipboardList },
  { href: '/admin/assignments', label: 'Assignments', icon: ClipboardCheck },
  { href: '/admin/enrollments', label: 'Enrollments', icon: GraduationCap },
  { href: '/admin/people', label: 'People', icon: Users },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];
