import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
} from 'class-validator';

export class CreateAssignmentDto {
  @IsUUID()
  courseId!: string;

  @IsOptional()
  @IsUUID()
  lessonId?: string;

  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  instructions!: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsBoolean()
  allowResubmit?: boolean;

  @IsInt()
  @Min(1)
  maxSubmissions!: number;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attachmentFileIds?: string[];
}
