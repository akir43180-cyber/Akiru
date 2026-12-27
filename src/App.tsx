import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  FileText,
  LayoutTemplate,
  Download,
  Settings,
  FilePlus2,
  LogIn,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import { exportPaperToPdf } from './lib/pdfExport';
import {
  clearLocalDraft,
  deletePaper,
  deleteTemplate,
  duplicatePaper,
  getPreferences,
  listPapers,
  listTemplates,
  loadLocalDraft,
  renamePaper,
  saveLocalDraft,
  savePaper,
  savePreferences,
  saveTemplate,
} from './lib/storage';
import {
  createBlankPaper,
  createDefaultPreferences,
  makeId,
  type AppRoute,
  type PaperHeader,
  type PaperLayout,
  type PaperTemplate,
  type QuestionPaper,
  type UserPreferences,
} from './types/paper';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PaperEditor } from './components/PaperEditor';
import { SettingsView } from './components/SettingsView';
import { TemplatesView } from './components/TemplatesView';

function AppShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [templates, setTemplates] = useState<PaperTemplate[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(createDefaultPreferences(''));
  const [loadingData, setLoadingData] = useState(false);

  const [activePaper, setActivePaper] = useState<QuestionPaper | null>(null);
  const [activePaperIsNew, setActivePaperIsNew] = useState(false);
  const [openScannerOnEnter, setOpenScannerOnEnter] = useState(false);
  const [exportingPaperId, setExportingPaperId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [localDraftAvailable, setLocalDraftAvailable] = useState<boolean>(
    () => loadLocalDraft() !== null
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setPapers([]);
      setTemplates([]);
      setPreferences(createDefaultPreferences(''));
      return;
    }

    let cancelled = false;
    setLoadingData(true);
    void (async () => {
      try {
        const [pList, tList, prefs] = await Promise.all([
          listPapers(user.uid),
          listTemplates(user.uid),
          getPreferences(user.uid),
        ]);
        if (!cancelled) {
          setPapers((prev) => {
            const byId = new Map<string, QuestionPaper>();
            for (const p of pList) byId.set(p.id, p);
            for (const p of prev) {
              if (p.ownerId === user.uid) {
                const existing = byId.get(p.id);
                if (!existing || p.updatedAtMs > existing.updatedAtMs) {
                  byId.set(p.id, p);
                }
              }
            }
            return Array.from(byId.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
          });
          setTemplates(tList);
          setPreferences(prefs);
        }
      } catch (err) {
        if (!cancelled) {
          showToast(err instanceof Error ? err.message : 'Failed to load saved papers.');
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Persist unsaved edits locally only while signed out so no work is ever lost
  useEffect(() => {
    if (!user && activePaper && route === 'editor') {
      saveLocalDraft(activePaper);
      setLocalDraftAvailable(true);
    }
  }, [user, activePaper, route]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setRoute('dashboard');
    setActivePaper(null);
  };

  const handleCreateNewPaper = (openScanner = false) => {
    const blank = createBlankPaper(user?.uid ?? '', preferences);
    setActivePaper(blank);
    setActivePaperIsNew(true);
    setOpenScannerOnEnter(openScanner);
    setRoute('editor');
    setSidebarOpen(false);
  };

  const handleResumeDraft = () => {
    const draft = loadLocalDraft();
    if (!draft) return;
    setActivePaper(draft);
    setActivePaperIsNew(true);
    setOpenScannerOnEnter(false);
    setRoute('editor');
  };

  const handleOpenPaper = (paper: QuestionPaper) => {
    setActivePaper(paper);
    setActivePaperIsNew(false);
    setOpenScannerOnEnter(false);
    setRoute('editor');
  };

  const handleUseTemplate = (tpl: PaperTemplate) => {
    const now = Date.now();
    const newPaper: QuestionPaper = {
      id: makeId('paper'),
      ownerId: user?.uid ?? '',
      title: `${tpl.name} Paper`,
      header: { ...tpl.header, date: new Date().toISOString().slice(0, 10) },
      layout: { ...tpl.layout },
      sections: tpl.sections.map((s) => ({ ...s, id: makeId('sec') })),
      questions: [],
      totalMarks: 0,
      questionCount: 0,
      createdAtMs: now,
      updatedAtMs: now,
    };
    setActivePaper(newPaper);
    setActivePaperIsNew(true);
    setOpenScannerOnEnter(false);
    setRoute('editor');
  };

  const handleSavePaper = async (paper: QuestionPaper): Promise<boolean> => {
    if (!user) {
      saveLocalDraft(paper);
      setLocalDraftAvailable(true);
      try {
        const signedInUser = await signInWithGoogle();
        const saved = await savePaper(
          signedInUser.uid,
          { ...paper, ownerId: signedInUser.uid },
          activePaperIsNew
        );
        clearLocalDraft();
        setLocalDraftAvailable(false);
        setActivePaper(saved);
        setActivePaperIsNew(false);
        setPapers((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
        showToast('Question paper saved to cloud.');
        return true;
      } catch {
        showToast('Draft kept locally. Sign in with Google to save permanently.');
        return false;
      }
    }

    const saved = await savePaper(user.uid, paper, activePaperIsNew);
    clearLocalDraft();
    setLocalDraftAvailable(false);
    setActivePaper(saved);
    setActivePaperIsNew(false);
    setPapers((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
    showToast('Question paper saved.');
    return true;
  };

  const handleRenamePaper = async (paperId: string, newTitle: string) => {
    if (!user) return;
    await renamePaper(user.uid, paperId, newTitle);
    setPapers((prev) =>
      prev.map((p) => (p.id === paperId ? { ...p, title: newTitle, updatedAtMs: Date.now() } : p))
    );
    showToast('Paper renamed.');
  };

  const handleDuplicatePaper = async (paper: QuestionPaper) => {
    if (!user) return;
    const copy = await duplicatePaper(user.uid, paper);
    setPapers((prev) => [copy, ...prev]);
    showToast('Paper duplicated.');
  };

  const handleDeletePaper = async (paperId: string) => {
    if (!user) return;
    await deletePaper(user.uid, paperId);
    setPapers((prev) => prev.filter((p) => p.id !== paperId));
    showToast('Paper deleted.');
  };

  const handleSaveAsTemplate = async (
    name: string,
    description: string,
    paper: QuestionPaper
  ) => {
    if (!user) return;
    const now = Date.now();
    const tpl: PaperTemplate = {
      id: makeId('tpl'),
      ownerId: user.uid,
      name,
      description,
      header: { ...paper.header },
      layout: { ...paper.layout },
      sections: paper.sections.map((s) => ({ ...s })),
      createdAtMs: now,
      updatedAtMs: now,
    };
    const saved = await saveTemplate(user.uid, tpl, true);
    setTemplates((prev) => [saved, ...prev]);
    showToast('Template saved.');
  };

  const handleCreateTemplate = async (tpl: PaperTemplate) => {
    if (!user) return;
    const saved = await saveTemplate(user.uid, tpl, true);
    setTemplates((prev) => [saved, ...prev]);
    showToast('Template created.');
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!user) return;
    await deleteTemplate(user.uid, templateId);
    setTemplates((prev) => prev.filter((t) => t.id !== templateId));
    showToast('Template deleted.');
  };

  const handleSavePreferences = async (next: UserPreferences) => {
    if (!user) return;
    const saved = await savePreferences(user.uid, next);
    setPreferences(saved);
    showToast('Settings saved.');
  };

  const handleSaveHeaderAsDefault = async (header: PaperHeader, layout: PaperLayout) => {
    if (!user) return;
    const nextPrefs: UserPreferences = {
      ...preferences,
      ownerId: user.uid,
      defaultSchoolName: header.schoolName,
      defaultSubtitle: header.subtitle,
      defaultLogoDataUrl: header.logoDataUrl,
      defaultDuration: header.duration,
      defaultInstructions: header.instructions,
      defaultOrientation: layout.orientation,
      defaultFontFamily: layout.fontFamily,
      defaultFontSize: layout.fontSize,
      defaultLineSpacing: layout.lineSpacing,
      defaultMarginMm: layout.marginMm,
      defaultShowBorder: layout.showBorder,
      defaultShowHeaderOnAllPages: layout.showHeaderOnAllPages,
      defaultShowPageNumbers: layout.showPageNumbers,
    };
    const saved = await savePreferences(user.uid, nextPrefs);
    setPreferences(saved);
    showToast('Institution defaults updated.');
  };

  const handleExportSavedPaper = async (paper: QuestionPaper) => {
    setExportingPaperId(paper.id);
    try {
      await exportPaperToPdf(paper);
      showToast(`Exported ${paper.title}.pdf`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExportingPaperId(null);
    }
  };

  if (route === 'editor' && activePaper) {
    return (
      <>
        <PaperEditor
          paper={activePaper}
          isNew={activePaperIsNew}
          isSignedIn={Boolean(user)}
          openScannerInitially={openScannerOnEnter}
          onChange={setActivePaper}
          onSave={handleSavePaper}
          onSaveAsTemplate={handleSaveAsTemplate}
          onSaveHeaderAsDefault={handleSaveHeaderAsDefault}
          onBack={() => {
            setOpenScannerOnEnter(false);
            setRoute('dashboard');
          }}
        />
        {toast && <Toast message={toast} />}
      </>
    );
  }

  const navItems: { id: Exclude<AppRoute, 'editor'>; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'papers', label: 'Saved Papers', icon: FileText },
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    { id: 'export', label: 'PDF Export', icon: Download },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-[#F5F6F8] text-[#0F172A]">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[248px] bg-white border-r border-slate-200 flex flex-col transform transition-transform duration-150 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setRoute('dashboard')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            ExamPress
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={() => handleCreateNewPaper(false)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            New Paper
          </button>
        </div>

        <nav className="flex-1 px-3 py-1 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRoute(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-100 text-[#1E3A5F]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Account footer */}
        <div className="p-3 border-t border-slate-200 shrink-0">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {user.displayName || 'Account'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                title="Sign out"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          )}
        </div>
      </aside>

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-600 truncate">
              {navItems.find((n) => n.id === route)?.label ?? 'Dashboard'}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleCreateNewPaper(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Create Paper
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          {(route === 'dashboard' || route === 'papers' || route === 'export') && (
            <DashboardView
              mode={route}
              papers={papers}
              templatesCount={templates.length}
              defaultOrientation={preferences.defaultOrientation}
              loading={loadingData}
              isSignedIn={Boolean(user)}
              hasLocalDraft={localDraftAvailable}
              exportingPaperId={exportingPaperId}
              onSignIn={() => void handleSignIn()}
              onCreateNew={() => handleCreateNewPaper(false)}
              onCreateWithScanner={() => handleCreateNewPaper(true)}
              onResumeDraft={handleResumeDraft}
              onOpenTemplates={() => setRoute('templates')}
              onOpenPaper={handleOpenPaper}
              onExportPdf={handleExportSavedPaper}
              onRenamePaper={handleRenamePaper}
              onDuplicatePaper={handleDuplicatePaper}
              onDeletePaper={handleDeletePaper}
            />
          )}

          {route === 'templates' && (
            <TemplatesView
              templates={templates}
              preferences={preferences}
              isSignedIn={Boolean(user)}
              onSignIn={() => void handleSignIn()}
              onUseTemplate={handleUseTemplate}
              onCreateTemplate={handleCreateTemplate}
              onDeleteTemplate={handleDeleteTemplate}
            />
          )}

          {route === 'settings' && (
            <SettingsView
              preferences={preferences}
              isSignedIn={Boolean(user)}
              onSignIn={() => void handleSignIn()}
              onSave={handleSavePreferences}
            />
          )}
        </main>
      </div>

      {toast && <Toast message={toast} />}
    </div>
  );
}

function Toast({ message }: { message: string }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg max-w-sm">
      {message}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
