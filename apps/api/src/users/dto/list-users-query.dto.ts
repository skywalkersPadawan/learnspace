import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class ListUsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['student', 'instructor', 'org_admin'])
  role?: 'student' | 'instructor' | 'org_admin';

  @IsOptional()
  @IsString()
  search?: string;
}
