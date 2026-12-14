import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttemptStatus, Prisma, QuestionType } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { requireActiveEnrollment } from '../common/enrollment.util';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { computeAttemptScore, gradeObjectiveAnswer, shuffleArray } from './assessment-grading.util';
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { GradeShortAnswerDto } from './dto/grade-short-answer.dto';
import { ListAssessmentsQueryDto } from './dto/list-assessments-query.dto';
import { SubmitAttemptDto } from './dto/submit-attempt.dto';
import { UpdateAssessmentDto } from './dto/update-assessment.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';

const assessmentAdminInclude = {
  course: { select: { id: true, title: true } },
  lesson: { select: { id: true, title: true } },
  questions: {
    orderBy: { position: 'asc' },
    include: { options: { orderBy: { position: 'asc' } } },
  },
  _count: { select: { attempts: true } },
} satisfies Prisma.AssessmentInclude;

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listAdmin(user: JwtPayload, query: ListAssessmentsQueryDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(query.page, query.pageSize);
    const where: Prisma.AssessmentWhereInput = { organizationId: orgId };
    if (query.courseId) where.courseId = query.courseId;
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      this.prisma.assessment.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        include: {
          course: { select: { id: true, title: true } },
          _count: { select: { questions: true, attempts: true } },
        },
      }),
      this.prisma.assessment.count({ where }),
    ]);

    return {
      items,
      page: query.page ?? 1,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async getAdmin(user: JwtPayload, assessmentId: string, organizationId?: string) {
    const assessment = await this.findAssessmentForAdmin(user, assessmentId, organizationId);
    return assessment;
  }

  async create(user: JwtPayload, dto: CreateAssessmentDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.ensureCourseInOrg(orgId, dto.courseId);
    if (dto.lessonId) {
      await this.ensureLessonInCourse(dto.lessonId, dto.courseId);
    }

    return this.prisma.assessment.create({
      data: {
        organizationId: orgId,
        courseId: dto.courseId,
        lessonId: dto.lessonId,
        title: dto.title,
        instructions: dto.instructions,
        timeLimitSeconds: dto.timeLimitSeconds,
        passingScorePercent: dto.passingScorePercent,
        maxAttempts: dto.maxAttempts,
        availableAt: dto.availableAt ? new Date(dto.availableAt) : undefined,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
        shuffleQuestions: dto.shuffleQuestions ?? false,
        status: dto.status ?? 'draft',
      },
      include: assessmentAdminInclude,
    });
  }

  async update(
    user: JwtPayload,
    assessmentId: string,
    dto: UpdateAssessmentDto,
    organizationId?: string,
  ) {
    const existing = await this.findAssessmentForAdmin(user, assessmentId, organizationId);
    if (dto.courseId && dto.courseId !== existing.courseId) {
      await this.ensureCourseInOrg(existing.organizationId, dto.courseId);
    }
    const courseId = dto.courseId ?? existing.courseId;
    if (dto.lessonId) {
      await this.ensureLessonInCourse(dto.lessonId, courseId);
    }

    return this.prisma.assessment.update({
      where: { id: assessmentId },
      data: {
        ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
        ...(dto.lessonId !== undefined ? { lessonId: dto.lessonId } : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.instructions !== undefined ? { instructions: dto.instructions } : {}),
        ...(dto.timeLimitSeconds !== undefined ? { timeLimitSeconds: dto.timeLimitSeconds } : {}),
        ...(dto.passingScorePercent !== undefined
          ? { passingScorePercent: dto.passingScorePercent }
          : {}),
        ...(dto.maxAttempts !== undefined ? { maxAttempts: dto.maxAttempts } : {}),
        ...(dto.availableAt !== undefined
          ? { availableAt: dto.availableAt ? new Date(dto.availableAt) : null }
          : {}),
        ...(dto.dueAt !== undefined ? { dueAt: dto.dueAt ? new Date(dto.dueAt) : null } : {}),
        ...(dto.shuffleQuestions !== undefined ? { shuffleQuestions: dto.shuffleQuestions } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: assessmentAdminInclude,
    });
  }

  async addQuestion(
    user: JwtPayload,
    assessmentId: string,
    dto: CreateQuestionDto,
    organizationId?: string,
  ) {
    await this.findAssessmentForAdmin(user, assessmentId, organizationId);
    this.validateQuestionPayload(dto);

    return this.prisma.$transaction(async (tx) => {
      const question = await tx.question.create({
        data: {
          assessmentId,
          type: dto.type,
          prompt: dto.prompt,
          position: dto.position,
          points: dto.points,
        },
      });
      if (dto.options?.length) {
        await tx.questionOption.createMany({
          data: dto.options.map((o) => ({
            questionId: question.id,
            label: o.label,
            isCorrect: o.isCorrect,
            position: o.position,
          })),
        });
      }
      return tx.question.findUniqueOrThrow({
        where: { id: question.id },
        include: { options: { orderBy: { position: 'asc' } } },
      });
    });
  }

  async updateQuestion(
    user: JwtPayload,
    questionId: string,
    dto: UpdateQuestionDto,
    organizationId?: string,
  ) {
    const question = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: { assessment: true, options: true },
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    await this.findAssessmentForAdmin(user, question.assessmentId, organizationId);
    if (dto.type || dto.options) {
      this.validateQuestionPayload({
        type: dto.type ?? question.type,
        prompt: dto.prompt ?? question.prompt,
        position: dto.position ?? question.position,
        points: dto.points ?? question.points,
        options: dto.options,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.question.update({
        where: { id: questionId },
        data: {
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.prompt !== undefined ? { prompt: dto.prompt } : {}),
          ...(dto.position !== undefined ? { position: dto.position } : {}),
          ...(dto.points !== undefined ? { points: dto.points } : {}),
        },
      });
      if (dto.options) {
        await tx.questionOption.deleteMany({ where: { questionId } });
        await tx.questionOption.createMany({
          data: dto.options.map((o) => ({
            questionId,
            label: o.label,
            isCorrect: o.isCorrect,
            position: o.position,
          })),
        });
      }
      return tx.question.findUniqueOrThrow({
        where: { id: questionId },
        include: { options: { orderBy: { position: 'asc' } } },
      });
    });
  }

  async deleteQuestion(user: JwtPayload, questionId: string, organizationId?: string) {
    const question = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: { assessment: true },
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    await this.findAssessmentForAdmin(user, question.assessmentId, organizationId);
    await this.prisma.question.delete({ where: { id: questionId } });
    return { deleted: true };
  }

  async listAttemptsForAssessment(user: JwtPayload, assessmentId: string, organizationId?: string) {
    await this.findAssessmentForAdmin(user, assessmentId, organizationId);
    return this.prisma.assessmentAttempt.findMany({
      where: { assessmentId },
      orderBy: [{ studentId: 'asc' }, { attemptNumber: 'desc' }],
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });
  }

  async getStudentAssessment(user: JwtPayload, assessmentId: string, organizationId?: string) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        course: { select: { id: true, title: true } },
        questions: {
          orderBy: { position: 'asc' },
          include: { options: { orderBy: { position: 'asc' } } },
        },
      },
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found');
    }
    const orgId = resolveOrganizationId(user, organizationId);
    if (assessment.organizationId !== orgId) {
      throw new NotFoundException('Assessment not found');
    }
    if (assessment.status !== 'published') {
      throw new ForbiddenException('This assessment is not available');
    }

    await requireActiveEnrollment(this.prisma, user, assessment.courseId, organizationId);
    this.assertAssessmentSchedule(assessment, 'view');

    const attempts = await this.prisma.assessmentAttempt.findMany({
      where: { assessmentId, studentId: user.sub },
      orderBy: { attemptNumber: 'asc' },
      select: {
        id: true,
        attemptNumber: true,
        status: true,
        scorePercent: true,
        passed: true,
        startedAt: true,
        submittedAt: true,
        gradedAt: true,
      },
    });

    const inProgress = attempts.find((a) => a.status === AttemptStatus.in_progress);
    const completedCount = attempts.filter((a) => a.status !== AttemptStatus.in_progress).length;

    return {
      assessment: {
        id: assessment.id,
        courseId: assessment.courseId,
        title: assessment.title,
        instructions: assessment.instructions,
        timeLimitSeconds: assessment.timeLimitSeconds,
        passingScorePercent: assessment.passingScorePercent,
        maxAttempts: assessment.maxAttempts,
        availableAt: assessment.availableAt,
        dueAt: assessment.dueAt,
        shuffleQuestions: assessment.shuffleQuestions,
        questionCount: assessment.questions.length,
      },
      course: assessment.course,
      attempts,
      inProgressAttemptId: inProgress?.id ?? null,
      attemptsRemaining: Math.max(0, assessment.maxAttempts - completedCount),
      canStartNew:
        !inProgress &&
        completedCount < assessment.maxAttempts &&
        this.assertAssessmentSchedule(assessment, 'start', true),
    };
  }

  async startAttempt(user: JwtPayload, assessmentId: string, organizationId?: string) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        questions: {
          orderBy: { position: 'asc' },
          include: { options: { orderBy: { position: 'asc' } } },
        },
      },
    });
    if (!assessment || assessment.status !== 'published') {
      throw new NotFoundException('Assessment not found');
    }

    const enrollment = await requireActiveEnrollment(
      this.prisma,
      user,
      assessment.courseId,
      organizationId,
    );
    this.assertAssessmentSchedule(assessment, 'start');

    const existingInProgress = await this.prisma.assessmentAttempt.findFirst({
      where: {
        assessmentId,
        studentId: user.sub,
        status: AttemptStatus.in_progress,
      },
    });
    if (existingInProgress) {
      return this.buildAttemptTakeView(assessment, existingInProgress.id, user);
    }

    const submittedCount = await this.prisma.assessmentAttempt.count({
      where: {
        assessmentId,
        studentId: user.sub,
        status: { not: AttemptStatus.in_progress },
      },
    });
    if (submittedCount >= assessment.maxAttempts) {
      throw new BadRequestException('Maximum attempts reached for this assessment');
    }

    const attempt = await this.prisma.assessmentAttempt.create({
      data: {
        assessmentId,
        enrollmentId: enrollment.id,
        studentId: user.sub,
        attemptNumber: submittedCount + 1,
        status: AttemptStatus.in_progress,
        startedAt: new Date(),
      },
    });

    return this.buildAttemptTakeView(assessment, attempt.id, user);
  }

  async getAttemptForStudent(user: JwtPayload, attemptId: string, organizationId?: string) {
    const attempt = await this.findStudentAttempt(user, attemptId, organizationId);
    if (attempt.status !== AttemptStatus.in_progress) {
      const full = await this.prisma.assessmentAttempt.findUniqueOrThrow({
        where: { id: attemptId },
        include: {
          assessment: true,
          answers: { include: { question: { include: { options: true } } } },
        },
      });
      return this.formatAttemptResult(full);
    }

    const assessment = await this.prisma.assessment.findUniqueOrThrow({
      where: { id: attempt.assessmentId },
      include: {
        questions: {
          orderBy: { position: 'asc' },
          include: { options: { orderBy: { position: 'asc' } } },
        },
      },
    });

    return this.buildAttemptTakeView(assessment, attempt.id, user, attempt.answers);
  }

  async submitAttempt(
    user: JwtPayload,
    attemptId: string,
    dto: SubmitAttemptDto,
    organizationId?: string,
  ) {
    const attempt = await this.findStudentAttempt(user, attemptId, organizationId);
    if (attempt.status !== AttemptStatus.in_progress) {
      throw new BadRequestException('This attempt has already been submitted');
    }

    const assessment = await this.prisma.assessment.findUniqueOrThrow({
      where: { id: attempt.assessmentId },
      include: {
        questions: {
          orderBy: { position: 'asc' },
          include: { options: { orderBy: { position: 'asc' } } },
        },
      },
    });
    this.assertAssessmentSchedule(assessment, 'submit');

    if (assessment.timeLimitSeconds) {
      const deadline = new Date(attempt.startedAt.getTime() + assessment.timeLimitSeconds * 1000);
      if (new Date() > deadline) {
        throw new BadRequestException('Time limit exceeded for this attempt');
      }
    }

    const questions = assessment.questions;
    const questionIds = new Set(questions.map((q) => q.id));
    for (const answer of dto.answers) {
      if (!questionIds.has(answer.questionId)) {
        throw new BadRequestException(`Unknown question ${answer.questionId}`);
      }
    }

    const now = new Date();
    const gradedAnswers = dto.answers.map((input) => {
      const question = questions.find((q) => q.id === input.questionId)!;
      if (question.type === QuestionType.short_answer) {
        return {
          questionId: question.id,
          selectedOptionIds: null,
          textAnswer: input.textAnswer?.trim() || null,
          isCorrect: null,
          pointsAwarded: null,
          graderId: null,
          feedback: null,
        };
      }
      const graded = gradeObjectiveAnswer(question, input);
      return {
        questionId: question.id,
        selectedOptionIds: input.selectedOptionIds ?? [],
        textAnswer: null,
        isCorrect: graded.isCorrect,
        pointsAwarded: graded.pointsAwarded,
        graderId: null,
        feedback: null,
      };
    });

    const hasPendingShort = gradedAnswers.some(
      (a) => questions.find((q) => q.id === a.questionId)?.type === QuestionType.short_answer,
    );

    const { scorePercent } = computeAttemptScore(
      questions,
      gradedAnswers.map((a) => ({
        questionId: a.questionId,
        pointsAwarded: a.pointsAwarded,
      })),
    );

    const objectiveComplete = !hasPendingShort;
    const passed = objectiveComplete ? scorePercent >= assessment.passingScorePercent : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const row of gradedAnswers) {
        await tx.submittedAnswer.upsert({
          where: {
            attemptId_questionId: {
              attemptId,
              questionId: row.questionId,
            },
          },
          create: {
            attemptId,
            questionId: row.questionId,
            selectedOptionIds: row.selectedOptionIds ?? undefined,
            textAnswer: row.textAnswer,
            isCorrect: row.isCorrect,
            pointsAwarded: row.pointsAwarded,
          },
          update: {
            selectedOptionIds: row.selectedOptionIds ?? undefined,
            textAnswer: row.textAnswer,
            isCorrect: row.isCorrect,
            pointsAwarded: row.pointsAwarded,
          },
        });
      }

      return tx.assessmentAttempt.update({
        where: { id: attemptId },
        data: {
          status: objectiveComplete ? AttemptStatus.graded : AttemptStatus.submitted,
          scorePercent: objectiveComplete ? scorePercent : null,
          passed,
          submittedAt: now,
          gradedAt: objectiveComplete ? now : null,
        },
        include: {
          assessment: true,
          answers: { include: { question: { include: { options: true } } } },
        },
      });
    });

    return this.formatAttemptResult(updated);
  }

  async getAttemptForGrader(user: JwtPayload, attemptId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const attempt = await this.prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessment: { include: { questions: { include: { options: true } } } },
        student: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        answers: {
          include: {
            question: { include: { options: { orderBy: { position: 'asc' } } } },
          },
        },
      },
    });
    if (!attempt || attempt.assessment.organizationId !== orgId) {
      throw new NotFoundException('Attempt not found');
    }
    return attempt;
  }

  async gradeShortAnswer(
    user: JwtPayload,
    attemptId: string,
    dto: GradeShortAnswerDto,
    organizationId?: string,
  ) {
    const attempt = await this.getAttemptForGrader(user, attemptId, organizationId);
    if (attempt.status === AttemptStatus.in_progress) {
      throw new BadRequestException('Attempt is still in progress');
    }

    const question = attempt.assessment.questions.find((q) => q.id === dto.questionId);
    if (!question || question.type !== QuestionType.short_answer) {
      throw new BadRequestException('Question is not a short answer item');
    }
    if (dto.pointsAwarded > question.points) {
      throw new BadRequestException('Points exceed the question maximum');
    }

    const now = new Date();
    await this.prisma.submittedAnswer.upsert({
      where: {
        attemptId_questionId: { attemptId, questionId: dto.questionId },
      },
      create: {
        attemptId,
        questionId: dto.questionId,
        isCorrect: dto.isCorrect,
        pointsAwarded: dto.pointsAwarded,
        feedback: dto.feedback,
        graderId: user.sub,
      },
      update: {
        isCorrect: dto.isCorrect,
        pointsAwarded: dto.pointsAwarded,
        feedback: dto.feedback,
        graderId: user.sub,
      },
    });

    const refreshed = await this.prisma.assessmentAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: {
        assessment: { include: { questions: true } },
        answers: true,
      },
    });

    const { scorePercent } = computeAttemptScore(refreshed.assessment.questions, refreshed.answers);
    const pendingShort = refreshed.answers.some((a) => {
      const q = refreshed.assessment.questions.find((qq) => qq.id === a.questionId);
      return q?.type === QuestionType.short_answer && a.pointsAwarded === null;
    });

    await this.prisma.assessmentAttempt.update({
      where: { id: attemptId },
      data: {
        status: pendingShort ? AttemptStatus.submitted : AttemptStatus.graded,
        scorePercent: pendingShort ? null : scorePercent,
        passed: pendingShort ? null : scorePercent >= refreshed.assessment.passingScorePercent,
        gradedAt: pendingShort ? null : now,
      },
    });

    await this.audit.log({
      organizationId: attempt.assessment.organizationId,
      actorId: user.sub,
      action: 'grade.assessment.short_answer',
      entityType: 'assessment_attempt',
      entityId: attemptId,
      metadata: { questionId: dto.questionId, pointsAwarded: dto.pointsAwarded },
    });

    return this.getAttemptForGrader(user, attemptId, organizationId);
  }

  private async buildAttemptTakeView(
    assessment: Prisma.AssessmentGetPayload<{
      include: {
        questions: { include: { options: true } };
      };
    }>,
    attemptId: string,
    user: JwtPayload,
    savedAnswers?: { questionId: string; selectedOptionIds: unknown; textAnswer: string | null }[],
  ) {
    let questions = [...assessment.questions];
    if (assessment.shuffleQuestions) {
      questions = shuffleArray(questions);
    }

    const answerMap = new Map(
      (savedAnswers ?? []).map((a) => [
        a.questionId,
        {
          selectedOptionIds: (a.selectedOptionIds as string[] | null) ?? [],
          textAnswer: a.textAnswer,
        },
      ]),
    );

    return {
      attemptId,
      startedAt: (
        await this.prisma.assessmentAttempt.findUniqueOrThrow({ where: { id: attemptId } })
      ).startedAt,
      timeLimitSeconds: assessment.timeLimitSeconds,
      passingScorePercent: assessment.passingScorePercent,
      title: assessment.title,
      instructions: assessment.instructions,
      questions: questions.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        options: q.options.map((o) => ({
          id: o.id,
          label: o.label,
          position: o.position,
        })),
        savedAnswer: answerMap.get(q.id) ?? null,
      })),
    };
  }

  private formatAttemptResult(
    attempt: Prisma.AssessmentAttemptGetPayload<{
      include: {
        assessment: true;
        answers: { include: { question: { include: { options: true } } } };
      };
    }>,
  ) {
    return {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      scorePercent: attempt.scorePercent,
      passed: attempt.passed,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      gradedAt: attempt.gradedAt,
      passingScorePercent: attempt.assessment.passingScorePercent,
      answers: attempt.answers.map((a) => ({
        questionId: a.questionId,
        prompt: a.question.prompt,
        type: a.question.type,
        points: a.question.points,
        selectedOptionIds: a.selectedOptionIds,
        textAnswer: a.textAnswer,
        isCorrect: a.isCorrect,
        pointsAwarded: a.pointsAwarded,
        feedback: a.feedback,
        options: a.question.options,
      })),
    };
  }

  private async findStudentAttempt(user: JwtPayload, attemptId: string, organizationId?: string) {
    const attempt = await this.prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: { answers: true },
    });
    if (!attempt || attempt.studentId !== user.sub) {
      throw new NotFoundException('Attempt not found');
    }
    const orgId = resolveOrganizationId(user, organizationId);
    const assessment = await this.prisma.assessment.findUniqueOrThrow({
      where: { id: attempt.assessmentId },
    });
    if (assessment.organizationId !== orgId) {
      throw new NotFoundException('Attempt not found');
    }
    await requireActiveEnrollment(this.prisma, user, assessment.courseId, organizationId);
    return attempt;
  }

  private assertAssessmentSchedule(
    assessment: {
      availableAt: Date | null;
      dueAt: Date | null;
    },
    mode: 'view' | 'start' | 'submit',
    soft = false,
  ): boolean {
    const now = new Date();
    if (assessment.availableAt && now < assessment.availableAt) {
      if (soft) return false;
      throw new ForbiddenException('This assessment is not available yet');
    }
    if ((mode === 'start' || mode === 'view') && assessment.dueAt && now > assessment.dueAt) {
      if (soft) return false;
      throw new ForbiddenException('The due date for this assessment has passed');
    }
    if (soft) return true;
    return true;
  }

  private validateQuestionPayload(dto: {
    type: QuestionType;
    prompt: string;
    position: number;
    points: number;
    options?: { label: string; isCorrect: boolean; position: number }[];
  }) {
    if (dto.type === QuestionType.short_answer) {
      return;
    }
    if (!dto.options?.length) {
      throw new BadRequestException('Objective questions require at least one option');
    }
    const correctCount = dto.options.filter((o) => o.isCorrect).length;
    if (dto.type === QuestionType.single_choice || dto.type === QuestionType.true_false) {
      if (correctCount !== 1) {
        throw new BadRequestException('Single choice questions need exactly one correct option');
      }
    }
    if (dto.type === QuestionType.multiple_select && correctCount < 1) {
      throw new BadRequestException('Multiple select questions need at least one correct option');
    }
  }

  private async findAssessmentForAdmin(
    user: JwtPayload,
    assessmentId: string,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const assessment = await this.prisma.assessment.findFirst({
      where: { id: assessmentId, organizationId: orgId },
      include: assessmentAdminInclude,
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found');
    }
    return assessment;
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
}
