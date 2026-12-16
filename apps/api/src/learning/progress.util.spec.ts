import { computeCourseProgressPercent } from './progress.util';

describe('computeCourseProgressPercent', () => {
  it('returns zero when there are no visible lessons', () => {
    expect(computeCourseProgressPercent(0, 0)).toEqual({ percent: 0, completed: false });
  });

  it('rounds percent and marks completion at full progress', () => {
    expect(computeCourseProgressPercent(3, 1)).toEqual({ percent: 33, completed: false });
    expect(computeCourseProgressPercent(3, 3)).toEqual({ percent: 100, completed: true });
  });
});
