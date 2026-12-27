import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Save,
  ScanText,
  Download,
  Printer,
  Plus,
  Trash2,
  Copy,
  ChevronUp,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  BookmarkPlus,
  Check,
  Loader2,
  AlertTriangle,
  X,
  ListChecks,
} from 'lucide-react';
import {
  calculatePaperMarks,
  formatMarks,
  getAutoNumberMap,
  resolveQuestionNumber,
} from '../lib/paperCalc';
import { exportPaperToPdf, triggerNativePrint } from '../lib/pdfExport';
import { escapeHtml } from '../lib/sanitizeHtml';
import {
  createEmptyQuestion,
  createEmptySection,
  makeId,
  MAX_QUESTIONS,
  MAX_SECTIONS,
  QUICK_MARKS,
  type PaperHeader,
  type PaperLayout,
  type PaperSection,
  type QuestionItem,
  type QuestionPaper,
  type QuestionType,
} from '../types/paper';
import { HeaderCustomizationPanel } from './HeaderCustomizationPanel';
import { LayoutSettingsPanel } from './LayoutSettingsPanel';
import { PageScannerModal } from './PageScannerModal';
import { PaperSheetPreview } from './PaperSheetPreview';
import { RichTextEditor } from './RichTextEditor';

interface PaperEditorProps {
  paper: QuestionPaper;
  isNew: boolean;
  isSignedIn: boolean;
  openScannerInitially?: boolean;
  onChange: (next: QuestionPaper) => void;
  onSave: (paper: QuestionPaper) => Promise<boolean>;
  onSaveAsTemplate: (name: string, description: string, paper: QuestionPaper) => Promise<void>;
  onSaveHeaderAsDefault: (header: PaperHeader, layout: PaperLayout) => Promise<void>;
  onBack: () => void;
}

type EditorTab = 'questions' | 'header' | 'layout';
type ViewMode = 'split' | 'edit' | 'preview';

export function PaperEditor({
  paper,
  isNew,
  isSignedIn,
  openScannerInitially = false,
  onChange,
  onSave,
  onSaveAsTemplate,
  onSaveHeaderAsDefault,
  onBack,
}: PaperEditorProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>('questions');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [activeSectionId, setActiveSectionId] = useState<string>(paper.sections[0]?.id ?? '');
  const [zoom, setZoom] = useState<number>(0.72);
  const [showScanner, setShowScanner] = useState(openScannerInitially);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportLabel, setExportLabel] = useState('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(isNew);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);
  const previewWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openScannerInitially) {
      setShowScanner(true);
    }
  }, [openScannerInitially]);

  useEffect(() => {
    if (!paper.sections.some((s) => s.id === activeSectionId) && paper.sections.length > 0) {
      setActiveSectionId(paper.sections[0].id);
    }
  }, [paper.sections, activeSectionId]);

  const calc = useMemo(
    () =>
      calculatePaperMarks(
        paper.sections,
        paper.questions,
        paper.header.manualTotalMarks,
        paper.header.maxMarks
      ),
    [paper.sections, paper.questions, paper.header.manualTotalMarks, paper.header.maxMarks]
  );

  const autoNumMap = useMemo(() => getAutoNumberMap(paper), [paper]);

  const fitZoom = () => {
    const wrap = previewWrapRef.current;
    if (!wrap) return;
    const isLandscape = paper.layout.orientation === 'landscape';
    const sheetWidthPx = (isLandscape ? 297 : 210) * (96 / 25.4);
    const available = Math.max(260, wrap.clientWidth - 40);
    const fitted = Math.min(1.15, Math.max(0.38, available / sheetWidthPx));
    setZoom(Math.round(fitted * 100) / 100);
  };

  useEffect(() => {
    fitZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, paper.layout.orientation]);

  const mutate = (updater: (curr: QuestionPaper) => QuestionPaper) => {
    const next = updater(paper);
    const nextCalc = calculatePaperMarks(
      next.sections,
      next.questions,
      next.header.manualTotalMarks,
      next.header.maxMarks
    );
    setDirty(true);
    setSavedNotice(false);
    setEditorError(null);
    onChange({
      ...next,
      totalMarks: nextCalc.effectiveTotal,
      questionCount: next.questions.length,
    });
  };

  const handleAddSection = () => {
    if (paper.sections.length >= MAX_SECTIONS) {
      setEditorError(`Maximum ${MAX_SECTIONS} sections allowed per paper.`);
      return;
    }
    const sec = createEmptySection(paper.sections.length + 1);
    mutate((curr) => ({ ...curr, sections: [...curr.sections, sec] }));
    setActiveSectionId(sec.id);
  };

  const handleUpdateSection = (sectionId: string, patch: Partial<PaperSection>) => {
    mutate((curr) => ({
      ...curr,
      sections: curr.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)),
    }));
  };

  const handleMoveSection = (sectionId: string, dir: -1 | 1) => {
    mutate((curr) => {
      const idx = curr.sections.findIndex((s) => s.id === sectionId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= curr.sections.length) return curr;
      const next = [...curr.sections];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...curr, sections: next };
    });
  };

  const handleDeleteSection = (sectionId: string) => {
    if (paper.sections.length <= 1) {
      setEditorError('A paper needs at least one section.');
      return;
    }
    const remaining = paper.sections.filter((s) => s.id !== sectionId);
    const fallbackId = remaining[0].id;
    mutate((curr) => ({
      ...curr,
      sections: remaining,
      questions: curr.questions.map((q) =>
        q.sectionId === sectionId ? { ...q, sectionId: fallbackId } : q
      ),
    }));
    setActiveSectionId(fallbackId);
  };

  const handleAddQuestion = (sectionId: string, marks: number, type: QuestionType = 'descriptive') => {
    if (paper.questions.length >= MAX_QUESTIONS) {
      setEditorError(`Maximum ${MAX_QUESTIONS} questions allowed per paper.`);
      return;
    }
    const q = createEmptyQuestion(sectionId, marks, type);
    mutate((curr) => ({ ...curr, questions: [...curr.questions, q] }));
    setActiveSectionId(sectionId);
  };

  const handleUpdateQuestion = (questionId: string, patch: Partial<QuestionItem>) => {
    mutate((curr) => ({
      ...curr,
      questions: curr.questions.map((q) => (q.id === questionId ? { ...q, ...patch } : q)),
    }));
  };

  const handleDuplicateQuestion = (questionId: string) => {
    if (paper.questions.length >= MAX_QUESTIONS) {
      setEditorError(`Maximum ${MAX_QUESTIONS} questions allowed per paper.`);
      return;
    }
    mutate((curr) => {
      const idx = curr.questions.findIndex((q) => q.id === questionId);
      if (idx < 0) return curr;
      const src = curr.questions[idx];
      const copy: QuestionItem = {
        ...src,
        id: makeId('q'),
        options: src.options.map((o) => ({ ...o })),
      };
      const next = [...curr.questions];
      next.splice(idx + 1, 0, copy);
      return { ...curr, questions: next };
    });
  };

  const handleDeleteQuestion = (questionId: string) => {
    mutate((curr) => ({
      ...curr,
      questions: curr.questions.filter((q) => q.id !== questionId),
    }));
  };

  const handleMoveQuestion = (questionId: string, sectionId: string, dir: -1 | 1) => {
    mutate((curr) => {
      const sectionIds = curr.questions
        .map((q, idx) => ({ q, idx }))
        .filter((item) => item.q.sectionId === sectionId);
      const localPos = sectionIds.findIndex((item) => item.q.id === questionId);
      const swapPos = localPos + dir;
      if (localPos < 0 || swapPos < 0 || swapPos >= sectionIds.length) return curr;
      const next = [...curr.questions];
      const idxA = sectionIds[localPos].idx;
      const idxB = sectionIds[swapPos].idx;
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return { ...curr, questions: next };
    });
  };

  const handleOcrInsert = (sectionId: string, items: { text: string; marks: number }[]) => {
    if (!items.length) return;
    const room = MAX_QUESTIONS - paper.questions.length;
    if (room <= 0) {
      setEditorError(`Maximum ${MAX_QUESTIONS} questions allowed per paper.`);
      return;
    }
    const newQs = items.slice(0, room).map((item) => {
      const q = createEmptyQuestion(sectionId, item.marks, 'descriptive');
      q.html = escapeHtml(item.text).replace(/\r\n|\r|\n/g, '<br>');
      return q;
    });
    mutate((curr) => ({ ...curr, questions: [...curr.questions, ...newQs] }));
    setActiveSectionId(sectionId);
    setActiveTab('questions');
  };

  const handleSaveClick = async () => {
    setSaving(true);
    setEditorError(null);
    try {
      const ok = await onSave(paper);
      if (ok) {
        setDirty(false);
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2500);
      }
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Failed to save question paper.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    setExportLabel('Starting export…');
    setEditorError(null);
    try {
      await exportPaperToPdf(paper, (lbl) => setExportLabel(lbl));
    } catch (err) {
      setEditorError(
        err instanceof Error ? `PDF export failed: ${err.message}` : 'PDF export failed.'
      );
    } finally {
      setExporting(false);
      setExportLabel('');
    }
  };

  const handleTemplateSubmit = async () => {
    if (!tplName.trim()) return;
    setSavingTpl(true);
    try {
      await onSaveAsTemplate(tplName.trim(), tplDesc.trim(), paper);
      setShowTemplateModal(false);
      setTplName('');
      setTplDesc('');
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Could not save template.');
    } finally {
      setSavingTpl(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#F5F6F8] overflow-hidden">
      {/* Top editor toolbar */}
      <header className="no-print h-auto min-h-[56px] bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back</span>
          </button>
          <span className="w-px h-5 bg-slate-200 hidden sm:block" aria-hidden="true" />
          <input
            type="text"
            value={paper.title}
            maxLength={160}
            onChange={(e) => mutate((curr) => ({ ...curr, title: e.target.value }))}
            aria-label="Question paper title"
            placeholder="Untitled Question Paper"
            className="min-w-[140px] flex-1 max-w-sm h-8 px-2 text-sm font-semibold text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-[#1E3A5F] focus:bg-white rounded-md focus:outline-none truncate"
          />
          <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums pl-2">
            <span>{calc.questionCount} Qs</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-800">
              {formatMarks(calc.effectiveTotal)} Marks
            </span>
            {paper.header.duration.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span>{paper.header.duration.trim()}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          {/* View mode toggle */}
          <div className="hidden md:flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'edit', label: 'Edit' },
                { id: 'split', label: 'Split' },
                { id: 'preview', label: 'A4' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === m.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <ScanText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Scan Page</span>
          </button>

          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                setTplName(paper.title ? `${paper.title} Structure` : '');
                setShowTemplateModal(true);
              }}
              title="Save structure as template"
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save Template
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSaveClick()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 rounded-lg whitespace-nowrap"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : savedNotice ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{savedNotice ? 'Saved' : dirty ? 'Save*' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerNativePrint(paper.layout.orientation)}
            title="Print or Save Vector PDF"
            className="hidden sm:inline-flex items-center justify-center w-8 h-8 text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg whitespace-nowrap"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{exporting ? exportLabel || 'Exporting…' : 'Export PDF'}</span>
          </button>
        </div>
      </header>

      {/* Error banner */}
      {editorError && (
        <div className="no-print flex items-center justify-between gap-3 px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{editorError}</span>
          </div>
          <button
            type="button"
            onClick={() => setEditorError(null)}
            className="text-red-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile tab bar */}
      <div className="no-print md:hidden flex items-center border-b border-slate-200 bg-white px-2 shrink-0">
        {(
          [
            { id: 'edit', label: 'Editor' },
            { id: 'preview', label: 'A4 Preview' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setViewMode(m.id)}
            className={`flex-1 py-2 text-xs font-medium border-b-2 transition-colors ${
              (viewMode === 'preview' ? 'preview' : 'edit') === m.id
                ? 'border-[#1E3A5F] text-[#1E3A5F]'
                : 'border-transparent text-slate-500'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Main workspace split */}
      <div className="no-print flex-1 flex min-h-0 overflow-hidden">
        {/* Left Workbench */}
        {viewMode !== 'preview' && (
          <div
            className={`flex flex-col bg-[#F5F6F8] border-r border-slate-200 min-h-0 ${
              viewMode === 'edit' ? 'w-full max-w-4xl mx-auto border-x' : 'w-full md:w-[50%] xl:w-[46%]'
            }`}
          >
            {/* Editor tabs */}
            <div className="flex items-center justify-between px-4 bg-white border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-5">
                {(
                  [
                    { id: 'questions', label: 'Questions' },
                    { id: 'header', label: 'Header & Marks' },
                    { id: 'layout', label: 'A4 Layout' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === t.id
                        ? 'border-[#1E3A5F] text-[#1E3A5F]'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-500">
                <span>Total:</span>
                <span className="font-semibold text-slate-900">
                  {formatMarks(calc.effectiveTotal)}
                </span>
                {calc.hasMismatch && (
                  <span className="text-amber-600" title="Manual max marks differs from question sum">
                    (sum {formatMarks(calc.calculatedTotal)})
                  </span>
                )}
              </div>
            </div>

            {/* Scrollable editor pane */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
              {activeTab === 'header' && (
                <HeaderCustomizationPanel
                  header={paper.header}
                  calculatedTotal={calc.calculatedTotal}
                  onChange={(nextHeader) => mutate((curr) => ({ ...curr, header: nextHeader }))}
                  onSaveAsDefault={
                    isSignedIn
                      ? () => onSaveHeaderAsDefault(paper.header, paper.layout)
                      : undefined
                  }
                />
              )}

              {activeTab === 'layout' && (
                <LayoutSettingsPanel
                  layout={paper.layout}
                  onChange={(nextLayout) => mutate((curr) => ({ ...curr, layout: nextLayout }))}
                />
              )}

              {activeTab === 'questions' && (
                <>
                  {/* Live marks summary strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-slate-200 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 tabular-nums">
                      <span>
                        <strong className="text-slate-900">{calc.questionCount}</strong> questions
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Calculated:{' '}
                        <strong className="text-slate-900">
                          {formatMarks(calc.calculatedTotal)}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Max Marks:{' '}
                        <strong className="text-slate-900">
                          {formatMarks(calc.effectiveTotal)}
                        </strong>
                      </span>
                      {calc.byMarkValue.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">
                            {calc.byMarkValue
                              .map((b) => `${b.count}×${formatMarks(b.marks)}m`)
                              .join(', ')}
                          </span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddSection}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1E3A5F] hover:bg-[#1E3A5F]/5 rounded-md whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Section
                    </button>
                  </div>

                  {/* Sections & their questions */}
                  {calc.sections.map((secSummary, secIdx) => {
                    const sec = secSummary.section;
                    const isActive = sec.id === activeSectionId;
                    return (
                      <div
                        key={sec.id}
                        onClick={() => setActiveSectionId(sec.id)}
                        className={`rounded-xl border bg-white transition-colors ${
                          isActive ? 'border-[#1E3A5F]/50' : 'border-slate-200'
                        }`}
                      >
                        {/* Section header bar */}
                        <div className="p-3 border-b border-slate-100 bg-slate-50/70 rounded-t-xl space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={sec.title}
                              maxLength={200}
                              onChange={(e) =>
                                handleUpdateSection(sec.id, { title: e.target.value })
                              }
                              placeholder="Section title (e.g., Part I — Choose the Best Answer)"
                              className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
                            />
                            <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap px-1.5">
                              {formatMarks(secSummary.totalMarks)} m
                            </span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <IconBtn
                                title="Move section up"
                                disabled={secIdx === 0}
                                onClick={() => handleMoveSection(sec.id, -1)}
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </IconBtn>
                              <IconBtn
                                title="Move section down"
                                disabled={secIdx === paper.sections.length - 1}
                                onClick={() => handleMoveSection(sec.id, 1)}
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </IconBtn>
                              <IconBtn
                                title="Delete section"
                                disabled={paper.sections.length <= 1}
                                danger
                                onClick={() => handleDeleteSection(sec.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </IconBtn>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={sec.instruction}
                            maxLength={500}
                            onChange={(e) =>
                              handleUpdateSection(sec.id, { instruction: e.target.value })
                            }
                            placeholder="Optional subheading / section instruction (e.g., Answer all questions)"
                            className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-[#1E3A5F]"
                          />
                        </div>

                        {/* Questions inside section */}
                        <div className="divide-y divide-slate-100">
                          {secSummary.questions.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs text-slate-400">
                              Use the buttons below to add a question or MCQ to this section.
                            </div>
                          ) : (
                            secSummary.questions.map((q, qIdx) => {
                              const resolvedNum = resolveQuestionNumber(
                                q,
                                autoNumMap.get(q.id) ?? qIdx,
                                paper.layout.numberStyle
                              );
                              return (
                                <div key={q.id} className="p-3.5 space-y-2.5">
                                  {/* Question meta toolbar */}
                                  <div className="flex flex-wrap items-center gap-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-mono font-semibold text-slate-900 min-w-[26px]">
                                        {resolvedNum}
                                      </span>
                                      <input
                                        type="text"
                                        value={q.manualNumber}
                                        maxLength={24}
                                        onChange={(e) =>
                                          handleUpdateQuestion(q.id, {
                                            manualNumber: e.target.value,
                                          })
                                        }
                                        placeholder="Auto #"
                                        title="Leave blank for automatic numbering, or type e.g. 1(a)"
                                        className="w-16 h-7 px-2 rounded border border-slate-200 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#1E3A5F]"
                                      />
                                    </div>

                                    <select
                                      value={q.type}
                                      onChange={(e) =>
                                        handleUpdateQuestion(q.id, {
                                          type: e.target.value === 'mcq' ? 'mcq' : 'descriptive',
                                        })
                                      }
                                      className="h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A5F]"
                                    >
                                      <option value="descriptive">Descriptive</option>
                                      <option value="mcq">MCQ (A–D)</option>
                                    </select>

                                    <div className="flex items-center gap-1">
                                      <select
                                        value={
                                          QUICK_MARKS.includes(q.marks as (typeof QUICK_MARKS)[number])
                                            ? q.marks
                                            : 'custom'
                                        }
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          if (v !== 'custom') {
                                            handleUpdateQuestion(q.id, { marks: Number(v) });
                                          }
                                        }}
                                        className="h-7 px-1.5 rounded border border-slate-200 bg-white text-xs font-mono text-slate-800 focus:outline-none focus:border-[#1E3A5F]"
                                      >
                                        {QUICK_MARKS.map((m) => (
                                          <option key={m} value={m}>
                                            {m} {m === 1 ? 'Mark' : 'Marks'}
                                          </option>
                                        ))}
                                        <option value="custom">Custom</option>
                                      </select>
                                      <input
                                        type="number"
                                        min={0}
                                        max={500}
                                        step="0.5"
                                        value={q.marks}
                                        onChange={(e) =>
                                          handleUpdateQuestion(q.id, {
                                            marks: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        aria-label="Question marks"
                                        className="w-14 h-7 px-1.5 rounded border border-slate-200 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
                                      />
                                    </div>

                                    {paper.sections.length > 1 && (
                                      <select
                                        value={q.sectionId}
                                        onChange={(e) =>
                                          handleUpdateQuestion(q.id, {
                                            sectionId: e.target.value,
                                          })
                                        }
                                        title="Move to section"
                                        className="h-7 px-1.5 rounded border border-slate-200 bg-white text-xs text-slate-700 max-w-[130px] focus:outline-none focus:border-[#1E3A5F]"
                                      >
                                        {paper.sections.map((targetSec) => (
                                          <option key={targetSec.id} value={targetSec.id}>
                                            → {targetSec.title}
                                          </option>
                                        ))}
                                      </select>
                                    )}

                                    <div className="flex items-center gap-0.5 ml-auto">
                                      <IconBtn
                                        title="Move up"
                                        disabled={qIdx === 0}
                                        onClick={() => handleMoveQuestion(q.id, sec.id, -1)}
                                      >
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      </IconBtn>
                                      <IconBtn
                                        title="Move down"
                                        disabled={qIdx === secSummary.questions.length - 1}
                                        onClick={() => handleMoveQuestion(q.id, sec.id, 1)}
                                      >
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      </IconBtn>
                                      <IconBtn
                                        title="Duplicate question"
                                        onClick={() => handleDuplicateQuestion(q.id)}
                                      >
                                        <Copy className="w-3.5 h-3.5" />
                                      </IconBtn>
                                      <IconBtn
                                        title="Delete question"
                                        danger
                                        onClick={() => handleDeleteQuestion(q.id)}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </IconBtn>
                                    </div>
                                  </div>

                                  {/* Question rich-text input */}
                                  <RichTextEditor
                                    value={q.html}
                                    onChange={(html) => handleUpdateQuestion(q.id, { html })}
                                    paperFont={paper.layout.fontFamily}
                                    minHeight={68}
                                  />

                                  {/* MCQ options */}
                                  {q.type === 'mcq' && (
                                    <div className="space-y-2 pt-1">
                                      <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-medium text-slate-500">
                                          MCQ Options (A–D)
                                        </span>
                                        <div className="flex items-center gap-1 text-[11px] text-slate-500">
                                          <span>Columns:</span>
                                          {([1, 2, 4] as const).map((cols) => (
                                            <button
                                              key={cols}
                                              type="button"
                                              onClick={() =>
                                                handleUpdateQuestion(q.id, { mcqColumns: cols })
                                              }
                                              className={`px-1.5 py-0.5 rounded font-mono ${
                                                q.mcqColumns === cols
                                                  ? 'bg-[#1E3A5F] text-white'
                                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                              }`}
                                            >
                                              {cols}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {q.options.map((opt) => (
                                          <div key={opt.label} className="flex items-start gap-1.5">
                                            <span className="text-xs font-semibold text-slate-700 pt-2 w-6 shrink-0">
                                              ({opt.label})
                                            </span>
                                            <div className="flex-1 min-w-0">
                                              <RichTextEditor
                                                value={opt.html}
                                                compact
                                                minHeight={36}
                                                paperFont={paper.layout.fontFamily}
                                                placeholder={`Option ${opt.label}`}
                                                onChange={(html) => {
                                                  const nextOpts = q.options.map((o) =>
                                                    o.label === opt.label ? { ...o, html } : o
                                                  );
                                                  handleUpdateQuestion(q.id, { options: nextOpts });
                                                }}
                                              />
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Optional answer lines */}
                                  {q.type === 'descriptive' && (
                                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                      <span>Answer lines below question:</span>
                                      <select
                                        value={q.spaceLines}
                                        onChange={(e) =>
                                          handleUpdateQuestion(q.id, {
                                            spaceLines: Number(e.target.value),
                                          })
                                        }
                                        className="h-6 px-1.5 rounded border border-slate-200 bg-white text-[11px] text-slate-700"
                                      >
                                        <option value={0}>None</option>
                                        {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                                          <option key={n} value={n}>
                                            {n} lines
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* Quick add buttons */}
                        <div className="px-3 py-2.5 bg-slate-50/60 border-t border-slate-100 rounded-b-xl flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-slate-500 mr-1">Add:</span>
                          {QUICK_MARKS.map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleAddQuestion(sec.id, m, 'descriptive')}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-[#1E3A5F] hover:text-[#1E3A5F] rounded-md whitespace-nowrap tabular-nums"
                            >
                              + {m}m
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleAddQuestion(sec.id, 1, 'mcq')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1E3A5F] bg-[#1E3A5F]/5 border border-[#1E3A5F]/20 hover:bg-[#1E3A5F]/10 rounded-md whitespace-nowrap"
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                            + MCQ
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleAddSection}
                    className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 text-xs font-medium text-slate-600 hover:border-[#1E3A5F] hover:text-[#1E3A5F] hover:bg-white transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Add New Section / Subheading
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Right Live A4 Preview Desk */}
        {viewMode !== 'edit' && (
          <div className="flex-1 flex flex-col bg-[#E8EAEE] min-w-0 min-h-0">
            {/* Preview toolbar */}
            <div className="flex items-center justify-between px-4 py-2 bg-[#F1F3F6] border-b border-slate-200 shrink-0">
              <div className="text-xs text-slate-600 font-medium whitespace-nowrap">
                A4 {paper.layout.orientation === 'landscape' ? 'Landscape (297×210mm)' : 'Portrait (210×297mm)'}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.35, Math.round((z - 0.1) * 100) / 100))}
                  className="w-7 h-7 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-700 w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 100) / 100))}
                  className="w-7 h-7 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={fitZoom}
                  className="px-2 h-7 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Fit
                </button>
              </div>
            </div>

            <div
              ref={previewWrapRef}
              className="flex-1 overflow-auto p-5 sm:p-6"
            >
              <PaperSheetPreview paper={paper} zoom={zoom} />
            </div>
          </div>
        )}
      </div>

      {/* Print-only native vector output */}
      <div className="print-only-root hidden">
        <PaperSheetPreview paper={paper} printOnly />
      </div>

      {/* Camera OCR Scanner Modal */}
      {showScanner && (
        <PageScannerModal
          sections={paper.sections}
          activeSectionId={activeSectionId}
          onClose={() => setShowScanner(false)}
          onInsertQuestions={handleOcrInsert}
        />
      )}

      {/* Save as Template Modal */}
      {showTemplateModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Save as Blank Template</h3>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Saves your institution header, logo, A4 layout, and section headings without copying any questions.
            </p>
            <div className="space-y-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Template Name</span>
                <input
                  type="text"
                  value={tplName}
                  maxLength={120}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="e.g., Term Exam — Standard Pattern"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Description (Optional)</span>
                <input
                  type="text"
                  value={tplDesc}
                  maxLength={300}
                  onChange={(e) => setTplDesc(e.target.value)}
                  placeholder="e.g., 3 parts, A4 Portrait, Serif"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!tplName.trim() || savingTpl}
                onClick={() => void handleTemplateSubmit()}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 rounded-lg"
              >
                {savingTpl ? 'Saving…' : 'Save Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
  disabled = false,
  danger = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`w-7 h-7 rounded flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
        danger
          ? 'text-slate-500 hover:bg-red-50 hover:text-red-600'
          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      {children}
    </button>
  );
}
