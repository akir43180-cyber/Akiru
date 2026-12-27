export type QuestionType = 'descriptive' | 'mcq';
export type PaperOrientation = 'portrait' | 'landscape';
export type PaperFontFamily = 'serif' | 'sans';
export type NumberStyle = 'numeric' | 'qprefix' | 'paren';
export type AppRoute = 'dashboard' | 'papers' | 'templates' | 'export' | 'settings' | 'editor';

export interface McqOption {
  label: 'A' | 'B' | 'C' | 'D';
  html: string;
}

export interface PaperSection {
  id: string;
  title: string;
  instruction: string;
}

export interface QuestionItem {
  id: string;
  sectionId: string;
  type: QuestionType;
  html: string;
  marks: number;
  manualNumber: string; // empty string = automatic numbering
  options: McqOption[]; // used when type === 'mcq'
  mcqColumns: 1 | 2 | 4;
  spaceLines: number; // optional answer lines below descriptive question (0..10)
}

export interface PaperHeader {
  schoolName: string;
  subtitle: string;
  logoDataUrl: string;
  examName: string;
  classStandard: string;
  subject: string;
  date: string;
  duration: string;
  instructions: string;
  maxMarks: number;
  manualTotalMarks: boolean;
}

export interface PaperLayout {
  orientation: PaperOrientation;
  fontFamily: PaperFontFamily;
  fontSize: number; // 9..16 pt
  lineSpacing: number; // 1.15..2.2
  marginMm: number; // 8..25 mm
  showHeaderOnAllPages: boolean;
  showPageNumbers: boolean;
  showLogo: boolean;
  showBorder: boolean;
  showSectionMarks: boolean;
  showInstructions: boolean;
  showStudentFields: boolean;
  numberStyle: NumberStyle;
  columns: 1 | 2;
}

export interface QuestionPaper {
  id: string;
  ownerId: string;
  title: string;
  header: PaperHeader;
  layout: PaperLayout;
  sections: PaperSection[];
  questions: QuestionItem[];
  totalMarks: number;
  questionCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PaperTemplate {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  header: PaperHeader;
  layout: PaperLayout;
  sections: PaperSection[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserPreferences {
  ownerId: string;
  defaultSchoolName: string;
  defaultSubtitle: string;
  defaultLogoDataUrl: string;
  defaultDuration: string;
  defaultInstructions: string;
  defaultOrientation: PaperOrientation;
  defaultFontFamily: PaperFontFamily;
  defaultFontSize: number;
  defaultLineSpacing: number;
  defaultMarginMm: number;
  defaultShowBorder: boolean;
  defaultShowHeaderOnAllPages: boolean;
  defaultShowPageNumbers: boolean;
  updatedAtMs: number;
}

export const QUICK_MARKS = [1, 2, 3, 5, 10] as const;

export const MAX_SECTIONS = 25;
export const MAX_QUESTIONS = 200;
export const MAX_LOGO_LENGTH = 140000;

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function createDefaultPreferences(ownerId = ''): UserPreferences {
  return {
    ownerId,
    defaultSchoolName: '',
    defaultSubtitle: '',
    defaultLogoDataUrl: '',
    defaultDuration: '3 Hours',
    defaultInstructions: 'Answer all questions carefully. Write clearly and neatly.',
    defaultOrientation: 'portrait',
    defaultFontFamily: 'serif',
    defaultFontSize: 11,
    defaultLineSpacing: 1.45,
    defaultMarginMm: 14,
    defaultShowBorder: true,
    defaultShowHeaderOnAllPages: true,
    defaultShowPageNumbers: true,
    updatedAtMs: Date.now(),
  };
}

export function createDefaultHeader(prefs?: Partial<UserPreferences>): PaperHeader {
  const today = new Date().toISOString().slice(0, 10);
  return {
    schoolName: prefs?.defaultSchoolName ?? '',
    subtitle: prefs?.defaultSubtitle ?? '',
    logoDataUrl: prefs?.defaultLogoDataUrl ?? '',
    examName: '',
    classStandard: '',
    subject: '',
    date: today,
    duration: prefs?.defaultDuration ?? '3 Hours',
    instructions:
      prefs?.defaultInstructions ?? 'Answer all questions carefully. Write clearly and neatly.',
    maxMarks: 0,
    manualTotalMarks: false,
  };
}

export function createDefaultLayout(prefs?: Partial<UserPreferences>): PaperLayout {
  return {
    orientation: prefs?.defaultOrientation ?? 'portrait',
    fontFamily: prefs?.defaultFontFamily ?? 'serif',
    fontSize: prefs?.defaultFontSize ?? 11,
    lineSpacing: prefs?.defaultLineSpacing ?? 1.45,
    marginMm: prefs?.defaultMarginMm ?? 14,
    showHeaderOnAllPages: prefs?.defaultShowHeaderOnAllPages ?? true,
    showPageNumbers: prefs?.defaultShowPageNumbers ?? true,
    showLogo: true,
    showBorder: prefs?.defaultShowBorder ?? true,
    showSectionMarks: true,
    showInstructions: true,
    showStudentFields: true,
    numberStyle: 'numeric',
    columns: 1,
  };
}

export function createEmptySection(index = 1): PaperSection {
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const label = roman[index - 1] ?? String(index);
  return {
    id: makeId('sec'),
    title: `Part ${label}`,
    instruction: '',
  };
}

export function createEmptyQuestion(
  sectionId: string,
  marks = 1,
  type: QuestionType = 'descriptive'
): QuestionItem {
  return {
    id: makeId('q'),
    sectionId,
    type,
    html: '',
    marks,
    manualNumber: '',
    options: [
      { label: 'A', html: '' },
      { label: 'B', html: '' },
      { label: 'C', html: '' },
      { label: 'D', html: '' },
    ],
    mcqColumns: 2,
    spaceLines: 0,
  };
}

export function createBlankPaper(ownerId: string, prefs?: UserPreferences): QuestionPaper {
  const now = Date.now();
  const firstSection = createEmptySection(1);
  return {
    id: makeId('paper'),
    ownerId,
    title: 'Untitled Question Paper',
    header: createDefaultHeader(prefs),
    layout: createDefaultLayout(prefs),
    sections: [firstSection],
    questions: [],
    totalMarks: 0,
    questionCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}
