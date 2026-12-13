import { IsBoolean, IsInt, IsString, Min, MinLength } from 'class-validator';

export class QuestionOptionDto {
  @IsString()
  @MinLength(1)
  label!: string;

  @IsBoolean()
  isCorrect!: boolean;

  @IsInt()
  @Min(0)
  position!: number;
}
