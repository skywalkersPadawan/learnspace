import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

const AUDIENCES = ['organization', 'course_students', 'instructors'] as const;

export class CreateAnnouncementDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  @MinLength(1)
  body!: string;

  @IsIn(AUDIENCES)
  audience!: (typeof AUDIENCES)[number];

  @IsOptional()
  @IsUUID()
  courseId?: string;

  @IsOptional()
  @IsDateString()
  publishAt?: string;
}
