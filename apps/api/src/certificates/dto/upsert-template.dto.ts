import { IsBoolean, IsObject, IsOptional, IsString, MinLength } from 'class-validator';

export class UpsertCertificateTemplateDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsObject()
  layout!: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
