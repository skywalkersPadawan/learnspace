import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateSectionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;
}

export class UpdateSectionDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;
}

export class ReorderSectionsDto {
  @IsArray()
  @IsUUID('4', { each: true })
  sectionIds!: string[];
}

class ReorderLessonItemDto {
  @IsUUID()
  id!: string;

  @IsUUID()
  sectionId!: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  position!: number;
}

export class ReorderLessonsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderLessonItemDto)
  lessons!: ReorderLessonItemDto[];
}
