import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { BrowseCatalogQueryDto } from './dto/browse-catalog-query.dto';
import { UpdateLessonProgressDto } from './dto/update-lesson-progress.dto';
import { LearningService } from './learning.service';

@ApiTags('learning')
@Controller('learning')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Get('dashboard')
  @RequirePermissions('learning.access')
  dashboard(@CurrentUser() user: JwtPayload, @Query('organizationId') organizationId?: string) {
    return this.learningService.getDashboard(user, organizationId);
  }

  @Get('catalog')
  @RequirePermissions('learning.access')
  catalog(
    @CurrentUser() user: JwtPayload,
    @Query() query: BrowseCatalogQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.browseCatalog(user, query, organizationId);
  }

  @Get('courses/:courseId')
  @RequirePermissions('learning.access')
  courseDetails(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.getCourseDetails(user, courseId, organizationId);
  }

  @Post('courses/:courseId/enroll')
  @RequirePermissions('learning.access')
  selfEnroll(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.selfEnroll(user, courseId, organizationId);
  }

  @Get('courses/:courseId/assessments')
  @RequirePermissions('learning.access')
  courseAssessments(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.listCourseAssessments(user, courseId, organizationId);
  }

  @Get('courses/:courseId/assignments')
  @RequirePermissions('learning.access')
  courseAssignments(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.listCourseAssignments(user, courseId, organizationId);
  }

  @Get('courses/:courseId/player')
  @RequirePermissions('learning.access')
  playerOutline(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.getPlayerOutline(user, courseId, organizationId);
  }

  @Get('lessons/:lessonId')
  @RequirePermissions('learning.access')
  lesson(
    @CurrentUser() user: JwtPayload,
    @Param('lessonId') lessonId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.getLesson(user, lessonId, organizationId);
  }

  @Patch('lessons/:lessonId/progress')
  @RequirePermissions('learning.access')
  updateProgress(
    @CurrentUser() user: JwtPayload,
    @Param('lessonId') lessonId: string,
    @Body() dto: UpdateLessonProgressDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.learningService.updateLessonProgress(user, lessonId, dto, organizationId);
  }
}
