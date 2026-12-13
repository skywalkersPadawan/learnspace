import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class CreateAssessmentDto {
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
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(60)
  timeLimitSeconds?: number | null;

  @IsInt()
  @Min(0)
  @Max(100)
  passingScorePercent!: number;

  @IsInt()
  @Min(1)
  @Max(100)
  maxAttempts!: number;

  @IsOptional()
  @IsDateString()
  availableAt?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsString()
  status?: string;
}
