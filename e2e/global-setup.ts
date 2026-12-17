import { execSync } from 'node:child_process';

function run(command: string, env: NodeJS.ProcessEnv) {
  execSync(command, {
    stdio: 'inherit',
    env,
  });
}

export default async function globalSetup() {
  if (process.env.PLAYWRIGHT_SKIP_DB_PREP === '1') {
    return;
  }

  const databaseUrl =
    process.env.DATABASE_URL ??
    'postgresql://learnspace:learnspace@localhost:5434/learnspace?schema=public';

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: databaseUrl,
  };

  run('npx prisma migrate deploy', env);
  run('npm run db:seed', env);
}
