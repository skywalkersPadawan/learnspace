import { PrismaClient, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const PERMISSIONS: { key: string; description: string }[] = [
  { key: 'platform.manage', description: 'Platform-wide administration' },
  { key: 'organizations.manage', description: 'Manage organizations' },
  { key: 'users.manage', description: 'Manage users' },
  { key: 'roles.manage', description: 'Manage roles and permissions' },
  { key: 'courses.manage', description: 'Manage courses' },
  { key: 'courses.read', description: 'View courses' },
  { key: 'enrollments.manage', description: 'Manage enrollments' },
  { key: 'enrollments.read', description: 'View enrollments' },
  { key: 'grades.write', description: 'Grade submissions and assessments' },
  { key: 'grades.read', description: 'View grades' },
  { key: 'certificates.issue', description: 'Issue certificates' },
  { key: 'reports.read', description: 'View reports' },
  { key: 'settings.manage', description: 'Manage organization settings' },
  { key: 'learning.access', description: 'Access enrolled learning content' },
];

const ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: PERMISSIONS.map((p) => p.key),
  org_admin: [
    'users.manage',
    'roles.manage',
    'courses.manage',
    'courses.read',
    'enrollments.manage',
    'enrollments.read',
    'grades.write',
    'grades.read',
    'certificates.issue',
    'reports.read',
    'settings.manage',
  ],
  instructor: [
    'courses.read',
    'enrollments.read',
    'grades.write',
    'grades.read',
    'reports.read',
  ],
  student: ['courses.read', 'learning.access', 'grades.read'],
};

async function main() {
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      create: perm,
      update: { description: perm.description },
    });
  }

  const permissionMap = Object.fromEntries(
    (await prisma.permission.findMany()).map((p) => [p.key, p.id]),
  );

  const platformOrg = await prisma.organization.upsert({
    where: { slug: 'platform' },
    create: {
      name: 'LearnSpace Platform',
      slug: 'platform',
      status: 'active',
    },
    update: {},
  });

  const demoOrg = await prisma.organization.upsert({
    where: { slug: 'apex-training' },
    create: {
      name: 'Apex Training Institute',
      slug: 'apex-training',
      status: 'active',
    },
    update: {},
  });

  async function ensureRole(
    key: string,
    name: string,
    organizationId: string | null,
    permKeys: string[],
  ) {
    const existing = await prisma.role.findFirst({
      where: { key, organizationId },
    });
    const role =
      existing ??
      (await prisma.role.create({
        data: { key, name, organizationId },
      }));

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: permKeys.map((k) => ({
        roleId: role.id,
        permissionId: permissionMap[k],
      })),
    });
    return role;
  }

  const superAdminRole = await ensureRole(
    'super_admin',
    'Super Admin',
    null,
    ROLE_PERMISSIONS.super_admin,
  );
  const orgAdminRole = await ensureRole(
    'org_admin',
    'Organization Admin',
    null,
    ROLE_PERMISSIONS.org_admin,
  );
  const instructorRole = await ensureRole(
    'instructor',
    'Instructor',
    null,
    ROLE_PERMISSIONS.instructor,
  );
  const studentRole = await ensureRole(
    'student',
    'Student',
    null,
    ROLE_PERMISSIONS.student,
  );

  const passwordHash = await argon2.hash('Demo1234!');

  async function ensureUser(params: {
    email: string;
    organizationId: string | null;
    firstName: string;
    lastName: string;
    roleId: string;
    roleOrgId: string;
    verified?: boolean;
  }) {
    let user = await prisma.user.findFirst({
      where: { email: params.email, organizationId: params.organizationId },
    });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: params.email,
          organizationId: params.organizationId,
          passwordHash,
          firstName: params.firstName,
          lastName: params.lastName,
          status: UserStatus.active,
          emailVerifiedAt: params.verified !== false ? new Date() : null,
        },
      });
    }

    const existingAssignment = await prisma.userRole.findFirst({
      where: {
        userId: user.id,
        roleId: params.roleId,
        organizationId: params.roleOrgId,
      },
    });
    if (!existingAssignment) {
      await prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: params.roleId,
          organizationId: params.roleOrgId,
        },
      });
    }
    return user;
  }

  await ensureUser({
    email: 'super@learnspace.local',
    organizationId: null,
    firstName: 'Sasha',
    lastName: 'Platform',
    roleId: superAdminRole.id,
    roleOrgId: platformOrg.id,
  });

  await ensureUser({
    email: 'admin@apex.local',
    organizationId: demoOrg.id,
    firstName: 'Alex',
    lastName: 'Morgan',
    roleId: orgAdminRole.id,
    roleOrgId: demoOrg.id,
  });

  await ensureUser({
    email: 'instructor@apex.local',
    organizationId: demoOrg.id,
    firstName: 'Jordan',
    lastName: 'Lee',
    roleId: instructorRole.id,
    roleOrgId: demoOrg.id,
  });

  await ensureUser({
    email: 'student@apex.local',
    organizationId: demoOrg.id,
    firstName: 'Riley',
    lastName: 'Chen',
    roleId: studentRole.id,
    roleOrgId: demoOrg.id,
  });

  console.log('Seed complete. Demo password for all users: Demo1234!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());