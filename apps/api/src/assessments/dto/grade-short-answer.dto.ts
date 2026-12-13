import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class GradeShortAnswerDto {
  @IsUUID()
  questionId!: string;

  @IsInt()
  @Min(0)
  pointsAwarded!: number;

  @IsBoolean()
  isCorrect!: boolean;

  @IsOptional()
  @IsString()
  feedback?: string;
}
