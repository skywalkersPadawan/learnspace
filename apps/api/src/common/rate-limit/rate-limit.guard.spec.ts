import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMIT_KEY } from './rate-limit.decorator';
import { RateLimitGuard } from './rate-limit.guard';

function mockContext(ip: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        ip,
        method: 'POST',
        baseUrl: '/api/v1/auth',
        path: '/login',
        route: { path: '/login' },
        socket: { remoteAddress: ip },
        headers: {},
      }),
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as ExecutionContext;
}

describe('RateLimitGuard', () => {
  it('blocks requests above the configured limit', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'get').mockImplementation((metadataKey) => {
      if (metadataKey !== RATE_LIMIT_KEY) {
        return undefined;
      }
      return { limit: 2, windowMs: 60_000, bucket: 'auth:login' };
    });

    const guard = new RateLimitGuard(reflector);
    const ctx = mockContext('203.0.113.10');

    expect(guard.canActivate(ctx)).toBe(true);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(() => guard.canActivate(ctx)).toThrow(HttpException);
  });
});
