import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AssessmentsService } from './assessments.service';
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { GradeShortAnswerDto } from './dto/grade-short-answer.dto';
import { ListAssessmentsQueryDto } from './dto/list-assessments-query.dto';
import { SubmitAttemptDto } from './dto/submit-attempt.dto';
import { UpdateAssessmentDto } from './dto/update-assessment.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';

@ApiTags('assessments')
@Controller('assessments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get()
  @RequirePermissions('courses.read')
  list(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListAssessmentsQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.listAdmin(user, query, organizationId);
  }

  @Post()
  @RequirePermissions('courses.manage')
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateAssessmentDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.create(user, dto, organizationId);
  }

  @Patch('questions/:questionId')
  @RequirePermissions('courses.manage')
  updateQuestion(
    @CurrentUser() user: JwtPayload,
    @Param('questionId') questionId: string,
    @Body() dto: UpdateQuestionDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.updateQuestion(user, questionId, dto, organizationId);
  }

  @Delete('questions/:questionId')
  @RequirePermissions('courses.manage')
  deleteQuestion(
    @CurrentUser() user: JwtPayload,
    @Param('questionId') questionId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.deleteQuestion(user, questionId, organizationId);
  }

  @Get('attempts/:attemptId/review')
  @RequirePermissions('grades.read')
  reviewAttempt(
    @CurrentUser() user: JwtPayload,
    @Param('attemptId') attemptId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.getAttemptForGrader(user, attemptId, organizationId);
  }

  @Get('attempts/:attemptId')
  @RequirePermissions('learning.access')
  getAttempt(
    @CurrentUser() user: JwtPayload,
    @Param('attemptId') attemptId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.getAttemptForStudent(user, attemptId, organizationId);
  }

  @Post('attempts/:attemptId/submit')
  @RequirePermissions('learning.access')
  submitAttempt(
    @CurrentUser() user: JwtPayload,
    @Param('attemptId') attemptId: string,
    @Body() dto: SubmitAttemptDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.submitAttempt(user, attemptId, dto, organizationId);
  }

  @Post('attempts/:attemptId/grade')
  @RequirePermissions('grades.write')
  gradeShortAnswer(
    @CurrentUser() user: JwtPayload,
    @Param('attemptId') attemptId: string,
    @Body() dto: GradeShortAnswerDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.gradeShortAnswer(user, attemptId, dto, organizationId);
  }

  @Get(':assessmentId')
  @RequirePermissions('courses.read')
  getOne(
    @CurrentUser() user: JwtPayload,
    @Param('assessmentId') assessmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.getAdmin(user, assessmentId, organizationId);
  }

  @Patch(':assessmentId')
  @RequirePermissions('courses.manage')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('assessmentId') assessmentId: string,
    @Body() dto: UpdateAssessmentDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.update(user, assessmentId, dto, organizationId);
  }

  @Post(':assessmentId/questions')
  @RequirePermissions('courses.manage')
  addQuestion(
    @CurrentUser() user: JwtPayload,
    @Param('assessmentId') assessmentId: string,
    @Body() dto: CreateQuestionDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.addQuestion(user, assessmentId, dto, organizationId);
  }

  @Get(':assessmentId/attempts')
  @RequirePermissions('grades.read')
  listAttempts(
    @CurrentUser() user: JwtPayload,
    @Param('assessmentId') assessmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.listAttemptsForAssessment(user, assessmentId, organizationId);
  }

  @Get(':assessmentId/student')
  @RequirePermissions('learning.access')
  studentOverview(
    @CurrentUser() user: JwtPayload,
    @Param('assessmentId') assessmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.getStudentAssessment(user, assessmentId, organizationId);
  }

  @Post(':assessmentId/attempts')
  @RequirePermissions('learning.access')
  startAttempt(
    @CurrentUser() user: JwtPayload,
    @Param('assessmentId') assessmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assessmentsService.startAttempt(user, assessmentId, organizationId);
  }
}
