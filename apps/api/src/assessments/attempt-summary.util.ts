import { AttemptStatus } from '@prisma/client';

type AttemptRow = { id: string; status: AttemptStatus };

export function summarizeStudentAttempts(attempts: AttemptRow[], maxAttempts: number) {
  const inProgress = attempts.find((a) => a.status === AttemptStatus.in_progress);
  const completedCount = attempts.filter((a) => a.status !== AttemptStatus.in_progress).length;

  return {
    inProgressAttemptId: inProgress?.id ?? null,
    completedCount,
    attemptsRemaining: Math.max(0, maxAttempts - completedCount),
    hasInProgress: Boolean(inProgress),
  };
}
