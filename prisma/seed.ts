import {
  CourseDifficulty,
  CourseStatus,
  LessonType,
  PrismaClient,
  QuestionType,
  UserStatus,
} from '@prisma/client';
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
    'courses.manage',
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
  const studentRole = await ensureRole('student', 'Student', null, ROLE_PERMISSIONS.student);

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

  const studentUser = await ensureUser({
    email: 'student@apex.local',
    organizationId: demoOrg.id,
    firstName: 'Riley',
    lastName: 'Chen',
    roleId: studentRole.id,
    roleOrgId: demoOrg.id,
  });

  const instructorUser = await prisma.user.findFirst({
    where: { email: 'instructor@apex.local', organizationId: demoOrg.id },
  });
  if (instructorUser) {
    const category = await prisma.courseCategory.upsert({
      where: {
        organizationId_slug: {
          organizationId: demoOrg.id,
          slug: 'web-development',
        },
      },
      create: {
        organizationId: demoOrg.id,
        name: 'Web Development',
        slug: 'web-development',
      },
      update: {},
    });

    const existingCourse = await prisma.course.findFirst({
      where: {
        organizationId: demoOrg.id,
        slug: 'full-stack-web-development',
      },
    });

    const course =
      existingCourse ??
      (await prisma.course.create({
        data: {
          organizationId: demoOrg.id,
          categoryId: category.id,
          instructorId: instructorUser.id,
          title: 'Full Stack Web Development',
          slug: 'full-stack-web-development',
          description:
            'A production-style pathway from HTML fundamentals through modern React applications, with hands-on labs and downloadable resources.',
          difficulty: CourseDifficulty.intermediate,
          durationMinutes: 1440,
          objectives:
            'Build responsive interfaces, write maintainable JavaScript, model APIs, and ship a React front end backed by real services.',
          prerequisites: 'Basic computer literacy and curiosity about how websites work.',
          status: CourseStatus.published,
          enrollmentOpen: true,
        },
      }));

    const sections = [
      {
        title: 'Introduction',
        lessons: [
          {
            title: 'Welcome to LearnSpace',
            description: 'How this institute course is structured and what you will build.',
            type: LessonType.text,
            body: 'LearnSpace courses combine lessons, assessments, and certificates. Follow each module in order and mark lessons complete as you go.',
          },
          {
            title: 'Developer toolchain overview',
            description: 'Editors, terminals, browsers, and package managers used in this track.',
            type: LessonType.external,
            externalUrl:
              'https://developer.mozilla.org/en-US/docs/Learn/Tools_and_testing/Understanding_client-side_tools',
          },
        ],
      },
      {
        title: 'HTML and CSS',
        lessons: [
          {
            title: 'Semantic HTML foundations',
            description: 'Structure documents with accessible, meaningful markup.',
            type: LessonType.text,
            body: 'Use landmarks like header, nav, main, and footer. Prefer semantic elements over generic divs whenever possible.',
          },
          {
            title: 'Layout with modern CSS',
            description: 'Flexbox and grid patterns for responsive education layouts.',
            type: LessonType.text,
            body: 'Combine flexbox for component alignment with CSS grid for page shells. Use minmax tracks to keep dashboards readable on tablets.',
          },
        ],
      },
      {
        title: 'JavaScript',
        lessons: [
          {
            title: 'Language essentials',
            description: 'Values, functions, modules, and async workflows.',
            type: LessonType.text,
            body: 'Master const and let, arrow functions, array methods, and async/await before integrating APIs in later modules.',
          },
          {
            title: 'Fetching data from APIs',
            description: 'Call REST endpoints and render JSON safely in the browser.',
            type: LessonType.text,
            body: 'Wrap fetch calls in small API helpers, surface loading and error states, and never trust unvalidated input.',
          },
        ],
      },
      {
        title: 'React',
        lessons: [
          {
            title: 'Components and state',
            description: 'Build composable UI with hooks and predictable data flow.',
            type: LessonType.text,
            body: 'Start with presentational components, add useState for local UI state, and lift shared state only when multiple children need it.',
          },
          {
            title: 'Course project sprint',
            description: 'Apply the stack to a portfolio-ready learning dashboard.',
            type: LessonType.text,
            body: 'Ship a student dashboard with progress widgets, course cards, and an authenticated lesson layout using the patterns from this course.',
          },
        ],
      },
    ];

    for (let sIndex = 0; sIndex < sections.length; sIndex += 1) {
      const sectionSpec = sections[sIndex];
      let section = await prisma.courseSection.findFirst({
        where: { courseId: course.id, position: sIndex },
      });
      if (!section) {
        section = await prisma.courseSection.create({
          data: {
            courseId: course.id,
            title: sectionSpec.title,
            position: sIndex,
          },
        });
      } else if (section.title !== sectionSpec.title) {
        section = await prisma.courseSection.update({
          where: { id: section.id },
          data: { title: sectionSpec.title },
        });
      }

      for (let lIndex = 0; lIndex < sectionSpec.lessons.length; lIndex += 1) {
        const lessonSpec = sectionSpec.lessons[lIndex];
        const existingLesson = await prisma.lesson.findFirst({
          where: { sectionId: section.id, position: lIndex },
        });
        if (!existingLesson) {
          await prisma.lesson.create({
            data: {
              sectionId: section.id,
              courseId: course.id,
              title: lessonSpec.title,
              description: lessonSpec.description,
              type: lessonSpec.type,
              body: 'body' in lessonSpec ? lessonSpec.body : undefined,
              externalUrl: 'externalUrl' in lessonSpec ? lessonSpec.externalUrl : undefined,
              position: lIndex,
            },
          });
        }
      }
    }

    const enrollmentExists = await prisma.enrollment.findFirst({
      where: { courseId: course.id, studentId: studentUser.id },
      include: { courseProgress: true },
    });
    if (!enrollmentExists) {
      const lessonsTotal = await prisma.lesson.count({
        where: { courseId: course.id, visibility: 'visible' },
      });
      await prisma.enrollment.create({
        data: {
          organizationId: demoOrg.id,
          courseId: course.id,
          studentId: studentUser.id,
          status: 'active',
          source: 'manual',
          enrolledAt: new Date(),
          courseProgress: {
            create: {
              lessonsTotal,
              lessonsCompleted: 0,
              percent: 0,
            },
          },
        },
      });
    } else if (!enrollmentExists.courseProgress) {
      const lessonsTotal = await prisma.lesson.count({
        where: { courseId: course.id, visibility: 'visible' },
      });
      await prisma.courseProgress.create({
        data: {
          enrollmentId: enrollmentExists.id,
          lessonsTotal,
          lessonsCompleted: 0,
          percent: 0,
        },
      });
    }

    const jsSection = await prisma.courseSection.findFirst({
      where: { courseId: course.id, title: 'JavaScript' },
    });
    const jsLesson = jsSection
      ? await prisma.lesson.findFirst({
          where: { sectionId: jsSection.id, title: 'Language essentials' },
        })
      : null;

    let checkpointQuiz = await prisma.assessment.findFirst({
      where: { courseId: course.id, title: 'JavaScript checkpoint quiz' },
    });
    if (!checkpointQuiz) {
      checkpointQuiz = await prisma.assessment.create({
        data: {
          organizationId: demoOrg.id,
          courseId: course.id,
          lessonId: jsLesson?.id,
          title: 'JavaScript checkpoint quiz',
          instructions:
            'Answer every question. Objective items grade immediately; short answers are reviewed by your instructor.',
          passingScorePercent: 70,
          maxAttempts: 2,
          shuffleQuestions: true,
          status: 'published',
        },
      });

      const q1 = await prisma.question.create({
        data: {
          assessmentId: checkpointQuiz.id,
          type: QuestionType.single_choice,
          prompt: 'Which keyword declares a block-scoped variable?',
          position: 0,
          points: 10,
        },
      });
      await prisma.questionOption.createMany({
        data: [
          { questionId: q1.id, label: 'var', isCorrect: false, position: 0 },
          { questionId: q1.id, label: 'let', isCorrect: true, position: 1 },
          { questionId: q1.id, label: 'function', isCorrect: false, position: 2 },
        ],
      });

      const q2 = await prisma.question.create({
        data: {
          assessmentId: checkpointQuiz.id,
          type: QuestionType.true_false,
          prompt: 'JavaScript is a statically typed language.',
          position: 1,
          points: 10,
        },
      });
      await prisma.questionOption.createMany({
        data: [
          { questionId: q2.id, label: 'True', isCorrect: false, position: 0 },
          { questionId: q2.id, label: 'False', isCorrect: true, position: 1 },
        ],
      });

      await prisma.question.create({
        data: {
          assessmentId: checkpointQuiz.id,
          type: QuestionType.short_answer,
          prompt: 'In one sentence, what does async/await help you express?',
          position: 2,
          points: 10,
        },
      });
    }

    let moduleAssignment = await prisma.assignment.findFirst({
      where: { courseId: course.id, title: 'API helper reflection' },
    });
    if (!moduleAssignment) {
      moduleAssignment = await prisma.assignment.create({
        data: {
          organizationId: demoOrg.id,
          courseId: course.id,
          lessonId: jsLesson?.id,
          title: 'API helper reflection',
          instructions:
            'Upload a short PDF or text export describing how you would structure a fetch helper with loading and error UI states.',
          allowResubmit: false,
          maxSubmissions: 1,
          status: 'published',
        },
      });
    }
  }

  const existingTemplate = await prisma.certificateTemplate.findFirst({
    where: { organizationId: demoOrg.id, isDefault: true },
  });
  if (!existingTemplate) {
    await prisma.certificateTemplate.create({
      data: {
        organizationId: demoOrg.id,
        name: 'Default completion certificate',
        isDefault: true,
        layout: {
          signatureLine: 'Apex Training Institute',
          accentColor: '#2563eb',
        },
      },
    });
  }

  console.log('Seed complete. Demo password for all users: Demo1234!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
