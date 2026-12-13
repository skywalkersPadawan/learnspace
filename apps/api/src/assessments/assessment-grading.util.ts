import { Question, QuestionOption, QuestionType } from '@prisma/client';

export type AnswerInput = {
  questionId: string;
  selectedOptionIds?: string[] | null;
  textAnswer?: string | null;
};

export function gradeObjectiveAnswer(
  question: Question & { options: QuestionOption[] },
  input: AnswerInput,
): { isCorrect: boolean; pointsAwarded: number } {
  const selected = [...(input.selectedOptionIds ?? [])].sort();
  const correctIds = question.options
    .filter((o) => o.isCorrect)
    .map((o) => o.id)
    .sort();

  if (question.type === QuestionType.short_answer) {
    return { isCorrect: false, pointsAwarded: 0 };
  }

  if (question.type === QuestionType.single_choice || question.type === QuestionType.true_false) {
    const isCorrect =
      selected.length === 1 && correctIds.length === 1 && selected[0] === correctIds[0];
    return { isCorrect, pointsAwarded: isCorrect ? question.points : 0 };
  }

  if (question.type === QuestionType.multiple_select) {
    const isCorrect =
      selected.length === correctIds.length && selected.every((id, i) => id === correctIds[i]);
    return { isCorrect, pointsAwarded: isCorrect ? question.points : 0 };
  }

  return { isCorrect: false, pointsAwarded: 0 };
}

export function computeAttemptScore(
  questions: Question[],
  answers: { questionId: string; pointsAwarded: number | null }[],
): { scorePercent: number; totalPoints: number; earnedPoints: number } {
  const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
  const earnedPoints = answers.reduce((sum, a) => sum + (a.pointsAwarded ?? 0), 0);
  const scorePercent = totalPoints === 0 ? 0 : Math.round((earnedPoints / totalPoints) * 100);
  return { scorePercent, totalPoints, earnedPoints };
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
