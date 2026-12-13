import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AssignmentsService } from './assignments.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { GradeSubmissionDto } from './dto/grade-submission.dto';
import { ListAssignmentsQueryDto } from './dto/list-assignments-query.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@ApiTags('assignments')
@Controller('assignments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get()
  @RequirePermissions('courses.read')
  list(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListAssignmentsQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.listAdmin(user, query, organizationId);
  }

  @Post()
  @RequirePermissions('courses.manage')
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateAssignmentDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.create(user, dto, organizationId);
  }

  @Get('submissions/:submissionId')
  @RequirePermissions('grades.read')
  getSubmission(
    @CurrentUser() user: JwtPayload,
    @Param('submissionId') submissionId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.getSubmission(user, submissionId, organizationId);
  }

  @Post('submissions/:submissionId/grade')
  @RequirePermissions('grades.write')
  gradeSubmission(
    @CurrentUser() user: JwtPayload,
    @Param('submissionId') submissionId: string,
    @Body() dto: GradeSubmissionDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.gradeSubmission(user, submissionId, dto, organizationId);
  }

  @Get(':assignmentId')
  @RequirePermissions('courses.read')
  getOne(
    @CurrentUser() user: JwtPayload,
    @Param('assignmentId') assignmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.getAdmin(user, assignmentId, organizationId);
  }

  @Patch(':assignmentId')
  @RequirePermissions('courses.manage')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpdateAssignmentDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.update(user, assignmentId, dto, organizationId);
  }

  @Get(':assignmentId/submissions')
  @RequirePermissions('grades.read')
  listSubmissions(
    @CurrentUser() user: JwtPayload,
    @Param('assignmentId') assignmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.listSubmissions(user, assignmentId, organizationId);
  }

  @Get(':assignmentId/student')
  @RequirePermissions('learning.access')
  studentOverview(
    @CurrentUser() user: JwtPayload,
    @Param('assignmentId') assignmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.getStudentAssignment(user, assignmentId, organizationId);
  }

  @Post(':assignmentId/submit')
  @RequirePermissions('learning.access')
  submit(
    @CurrentUser() user: JwtPayload,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: SubmitAssignmentDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.assignmentsService.submit(user, assignmentId, dto, organizationId);
  }
}
