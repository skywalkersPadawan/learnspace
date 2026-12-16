import { AttemptStatus } from '@prisma/client';
import { summarizeStudentAttempts } from './attempt-summary.util';

describe('summarizeStudentAttempts', () => {
  it('tracks in-progress attempts separately from completed count', () => {
    const summary = summarizeStudentAttempts(
      [
        { id: 'a1', status: AttemptStatus.submitted },
        { id: 'a2', status: AttemptStatus.in_progress },
      ],
      2,
    );

    expect(summary.inProgressAttemptId).toBe('a2');
    expect(summary.completedCount).toBe(1);
    expect(summary.attemptsRemaining).toBe(1);
    expect(summary.hasInProgress).toBe(true);
  });

  it('returns zero remaining when max attempts are used', () => {
    const summary = summarizeStudentAttempts(
      [
        { id: 'a1', status: AttemptStatus.graded },
        { id: 'a2', status: AttemptStatus.submitted },
      ],
      2,
    );

    expect(summary.attemptsRemaining).toBe(0);
    expect(summary.hasInProgress).toBe(false);
  });
});
