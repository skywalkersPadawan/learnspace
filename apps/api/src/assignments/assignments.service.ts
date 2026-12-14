import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SubmissionStatus } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { requireActiveEnrollment } from '../common/enrollment.util';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { GradeSubmissionDto } from './dto/grade-submission.dto';
import { ListAssignmentsQueryDto } from './dto/list-assignments-query.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

const assignmentAdminInclude = {
  course: { select: { id: true, title: true } },
  lesson: { select: { id: true, title: true } },
  attachments: true,
  _count: { select: { submissions: true } },
} satisfies Prisma.AssignmentInclude;

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listAdmin(user: JwtPayload, query: ListAssignmentsQueryDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(query.page, query.pageSize);
    const where: Prisma.AssignmentWhereInput = { organizationId: orgId };
    if (query.courseId) where.courseId = query.courseId;
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      this.prisma.assignment.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        include: {
          course: { select: { id: true, title: true } },
          _count: { select: { submissions: true } },
        },
      }),
      this.prisma.assignment.count({ where }),
    ]);

    return {
      items,
      page: query.page ?? 1,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async getAdmin(user: JwtPayload, assignmentId: string, organizationId?: string) {
    return this.findAssignmentForAdmin(user, assignmentId, organizationId);
  }

  async create(user: JwtPayload, dto: CreateAssignmentDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.ensureCourseInOrg(orgId, dto.courseId);
    if (dto.lessonId) {
      await this.ensureLessonInCourse(dto.lessonId, dto.courseId);
    }
    if (dto.attachmentFileIds?.length) {
      await this.ensureFilesInOrg(orgId, dto.attachmentFileIds);
    }

    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.create({
        data: {
          organizationId: orgId,
          courseId: dto.courseId,
          lessonId: dto.lessonId,
          title: dto.title,
          instructions: dto.instructions,
          dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
          allowResubmit: dto.allowResubmit ?? false,
          maxSubmissions: dto.maxSubmissions,
          status: dto.status ?? 'draft',
        },
      });
      if (dto.attachmentFileIds?.length) {
        await tx.assignmentAttachment.createMany({
          data: dto.attachmentFileIds.map((fileId) => ({
            assignmentId: assignment.id,
            fileId,
          })),
        });
      }
      return tx.assignment.findUniqueOrThrow({
        where: { id: assignment.id },
        include: assignmentAdminInclude,
      });
    });
  }

  async update(
    user: JwtPayload,
    assignmentId: string,
    dto: UpdateAssignmentDto,
    organizationId?: string,
  ) {
    const existing = await this.findAssignmentForAdmin(user, assignmentId, organizationId);
    const courseId = dto.courseId ?? existing.courseId;
    if (dto.courseId) await this.ensureCourseInOrg(existing.organizationId, dto.courseId);
    if (dto.lessonId) await this.ensureLessonInCourse(dto.lessonId, courseId);
    if (dto.attachmentFileIds) {
      await this.ensureFilesInOrg(existing.organizationId, dto.attachmentFileIds);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.assignment.update({
        where: { id: assignmentId },
        data: {
          ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
          ...(dto.lessonId !== undefined ? { lessonId: dto.lessonId } : {}),
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.instructions !== undefined ? { instructions: dto.instructions } : {}),
          ...(dto.dueAt !== undefined ? { dueAt: dto.dueAt ? new Date(dto.dueAt) : null } : {}),
          ...(dto.allowResubmit !== undefined ? { allowResubmit: dto.allowResubmit } : {}),
          ...(dto.maxSubmissions !== undefined ? { maxSubmissions: dto.maxSubmissions } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
      });
      if (dto.attachmentFileIds) {
        await tx.assignmentAttachment.deleteMany({ where: { assignmentId } });
        if (dto.attachmentFileIds.length) {
          await tx.assignmentAttachment.createMany({
            data: dto.attachmentFileIds.map((fileId) => ({
              assignmentId,
              fileId,
            })),
          });
        }
      }
      return tx.assignment.findUniqueOrThrow({
        where: { id: assignmentId },
        include: assignmentAdminInclude,
      });
    });
  }

  async listSubmissions(user: JwtPayload, assignmentId: string, organizationId?: string) {
    await this.findAssignmentForAdmin(user, assignmentId, organizationId);
    return this.prisma.assignmentSubmission.findMany({
      where: { assignmentId },
      orderBy: { submittedAt: 'desc' },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        grade: true,
        files: true,
      },
    });
  }

  async getSubmission(user: JwtPayload, submissionId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const submission = await this.prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      include: {
        assignment: true,
        student: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        files: true,
        grade: true,
      },
    });
    if (!submission || submission.assignment.organizationId !== orgId) {
      throw new NotFoundException('Submission not found');
    }
    return submission;
  }

  async getStudentAssignment(user: JwtPayload, assignmentId: string, organizationId?: string) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        course: { select: { id: true, title: true } },
        attachments: true,
      },
    });
    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }
    const orgId = resolveOrganizationId(user, organizationId);
    if (assignment.organizationId !== orgId || assignment.status !== 'published') {
      throw new ForbiddenException('This assignment is not available');
    }

    await requireActiveEnrollment(this.prisma, user, assignment.courseId, organizationId);

    const submissions = await this.prisma.assignmentSubmission.findMany({
      where: { assignmentId, studentId: user.sub },
      orderBy: { submittedAt: 'desc' },
      include: { files: true, grade: true },
    });

    const canSubmit = this.canStudentSubmit(assignment, submissions);

    return {
      assignment: {
        id: assignment.id,
        courseId: assignment.courseId,
        title: assignment.title,
        instructions: assignment.instructions,
        dueAt: assignment.dueAt,
        allowResubmit: assignment.allowResubmit,
        maxSubmissions: assignment.maxSubmissions,
        attachments: assignment.attachments,
      },
      course: assignment.course,
      submissions,
      canSubmit,
    };
  }

  async submit(
    user: JwtPayload,
    assignmentId: string,
    dto: SubmitAssignmentDto,
    organizationId?: string,
  ) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
    });
    if (!assignment || assignment.status !== 'published') {
      throw new NotFoundException('Assignment not found');
    }

    const enrollment = await requireActiveEnrollment(
      this.prisma,
      user,
      assignment.courseId,
      organizationId,
    );

    const prior = await this.prisma.assignmentSubmission.findMany({
      where: { assignmentId, studentId: user.sub },
    });

    if (!this.canStudentSubmit(assignment, prior)) {
      throw new BadRequestException('Submission limit reached for this assignment');
    }

    const fileIds = dto.fileIds ?? [];
    if (fileIds.length === 0) {
      throw new BadRequestException('At least one file is required');
    }
    await this.ensureFilesInOrg(assignment.organizationId, fileIds);
    for (const fileId of fileIds) {
      const file = await this.prisma.uploadedFile.findUniqueOrThrow({
        where: { id: fileId },
      });
      if (file.uploadedBy !== user.sub) {
        throw new ForbiddenException('You can only submit files you uploaded');
      }
    }

    const now = new Date();
    const isLate = assignment.dueAt ? now > assignment.dueAt : false;

    return this.prisma.$transaction(async (tx) => {
      const submission = await tx.assignmentSubmission.create({
        data: {
          assignmentId,
          enrollmentId: enrollment.id,
          studentId: user.sub,
          submittedAt: now,
          isLate,
          status: SubmissionStatus.submitted,
        },
      });
      await tx.submissionFile.createMany({
        data: fileIds.map((fileId) => ({ submissionId: submission.id, fileId })),
      });
      return tx.assignmentSubmission.findUniqueOrThrow({
        where: { id: submission.id },
        include: { files: true, grade: true },
      });
    });
  }

  async gradeSubmission(
    user: JwtPayload,
    submissionId: string,
    dto: GradeSubmissionDto,
    organizationId?: string,
  ) {
    const submissionForAudit = await this.getSubmission(user, submissionId, organizationId);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.assignmentGrade.upsert({
        where: { submissionId },
        create: {
          submissionId,
          graderId: user.sub,
          score: dto.score,
          feedback: dto.feedback,
          gradedAt: now,
        },
        update: {
          graderId: user.sub,
          score: dto.score,
          feedback: dto.feedback,
          gradedAt: now,
        },
      });
      await tx.assignmentSubmission.update({
        where: { id: submissionId },
        data: { status: SubmissionStatus.graded },
      });
    });

    await this.audit.log({
      organizationId: submissionForAudit.assignment.organizationId,
      actorId: user.sub,
      action: 'grade.assignment.submission',
      entityType: 'assignment_submission',
      entityId: submissionId,
      metadata: { score: dto.score },
    });

    return this.getSubmission(user, submissionId, organizationId);
  }

  private canStudentSubmit(
    assignment: { allowResubmit: boolean; maxSubmissions: number },
    submissions: { status: SubmissionStatus }[],
  ) {
    if (submissions.length === 0) {
      return true;
    }
    if (submissions.length >= assignment.maxSubmissions) {
      return false;
    }
    if (!assignment.allowResubmit && submissions.length >= 1) {
      return false;
    }
    return true;
  }

  private async findAssignmentForAdmin(
    user: JwtPayload,
    assignmentId: string,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const assignment = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, organizationId: orgId },
      include: assignmentAdminInclude,
    });
    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }
    return assignment;
  }

  private async ensureCourseInOrg(orgId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId: orgId },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }
  }

  private async ensureLessonInCourse(lessonId: string, courseId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, courseId },
    });
    if (!lesson) {
      throw new NotFoundException('Lesson not found in course');
    }
  }

  private async ensureFilesInOrg(orgId: string, fileIds: string[]) {
    const count = await this.prisma.uploadedFile.count({
      where: { id: { in: fileIds }, organizationId: orgId },
    });
    if (count !== fileIds.length) {
      throw new BadRequestException('One or more files were not found');
    }
  }
}
