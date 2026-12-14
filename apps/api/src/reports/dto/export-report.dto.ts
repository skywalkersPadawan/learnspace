import { IsIn, IsISO8601, IsOptional, IsString, IsUUID } from 'class-validator';

export class ExportReportDto {
  @IsIn(['enrollments', 'completions', 'certificates', 'assessments', 'assignments'])
  reportKey!:
    | 'enrollments'
    | 'completions'
    | 'certificates'
    | 'assessments'
    | 'assignments';

  @IsIn(['csv', 'xlsx', 'pdf'])
  format!: 'csv' | 'xlsx' | 'pdf';

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @IsUUID()
  courseId?: string;

  @IsOptional()
  @IsUUID()
  instructorId?: string;
}