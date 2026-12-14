import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CertificatesService } from './certificates.service';

@ApiTags('public')
@Controller('public/certificates')
export class PublicCertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get(':publicToken')
  verify(@Param('publicToken') publicToken: string) {
    return this.certificatesService.getPublicVerification(publicToken);
  }
}
