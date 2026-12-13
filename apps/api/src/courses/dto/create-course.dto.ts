import { CourseDifficulty, CourseStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateCourseDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(10)
  description!: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsUUID()
  instructorId!: string;

  @IsEnum(CourseDifficulty)
  difficulty!: CourseDifficulty;

  @IsInt()
  @Min(1)
  durationMinutes!: number;

  @IsString()
  @MinLength(3)
  objectives!: string;

  @IsString()
  prerequisites!: string;

  @IsOptional()
  @IsEnum(CourseStatus)
  status?: CourseStatus;

  @IsOptional()
  @IsBoolean()
  enrollmentOpen?: boolean;

  @IsOptional()
  @IsUUID()
  thumbnailFileId?: string;
}
