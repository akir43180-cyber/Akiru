import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { calculatePaperMarks } from './paperCalc';
import { sanitizePaperHtml } from './sanitizeHtml';
import {
  createDefaultHeader,
  createDefaultLayout,
  createDefaultPreferences,
  makeId,
  MAX_LOGO_LENGTH,
  MAX_QUESTIONS,
  MAX_SECTIONS,
  type PaperHeader,
  type PaperLayout,
  type PaperSection,
  type PaperTemplate,
  type QuestionItem,
  type QuestionPaper,
  type UserPreferences,
} from '../types/paper';

const LOCAL_DRAFT_KEY = 'exampress_unsaved_draft_v1';

function clamp(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function safeStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

export function normalizeHeader(raw: Partial<PaperHeader> | undefined): PaperHeader {
  const base = createDefaultHeader();
  const h = raw ?? {};
  const logo = safeStr(h.logoDataUrl, MAX_LOGO_LENGTH, '');
  return {
    schoolName: safeStr(h.schoolName, 200, base.schoolName),
    subtitle: safeStr(h.subtitle, 200, base.subtitle),
    logoDataUrl: logo.startsWith('data:image/') ? logo : '',
    examName: safeStr(h.examName, 160, ''),
    classStandard: safeStr(h.classStandard, 80, ''),
    subject: safeStr(h.subject, 120, ''),
    date: safeStr(h.date, 40, base.date),
    duration: safeStr(h.duration, 60, base.duration),
    instructions: safeStr(h.instructions, 1200, base.instructions),
    maxMarks: clamp(Number(h.maxMarks ?? 0), 0, 10000, 0),
    manualTotalMarks: Boolean(h.manualTotalMarks),
  };
}

export function normalizeLayout(raw: Partial<PaperLayout> | undefined): PaperLayout {
  const base = createDefaultLayout();
  const l = raw ?? {};
  return {
    orientation: l.orientation === 'landscape' ? 'landscape' : 'portrait',
    fontFamily: l.fontFamily === 'sans' ? 'sans' : 'serif',
    fontSize: clamp(Number(l.fontSize ?? base.fontSize), 9, 16, base.fontSize),
    lineSpacing: clamp(Number(l.lineSpacing ?? base.lineSpacing), 1.15, 2.2, base.lineSpacing),
    marginMm: clamp(Number(l.marginMm ?? base.marginMm), 8, 25, base.marginMm),
    showHeaderOnAllPages: l.showHeaderOnAllPages ?? base.showHeaderOnAllPages,
    showPageNumbers: l.showPageNumbers ?? base.showPageNumbers,
    showLogo: l.showLogo ?? base.showLogo,
    showBorder: l.showBorder ?? base.showBorder,
    showSectionMarks: l.showSectionMarks ?? base.showSectionMarks,
    showInstructions: l.showInstructions ?? base.showInstructions,
    showStudentFields: l.showStudentFields ?? base.showStudentFields,
    numberStyle:
      l.numberStyle === 'qprefix' || l.numberStyle === 'paren' ? l.numberStyle : 'numeric',
    columns: l.columns === 2 ? 2 : 1,
  };
}

export function normalizeSections(raw: unknown): PaperSection[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_SECTIONS).map((item, idx) => {
    const s = (item ?? {}) as Partial<PaperSection>;
    return {
      id: safeStr(s.id, 64, makeId(`sec${idx}`)).replace(/[^a-zA-Z0-9_-]/g, '') || makeId(`sec${idx}`),
      title: safeStr(s.title, 200, `Part ${idx + 1}`),
      instruction: safeStr(s.instruction, 500, ''),
    };
  });
}

export function normalizeQuestions(raw: unknown, fallbackSectionId: string): QuestionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_QUESTIONS).map((item, idx) => {
    const q = (item ?? {}) as Partial<QuestionItem>;
    const type = q.type === 'mcq' ? 'mcq' : 'descriptive';
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
    const options = labels.map((label, optIdx) => {
      const found = rawOpts.find((o) => o?.label === label) ?? rawOpts[optIdx];
      return {
        label,
        html: sanitizePaperHtml(safeStr(found?.html, 1500, '')),
      };
    });
    return {
      id: safeStr(q.id, 64, makeId(`q${idx}`)).replace(/[^a-zA-Z0-9_-]/g, '') || makeId(`q${idx}`),
      sectionId: safeStr(q.sectionId, 64, fallbackSectionId),
      type,
      html: sanitizePaperHtml(safeStr(q.html, 6000, '')),
      marks: clamp(Number(q.marks ?? 1), 0, 500, 1),
      manualNumber: safeStr(q.manualNumber, 24, ''),
      options,
      mcqColumns: q.mcqColumns === 1 || q.mcqColumns === 4 ? q.mcqColumns : 2,
      spaceLines: clamp(Math.round(Number(q.spaceLines ?? 0)), 0, 10, 0),
    };
  });
}

function docToPaper(id: string, data: Record<string, unknown>): QuestionPaper {
  const sections = normalizeSections(data.sections);
  const fallbackSection = sections[0]?.id ?? makeId('sec');
  const questions = normalizeQuestions(data.questions, fallbackSection);
  const header = normalizeHeader(data.header as Partial<PaperHeader>);
  const layout = normalizeLayout(data.layout as Partial<PaperLayout>);
  const calc = calculatePaperMarks(sections, questions, header.manualTotalMarks, header.maxMarks);

  return {
    id,
    ownerId: safeStr(data.ownerId, 128, ''),
    title: safeStr(data.title, 160, 'Untitled Question Paper'),
    header,
    layout,
    sections,
    questions,
    totalMarks: calc.effectiveTotal,
    questionCount: questions.length,
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function docToTemplate(id: string, data: Record<string, unknown>): PaperTemplate {
  return {
    id,
    ownerId: safeStr(data.ownerId, 128, ''),
    name: safeStr(data.name, 120, 'Untitled Template'),
    description: safeStr(data.description, 300, ''),
    header: normalizeHeader(data.header as Partial<PaperHeader>),
    layout: normalizeLayout(data.layout as Partial<PaperLayout>),
    sections: normalizeSections(data.sections),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

export async function listPapers(uid: string): Promise<QuestionPaper[]> {
  const path = `users/${uid}/papers`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToPaper(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    // Fallback query without orderBy if index is not yet built
    try {
      const q2 = query(collection(db, path), where('ownerId', '==', uid), limit(100));
      const snap2 = await getDocs(q2);
      return snap2.docs
        .map((d) => docToPaper(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    } catch (innerError) {
      handleFirestoreError(innerError ?? error, OperationType.LIST, path);
    }
  }
}

export async function getPaper(uid: string, paperId: string): Promise<QuestionPaper | null> {
  const path = `users/${uid}/papers/${paperId}`;
  try {
    const snap = await getDoc(doc(db, `users/${uid}/papers`, paperId));
    if (!snap.exists()) return null;
    return docToPaper(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePaper(
  uid: string,
  paper: QuestionPaper,
  isNew: boolean
): Promise<QuestionPaper> {
  const safePaperId = paper.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || makeId('paper');
  const path = `users/${uid}/papers/${safePaperId}`;
  const header = normalizeHeader(paper.header);
  const layout = normalizeLayout(paper.layout);
  const sections = normalizeSections(paper.sections);
  const fallbackSec = sections[0]?.id ?? makeId('sec');
  const questions = normalizeQuestions(paper.questions, fallbackSec);
  const calc = calculatePaperMarks(sections, questions, header.manualTotalMarks, header.maxMarks);
  const title = safeStr(paper.title.trim(), 160, 'Untitled Question Paper') || 'Untitled Question Paper';

  const basePayload = {
    title,
    header,
    layout,
    sections,
    questions,
    totalMarks: calc.effectiveTotal,
    questionCount: questions.length,
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, `users/${uid}/papers`, safePaperId);
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, basePayload);
    }
    const now = Date.now();
    return {
      ...paper,
      id: safePaperId,
      ownerId: uid,
      title,
      header,
      layout,
      sections,
      questions,
      totalMarks: calc.effectiveTotal,
      questionCount: questions.length,
      createdAtMs: isNew ? now : paper.createdAtMs,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function renamePaper(uid: string, paperId: string, newTitle: string): Promise<void> {
  const title = safeStr(newTitle.trim(), 160, '');
  if (!title) throw new Error('Paper title cannot be empty.');
  const path = `users/${uid}/papers/${paperId}`;
  try {
    await updateDoc(doc(db, `users/${uid}/papers`, paperId), {
      title,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicatePaper(uid: string, source: QuestionPaper): Promise<QuestionPaper> {
  const copyId = makeId('paper');
  const now = Date.now();
  const sectionIdMap = new Map<string, string>();
  const newSections = source.sections.map((s) => {
    const newId = makeId('sec');
    sectionIdMap.set(s.id, newId);
    return { ...s, id: newId };
  });
  const newQuestions = source.questions.map((q) => ({
    ...q,
    id: makeId('q'),
    sectionId: sectionIdMap.get(q.sectionId) ?? newSections[0]?.id ?? q.sectionId,
    options: q.options.map((o) => ({ ...o })),
  }));
  const copy: QuestionPaper = {
    ...source,
    id: copyId,
    ownerId: uid,
    title: `${source.title} (Copy)`.slice(0, 160),
    sections: newSections,
    questions: newQuestions,
    createdAtMs: now,
    updatedAtMs: now,
  };
  return savePaper(uid, copy, true);
}

export async function deletePaper(uid: string, paperId: string): Promise<void> {
  const path = `users/${uid}/papers/${paperId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/papers`, paperId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listTemplates(uid: string): Promise<PaperTemplate[]> {
  const path = `users/${uid}/templates`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToTemplate(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTemplate(
  uid: string,
  template: PaperTemplate,
  isNew: boolean
): Promise<PaperTemplate> {
  const safeId = template.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || makeId('tpl');
  const path = `users/${uid}/templates/${safeId}`;
  const header = normalizeHeader(template.header);
  const layout = normalizeLayout(template.layout);
  const sections = normalizeSections(template.sections);
  const name = safeStr(template.name.trim(), 120, 'Untitled Template') || 'Untitled Template';
  const description = safeStr(template.description.trim(), 300, '');

  const basePayload = {
    name,
    description,
    header,
    layout,
    sections,
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, `users/${uid}/templates`, safeId);
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, basePayload);
    }
    const now = Date.now();
    return {
      ...template,
      id: safeId,
      ownerId: uid,
      name,
      description,
      header,
      layout,
      sections,
      createdAtMs: isNew ? now : template.createdAtMs,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTemplate(uid: string, templateId: string): Promise<void> {
  const path = `users/${uid}/templates/${templateId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/templates`, templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getPreferences(uid: string): Promise<UserPreferences> {
  const path = `users/${uid}/settings/preferences`;
  try {
    const snap = await getDoc(doc(db, `users/${uid}/settings`, 'preferences'));
    if (!snap.exists()) return createDefaultPreferences(uid);
    const d = snap.data() as Record<string, unknown>;
    const defaults = createDefaultPreferences(uid);
    return {
      ownerId: uid,
      defaultSchoolName: safeStr(d.defaultSchoolName, 200, ''),
      defaultSubtitle: safeStr(d.defaultSubtitle, 200, ''),
      defaultLogoDataUrl: safeStr(d.defaultLogoDataUrl, MAX_LOGO_LENGTH, ''),
      defaultDuration: safeStr(d.defaultDuration, 60, defaults.defaultDuration),
      defaultInstructions: safeStr(d.defaultInstructions, 1200, defaults.defaultInstructions),
      defaultOrientation: d.defaultOrientation === 'landscape' ? 'landscape' : 'portrait',
      defaultFontFamily: d.defaultFontFamily === 'sans' ? 'sans' : 'serif',
      defaultFontSize: clamp(Number(d.defaultFontSize ?? 11), 9, 16, 11),
      defaultLineSpacing: clamp(Number(d.defaultLineSpacing ?? 1.45), 1.15, 2.2, 1.45),
      defaultMarginMm: clamp(Number(d.defaultMarginMm ?? 14), 8, 25, 14),
      defaultShowBorder: typeof d.defaultShowBorder === 'boolean' ? d.defaultShowBorder : true,
      defaultShowHeaderOnAllPages:
        typeof d.defaultShowHeaderOnAllPages === 'boolean' ? d.defaultShowHeaderOnAllPages : true,
      defaultShowPageNumbers:
        typeof d.defaultShowPageNumbers === 'boolean' ? d.defaultShowPageNumbers : true,
      updatedAtMs: toMs(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePreferences(
  uid: string,
  prefs: UserPreferences
): Promise<UserPreferences> {
  const path = `users/${uid}/settings/preferences`;
  const cleanLogo = safeStr(prefs.defaultLogoDataUrl, MAX_LOGO_LENGTH, '');
  const defaultOrientation: UserPreferences['defaultOrientation'] =
    prefs.defaultOrientation === 'landscape' ? 'landscape' : 'portrait';
  const defaultFontFamily: UserPreferences['defaultFontFamily'] =
    prefs.defaultFontFamily === 'sans' ? 'sans' : 'serif';
  const payload = {
    ownerId: uid,
    defaultSchoolName: safeStr(prefs.defaultSchoolName, 200, ''),
    defaultSubtitle: safeStr(prefs.defaultSubtitle, 200, ''),
    defaultLogoDataUrl: cleanLogo.startsWith('data:image/') ? cleanLogo : '',
    defaultDuration: safeStr(prefs.defaultDuration, 60, '3 Hours'),
    defaultInstructions: safeStr(prefs.defaultInstructions, 1200, ''),
    defaultOrientation,
    defaultFontFamily,
    defaultFontSize: clamp(Number(prefs.defaultFontSize), 9, 16, 11),
    defaultLineSpacing: clamp(Number(prefs.defaultLineSpacing), 1.15, 2.2, 1.45),
    defaultMarginMm: clamp(Number(prefs.defaultMarginMm), 8, 25, 14),
    defaultShowBorder: Boolean(prefs.defaultShowBorder),
    defaultShowHeaderOnAllPages: Boolean(prefs.defaultShowHeaderOnAllPages),
    defaultShowPageNumbers: Boolean(prefs.defaultShowPageNumbers),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, `users/${uid}/settings`, 'preferences');
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const { ownerId: _ownerId, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, payload);
    }
    return {
      ...payload,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Local temporary draft cache only for unsaved edits before sign-in
export function saveLocalDraft(paper: QuestionPaper): void {
  try {
    localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(paper));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalDraft(): QuestionPaper | null {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuestionPaper;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sections)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalDraft(): void {
  try {
    localStorage.removeItem(LOCAL_DRAFT_KEY);
  } catch {
    // ignore
  }
}
