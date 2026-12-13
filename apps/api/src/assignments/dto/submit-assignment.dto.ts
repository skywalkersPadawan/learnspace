import { IsArray, IsOptional, IsUUID } from 'class-validator';

export class SubmitAssignmentDto {
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  fileIds?: string[];
}
