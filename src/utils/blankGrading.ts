import type { CodeBlank, StudyQuestion } from '../types/study';

export function normalizeBlankAnswer(raw: string): string {
  return raw
    .trim()
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/，/g, ',')
    .replace(/＝/g, '=')
    .replace(/－/g, '-')
    .replace(/＊/g, '*')
    .replace(/；/g, ';')
    .replace(/：/g, ':')
    .replace(/“|”/g, '"')
    .replace(/‘|’/g, "'")
    .replace(/"/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/\s*([+\-*/^()[\]{},=:;.<>~&|])\s*/g, '$1')
    .replace(/;+$/g, '');
}

export function isSingleBlankCorrect(userInput: string | undefined, blank: CodeBlank): boolean {
  const normUser = normalizeBlankAnswer(userInput || '');
  if (!normUser) return false;
  return blank.acceptedAnswers.some((cand) => normalizeBlankAnswer(cand) === normUser);
}

export interface BlankGradeResult {
  total: number;
  filled: number;
  correctCount: number;
  allCorrect: boolean;
  perBlank: Record<string, boolean>;
}

export function gradeQuestionBlanks(
  q: StudyQuestion,
  answers: Record<string, string> | undefined,
): BlankGradeResult {
  const blanks = q.blanks || [];
  const perBlank: Record<string, boolean> = {};
  let filled = 0;
  let correctCount = 0;

  for (const b of blanks) {
    const val = (answers?.[b.id] || '').trim();
    if (val) filled += 1;
    const ok = isSingleBlankCorrect(val, b);
    perBlank[b.id] = ok;
    if (ok) correctCount += 1;
  }

  return {
    total: blanks.length,
    filled,
    correctCount,
    allCorrect: blanks.length > 0 && correctCount === blanks.length,
    perBlank,
  };
}
