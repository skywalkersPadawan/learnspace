import { defineConfig, devices } from '@playwright/test';

const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://learnspace:learnspace@localhost:5434/learnspace?schema=public';

const jwtAccessSecret =
  process.env.JWT_ACCESS_SECRET ?? 'ci-access-secret-minimum-32-characters-long';
const jwtRefreshSecret =
  process.env.JWT_REFRESH_SECRET ?? 'ci-refresh-secret-minimum-32-characters-long';
const authTokenSecret =
  process.env.AUTH_TOKEN_SECRET ?? 'ci-auth-token-secret-minimum-32-characters';

const apiEnv: Record<string, string> = {
  NODE_ENV: 'development',
  DATABASE_URL: databaseUrl,
  API_PORT: '4000',
  API_URL: 'http://localhost:4000',
  WEB_URL: 'http://localhost:3001',
  JWT_ACCESS_SECRET: jwtAccessSecret,
  JWT_REFRESH_SECRET: jwtRefreshSecret,
  AUTH_TOKEN_SECRET: authTokenSecret,
  REDIS_HOST: process.env.REDIS_HOST ?? 'localhost',
  REDIS_PORT: process.env.REDIS_PORT ?? '6380',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6380',
};

const webEnv: Record<string, string> = {
  NEXT_PUBLIC_API_URL: 'http://localhost:4000/api/v1',
};

const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3001',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: isCi ? 'npm run start --workspace=@learnspace/api' : 'npm run dev:api',
      url: 'http://127.0.0.1:4000/api/v1/health',
      reuseExistingServer: !isCi,
      timeout: isCi ? 120_000 : 180_000,
      env: { ...process.env, ...apiEnv } as Record<string, string>,
    },
    {
      command: isCi ? 'npm run start:e2e --workspace=@learnspace/web' : 'npm run dev:web',
      url: 'http://127.0.0.1:3001/login',
      reuseExistingServer: !isCi,
      timeout: isCi ? 120_000 : 180_000,
      env: { ...process.env, ...webEnv } as Record<string, string>,
    },
  ],
});
