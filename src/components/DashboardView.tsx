import { useMemo, useState } from 'react';
import {
  FilePlus2,
  ScanText,
  LayoutTemplate,
  Download,
  Search,
  Copy,
  Trash2,
  Pencil,
  FolderOpen,
  Check,
  X,
  LogIn,
  Loader2,
} from 'lucide-react';
import { formatMarks, formatShortDate } from '../lib/paperCalc';
import type { QuestionPaper } from '../types/paper';

interface DashboardViewProps {
  mode: 'dashboard' | 'papers' | 'export';
  papers: QuestionPaper[];
  templatesCount: number;
  defaultOrientation: 'portrait' | 'landscape';
  loading: boolean;
  isSignedIn: boolean;
  hasLocalDraft: boolean;
  exportingPaperId: string | null;
  onSignIn: () => void;
  onCreateNew: () => void;
  onCreateWithScanner: () => void;
  onResumeDraft: () => void;
  onOpenTemplates: () => void;
  onOpenPaper: (paper: QuestionPaper) => void;
  onExportPdf: (paper: QuestionPaper) => Promise<void>;
  onRenamePaper: (paperId: string, newTitle: string) => Promise<void>;
  onDuplicatePaper: (paper: QuestionPaper) => Promise<void>;
  onDeletePaper: (paperId: string) => Promise<void>;
}

export function DashboardView({
  mode,
  papers,
  templatesCount,
  defaultOrientation,
  loading,
  isSignedIn,
  hasLocalDraft,
  exportingPaperId,
  onSignIn,
  onCreateNew,
  onCreateWithScanner,
  onResumeDraft,
  onOpenTemplates,
  onOpenPaper,
  onExportPdf,
  onRenamePaper,
  onDuplicatePaper,
  onDeletePaper,
}: DashboardViewProps) {
  const [search, setSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return papers;
    return papers.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.header.subject.toLowerCase().includes(q) ||
        p.header.classStandard.toLowerCase().includes(q) ||
        p.header.examName.toLowerCase().includes(q)
    );
  }, [papers, search]);

  const submitRename = async (paperId: string) => {
    const clean = renameText.trim();
    if (!clean) return;
    setBusyId(paperId);
    try {
      await onRenamePaper(paperId, clean);
      setRenamingId(null);
      setRenameText('');
    } finally {
      setBusyId(null);
    }
  };

  const title =
    mode === 'papers'
      ? 'Saved Question Papers'
      : mode === 'export'
      ? 'PDF Export Center'
      : 'Question Paper Studio';

  const subtitle =
    mode === 'papers'
      ? 'Reopen, rename, duplicate, or manage your saved bilingual exams.'
      : mode === 'export'
      ? 'Generate printable A4 Portrait or Landscape PDFs with embedded Tamil and English Unicode fonts.'
      : 'Create manual Tamil & English A4 question papers with accurate formatting and print-ready PDF export.';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          New Question Paper
        </button>
      </div>

      {/* Sign-in notice for cloud storage */}
      {!isSignedIn && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-white border border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Sign in to save papers to the cloud</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              You can draft and export PDFs immediately. Sign in with Google to save, reopen, rename, duplicate, and sync your papers and institution logo across refreshes.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasLocalDraft && (
              <button
                type="button"
                onClick={onResumeDraft}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Resume Draft
              </button>
            )}
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          </div>
        </div>
      )}

      {/* Dashboard summary + quick actions */}
      {mode === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={onCreateNew}
              className="text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-[#1E3A5F]/50 transition-colors group"
            >
              <div className="w-9 h-9 rounded-lg bg-[#1E3A5F]/8 text-[#1E3A5F] flex items-center justify-center mb-3 group-hover:bg-[#1E3A5F] group-hover:text-white transition-colors">
                <FilePlus2 className="w-4 h-4" />
              </div>
              <div className="text-sm font-semibold text-slate-900">Create New Paper</div>
              <p className="text-xs text-slate-500 mt-1">
                Start a blank A4 sheet with custom header, sections, marks, and Tamil/English typing.
              </p>
            </button>

            <button
              type="button"
              onClick={onCreateWithScanner}
              className="text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-[#1E3A5F]/50 transition-colors group"
            >
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-3 group-hover:bg-[#1E3A5F] group-hover:text-white transition-colors">
                <ScanText className="w-4 h-4" />
              </div>
              <div className="text-sm font-semibold text-slate-900">Scan Textbook Pages</div>
              <p className="text-xs text-slate-500 mt-1">
                Use your camera to scan multiple pages with Tamil & English OCR and edit before adding.
              </p>
            </button>

            <button
              type="button"
              onClick={onOpenTemplates}
              className="text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-[#1E3A5F]/50 transition-colors group"
            >
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-3 group-hover:bg-[#1E3A5F] group-hover:text-white transition-colors">
                <LayoutTemplate className="w-4 h-4" />
              </div>
              <div className="text-sm font-semibold text-slate-900">Structure Templates</div>
              <p className="text-xs text-slate-500 mt-1">
                Reuse your saved headers, logos, and section layouts without retyping them each exam.
              </p>
            </button>
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-200 bg-white border border-slate-200 rounded-xl">
            <div className="px-5 py-4">
              <div className="text-xs text-slate-500">Saved Papers</div>
              <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                {papers.length}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-xs text-slate-500">Templates</div>
              <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                {templatesCount}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-xs text-slate-500">Default Sheet</div>
              <div className="text-2xl font-semibold text-slate-900 capitalize mt-0.5">
                A4 {defaultOrientation}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Papers list / table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            {mode === 'dashboard' ? 'Recent Saved Papers' : mode === 'export' ? 'Select a Paper to Export' : 'All Papers'}
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, class, subject…"
              className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">
              {search.trim()
                ? 'No papers match your search.'
                : isSignedIn
                ? 'No saved question papers yet'
                : 'Sign in or create a blank question paper to get started'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {search.trim()
                ? 'Try a different keyword or clear your search filter.'
                : 'All question papers you create and save appear here for quick reopening, duplication, and PDF export.'}
            </p>
            {!search.trim() && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Create First Question Paper
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((paper) => {
              const isRenaming = renamingId === paper.id;
              const isConfirmDelete = confirmDeleteId === paper.id;
              const isExporting = exportingPaperId === paper.id;
              const metaItems = [
                paper.header.classStandard.trim(),
                paper.header.subject.trim(),
                `A4 ${paper.layout.orientation === 'landscape' ? 'Landscape' : 'Portrait'}`,
                paper.updatedAtMs ? `Updated ${formatShortDate(paper.updatedAtMs)}` : '',
              ].filter(Boolean);

              return (
                <div
                  key={paper.id}
                  className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    {isRenaming ? (
                      <div className="flex items-center gap-2 max-w-md">
                        <input
                          type="text"
                          value={renameText}
                          maxLength={160}
                          autoFocus
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void submitRename(paper.id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="flex-1 h-8 px-2.5 text-sm rounded border border-[#1E3A5F] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={busyId === paper.id}
                          onClick={() => void submitRename(paper.id)}
                          className="w-8 h-8 rounded bg-[#1E3A5F] text-white flex items-center justify-center"
                          aria-label="Confirm rename"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="w-8 h-8 rounded border border-slate-200 text-slate-600 flex items-center justify-center"
                          aria-label="Cancel rename"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenPaper(paper)}
                        className="text-sm font-semibold text-slate-900 hover:text-[#1E3A5F] text-left truncate max-w-full block"
                      >
                        {paper.title}
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                      {metaItems.map((item, i) => (
                        <span key={i} className="inline-flex items-center gap-2">
                          {i > 0 && <span aria-hidden="true">·</span>}
                          <span>{item}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right font-mono tabular-nums text-xs">
                      <div className="font-semibold text-slate-900">
                        {formatMarks(paper.totalMarks)} Marks
                      </div>
                      <div className="text-slate-500">{paper.questionCount} Qs</div>
                    </div>

                    {isConfirmDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === paper.id}
                          onClick={async () => {
                            setBusyId(paper.id);
                            try {
                              await onDeletePaper(paper.id);
                              setConfirmDeleteId(null);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md whitespace-nowrap"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-white whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenPaper(paper)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-md whitespace-nowrap"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Open
                        </button>
                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() => void onExportPdf(paper)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-md whitespace-nowrap"
                        >
                          {isExporting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          PDF
                        </button>
                        <button
                          type="button"
                          title="Rename"
                          onClick={() => {
                            setRenamingId(paper.id);
                            setRenameText(paper.title);
                            setConfirmDeleteId(null);
                          }}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Duplicate"
                          disabled={busyId === paper.id}
                          onClick={async () => {
                            setBusyId(paper.id);
                            try {
                              await onDuplicatePaper(paper);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => setConfirmDeleteId(paper.id)}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
