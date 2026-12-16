import { Controller, Get, Param } from '@nestjs/common';
import { RateLimit } from '../common/rate-limit/rate-limit.decorator';
import { ApiTags } from '@nestjs/swagger';
import { CertificatesService } from './certificates.service';

@ApiTags('public')
@Controller('public/certificates')
export class PublicCertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get(':publicToken')
  @RateLimit({ limit: 60, windowMs: 60_000, bucket: 'public:certificate-verify' })
  verify(@Param('publicToken') publicToken: string) {
    return this.certificatesService.getPublicVerification(publicToken);
  }
}
