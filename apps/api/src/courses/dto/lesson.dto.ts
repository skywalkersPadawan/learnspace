import { LessonType, LessonVisibility } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateLessonDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(3)
  description!: string;

  @IsEnum(LessonType)
  type!: LessonType;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsUUID()
  videoFileId?: string;

  @IsOptional()
  @IsUUID()
  documentFileId?: string;

  @IsOptional()
  @IsUrl()
  externalUrl?: string;

  @IsOptional()
  @IsEnum(LessonVisibility)
  visibility?: LessonVisibility;
}

export class UpdateLessonDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  description?: string;

  @IsOptional()
  @IsEnum(LessonType)
  type?: LessonType;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsUUID()
  videoFileId?: string | null;

  @IsOptional()
  @IsUUID()
  documentFileId?: string | null;

  @IsOptional()
  @IsUrl()
  externalUrl?: string | null;

  @IsOptional()
  @IsEnum(LessonVisibility)
  visibility?: LessonVisibility;
}