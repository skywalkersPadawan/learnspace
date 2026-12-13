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
import { CoursesService } from './courses.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { CreateLessonDto, UpdateLessonDto } from './dto/lesson.dto';
import { ListCoursesQueryDto } from './dto/list-courses-query.dto';
import {
  CreateSectionDto,
  ReorderLessonsDto,
  ReorderSectionsDto,
  UpdateSectionDto,
} from './dto/section.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@ApiTags('courses')
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get('course-categories')
  @RequirePermissions('courses.read')
  listCategories(
    @CurrentUser() user: JwtPayload,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.listCategories(user, organizationId);
  }

  @Post('course-categories')
  @RequirePermissions('courses.manage')
  createCategory(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateCategoryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.createCategory(user, dto, organizationId);
  }

  @Get('courses')
  @RequirePermissions('courses.read')
  listCourses(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListCoursesQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.listCourses(user, query, organizationId);
  }

  @Post('courses')
  @RequirePermissions('courses.manage')
  createCourse(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateCourseDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.createCourse(user, dto, organizationId);
  }

  @Get('courses/:courseId')
  @RequirePermissions('courses.read')
  getCourse(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.getCourse(user, courseId, organizationId);
  }

  @Patch('courses/:courseId')
  @RequirePermissions('courses.manage')
  updateCourse(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Body() dto: UpdateCourseDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.updateCourse(user, courseId, dto, organizationId);
  }

  @Post('courses/:courseId/sections')
  @RequirePermissions('courses.manage')
  createSection(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Body() dto: CreateSectionDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.createSection(user, courseId, dto, organizationId);
  }

  @Post('courses/:courseId/sections/reorder')
  @RequirePermissions('courses.manage')
  reorderSections(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Body() dto: ReorderSectionsDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.reorderSections(user, courseId, dto, organizationId);
  }

  @Post('courses/:courseId/lessons/reorder')
  @RequirePermissions('courses.manage')
  reorderLessons(
    @CurrentUser() user: JwtPayload,
    @Param('courseId') courseId: string,
    @Body() dto: ReorderLessonsDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.reorderLessons(user, courseId, dto, organizationId);
  }

  @Patch('sections/:sectionId')
  @RequirePermissions('courses.manage')
  updateSection(
    @CurrentUser() user: JwtPayload,
    @Param('sectionId') sectionId: string,
    @Body() dto: UpdateSectionDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.updateSection(user, sectionId, dto, organizationId);
  }

  @Delete('sections/:sectionId')
  @RequirePermissions('courses.manage')
  deleteSection(
    @CurrentUser() user: JwtPayload,
    @Param('sectionId') sectionId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.deleteSection(user, sectionId, organizationId);
  }

  @Post('sections/:sectionId/lessons')
  @RequirePermissions('courses.manage')
  createLesson(
    @CurrentUser() user: JwtPayload,
    @Param('sectionId') sectionId: string,
    @Body() dto: CreateLessonDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.createLesson(user, sectionId, dto, organizationId);
  }

  @Patch('lessons/:lessonId')
  @RequirePermissions('courses.manage')
  updateLesson(
    @CurrentUser() user: JwtPayload,
    @Param('lessonId') lessonId: string,
    @Body() dto: UpdateLessonDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.updateLesson(user, lessonId, dto, organizationId);
  }

  @Delete('lessons/:lessonId')
  @RequirePermissions('courses.manage')
  deleteLesson(
    @CurrentUser() user: JwtPayload,
    @Param('lessonId') lessonId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.coursesService.deleteLesson(user, lessonId, organizationId);
  }
}
