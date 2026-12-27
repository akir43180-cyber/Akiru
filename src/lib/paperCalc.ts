import type { NumberStyle, PaperSection, QuestionItem, QuestionPaper } from '../types/paper';

export interface SectionSummary {
  section: PaperSection;
  questions: QuestionItem[];
  totalMarks: number;
  questionCount: number;
}

export interface PaperMarksBreakdown {
  sections: SectionSummary[];
  calculatedTotal: number;
  effectiveTotal: number;
  questionCount: number;
  byMarkValue: { marks: number; count: number; subtotal: number }[];
  hasMismatch: boolean;
}

export function calculatePaperMarks(
  sections: PaperSection[],
  questions: QuestionItem[],
  manualTotalMarks: boolean,
  maxMarks: number
): PaperMarksBreakdown {
  const bySection = new Map<string, QuestionItem[]>();
  for (const s of sections) {
    bySection.set(s.id, []);
  }

  const markMap = new Map<number, number>();
  let calculatedTotal = 0;

  for (const q of questions) {
    const list = bySection.get(q.sectionId);
    if (list) {
      list.push(q);
    } else if (sections.length > 0) {
      bySection.get(sections[0].id)?.push(q);
    }
    const safeMarks = Number.isFinite(q.marks) && q.marks >= 0 ? q.marks : 0;
    calculatedTotal += safeMarks;
    markMap.set(safeMarks, (markMap.get(safeMarks) ?? 0) + 1);
  }

  const sectionSummaries: SectionSummary[] = sections.map((section) => {
    const items = bySection.get(section.id) ?? [];
    const totalMarks = items.reduce(
      (sum, item) => sum + (Number.isFinite(item.marks) && item.marks >= 0 ? item.marks : 0),
      0
    );
    return {
      section,
      questions: items,
      totalMarks: roundMarks(totalMarks),
      questionCount: items.length,
    };
  });

  calculatedTotal = roundMarks(calculatedTotal);
  const safeMax = Number.isFinite(maxMarks) && maxMarks >= 0 ? roundMarks(maxMarks) : 0;
  const effectiveTotal = manualTotalMarks ? safeMax : calculatedTotal;
  const hasMismatch = manualTotalMarks && Math.abs(safeMax - calculatedTotal) > 0.001;

  const byMarkValue = Array.from(markMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([marks, count]) => ({
      marks,
      count,
      subtotal: roundMarks(marks * count),
    }));

  return {
    sections: sectionSummaries,
    calculatedTotal,
    effectiveTotal,
    questionCount: questions.length,
    byMarkValue,
    hasMismatch,
  };
}

export function roundMarks(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatMarks(value: number): string {
  const rounded = roundMarks(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Formats automatic or manual question numbers consistently across editor and PDF.
 */
export function resolveQuestionNumber(
  question: QuestionItem,
  autoIndex: number,
  style: NumberStyle
): string {
  const manual = (question.manualNumber || '').trim();
  if (manual.length > 0) {
    return manual;
  }
  const n = autoIndex + 1;
  switch (style) {
    case 'qprefix':
      return `Q${n}.`;
    case 'paren':
      return `(${n})`;
    case 'numeric':
    default:
      return `${n}.`;
  }
}

export function getAutoNumberMap(paper: Pick<QuestionPaper, 'sections' | 'questions'>): Map<string, number> {
  const map = new Map<string, number>();
  let counter = 0;
  for (const s of paper.sections) {
    for (const q of paper.questions) {
      if (q.sectionId === s.id) {
        map.set(q.id, counter);
        counter += 1;
      }
    }
  }
  return map;
}

export function formatShortDate(ms: number): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts.map(Number);
  if (!y || !m || !d) return isoDate;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}
