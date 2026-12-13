import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { FilesService } from './files.service';

@ApiTags('files')
@Controller('files')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('upload')
  @RequirePermissions('courses.manage')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  upload(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file: Express.Multer.File,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.filesService.uploadFile(user, file, organizationId);
  }

  @Get(':fileId')
  @RequirePermissions('courses.read')
  metadata(
    @CurrentUser() user: JwtPayload,
    @Param('fileId') fileId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.filesService.getFileMetadata(user, fileId, organizationId);
  }

  @Get(':fileId/download-url')
  @RequirePermissions('courses.read')
  downloadUrl(
    @CurrentUser() user: JwtPayload,
    @Param('fileId') fileId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.filesService.getDownloadUrl(user, fileId, organizationId);
  }
}
