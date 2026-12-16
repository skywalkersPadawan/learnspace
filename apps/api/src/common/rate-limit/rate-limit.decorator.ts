import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rate_limit';

export type RateLimitOptions = {
  /** Max requests per window per client key */
  limit: number;
  /** Window length in milliseconds */
  windowMs: number;
  /** Optional override for bucket key segment (defaults to route path) */
  bucket?: string;
};

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);
