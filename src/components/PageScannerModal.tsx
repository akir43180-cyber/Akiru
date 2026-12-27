import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ScanText,
  X,
  Trash2,
  Plus,
  RotateCw,
  Check,
  Loader2,
  AlertCircle,
  FilePlus2,
} from 'lucide-react';
import { createWorker } from 'tesseract.js';
import { preprocessPageForOcr } from '../lib/imageUtils';
import type { PaperSection } from '../types/paper';
import { QUICK_MARKS } from '../types/paper';

interface ScannedPage {
  id: string;
  dataUrl: string;
  text: string;
  status: 'pending' | 'scanning' | 'done' | 'error';
  errorMsg?: string;
}

interface PageScannerModalProps {
  sections: PaperSection[];
  activeSectionId: string;
  onClose: () => void;
  onInsertQuestions: (
    sectionId: string,
    items: { text: string; marks: number }[]
  ) => void;
}

type OcrLang = 'eng+tam' | 'tam' | 'eng';

export function PageScannerModal({
  sections,
  activeSectionId,
  onClose,
  onInsertQuestions,
}: PageScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [ocrLang, setOcrLang] = useState<OcrLang>('eng+tam');
  const [enhanceContrast, setEnhanceContrast] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStatusLabel, setScanStatusLabel] = useState('');
  const [targetSectionId, setTargetSectionId] = useState(activeSectionId || sections[0]?.id || '');
  const [defaultMarks, setDefaultMarks] = useState<number>(2);
  const [splitMode, setSplitMode] = useState<'single' | 'numbered'>('single');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    stopCamera();
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Upload textbook photos instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera permission was denied.';
      setCameraError(`Unable to start camera (${msg}). You can upload page images below.`);
      setCameraActive(false);
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraActive) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

    const newPage: ScannedPage = {
      id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dataUrl,
      text: '',
      status: 'pending',
    };
    setPages((prev) => [...prev, newPage]);
    setSelectedPageId(newPage.id);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const newPage: ScannedPage = {
          id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          dataUrl: String(reader.result),
          text: '',
          status: 'pending',
        };
        setPages((prev) => [...prev, newPage]);
        setSelectedPageId((curr) => curr ?? newPage.id);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removePage = (id: string) => {
    setPages((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (selectedPageId === id) {
        setSelectedPageId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const runOcrOnPages = async (targetIds: string[]) => {
    if (!targetIds.length || isScanning) return;
    setIsScanning(true);
    setScanProgress(0);
    setScanStatusLabel(`Loading ${ocrLang === 'eng+tam' ? 'Tamil + English' : ocrLang === 'tam' ? 'Tamil' : 'English'} OCR engine…`);

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      worker = await createWorker(ocrLang, 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setScanProgress(Math.round((m.progress || 0) * 100));
            setScanStatusLabel('Extracting text from page…');
          } else if (m.status) {
            setScanStatusLabel(m.status);
          }
        },
      });

      for (let i = 0; i < targetIds.length; i += 1) {
        const pid = targetIds[i];
        const pg = pages.find((p) => p.id === pid);
        if (!pg) continue;

        setPages((prev) =>
          prev.map((item) => (item.id === pid ? { ...item, status: 'scanning', errorMsg: undefined } : item))
        );
        setSelectedPageId(pid);
        setScanStatusLabel(`Scanning page ${i + 1} of ${targetIds.length}…`);

        try {
          const prepared = await preprocessPageForOcr(pg.dataUrl, enhanceContrast);
          const result = await worker.recognize(prepared);
          const extracted = (result.data?.text ?? '').trim();
          setPages((prev) =>
            prev.map((item) =>
              item.id === pid
                ? {
                    ...item,
                    text: extracted,
                    status: 'done',
                  }
                : item
            )
          );
        } catch (err) {
          setPages((prev) =>
            prev.map((item) =>
              item.id === pid
                ? {
                    ...item,
                    status: 'error',
                    errorMsg: err instanceof Error ? err.message : 'OCR failed on this page.',
                  }
                : item
            )
          );
        }
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `OCR engine error: ${err.message}`
          : 'Could not initialize OCR engine. Check your internet connection to download language data.'
      );
    } finally {
      if (worker) {
        await worker.terminate();
      }
      setIsScanning(false);
      setScanProgress(0);
      setScanStatusLabel('');
    }
  };

  const selectedPage = pages.find((p) => p.id === selectedPageId) ?? pages[0] ?? null;
  const combinedText = pages
    .map((p) => p.text.trim())
    .filter(Boolean)
    .join('\n\n');

  const parseSplitQuestions = (raw: string): string[] => {
    const cleaned = raw.trim();
    if (!cleaned) return [];
    // Split on leading question numbers like "1.", "2)", "Q3.", "(4)"
    const parts = cleaned
      .split(/\n(?=(?:Q\.?\s*\d+|\(\d+\)|\d+[.)])\s+)/i)
      .map((chunk) => chunk.replace(/^(?:Q\.?\s*\d+|\(\d+\)|\d+[.)])\s*/i, '').trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : [cleaned];
  };

  const handleInsert = () => {
    if (!combinedText.trim()) return;
    const secId = targetSectionId || sections[0]?.id;
    if (!secId) return;

    if (splitMode === 'numbered') {
      const items = parseSplitQuestions(combinedText).map((text) => ({
        text,
        marks: defaultMarks,
      }));
      onInsertQuestions(secId, items);
    } else {
      onInsertQuestions(secId, [{ text: combinedText, marks: defaultMarks }]);
    }
    stopCamera();
    onClose();
  };

  const pendingIds = pages.filter((p) => p.status !== 'done').map((p) => p.id);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Textbook Page Scanner (OCR)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              On-device Tamil and English text extraction · Review and edit before inserting
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
          {/* Left column: Camera & multi-page queue */}
          <div className="lg:col-span-6 p-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col gap-3">
            {/* Language & enhancement controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'eng+tam', label: 'Tamil + English' },
                    { id: 'tam', label: 'தமிழ் Only' },
                    { id: 'eng', label: 'English Only' },
                  ] as const
                ).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setOcrLang(lang.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      ocrLang === lang.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={enhanceContrast}
                  onChange={(e) => setEnhanceContrast(e.target.checked)}
                  className="rounded border-slate-300 text-[#1E3A5F] focus:ring-[#1E3A5F]"
                />
                Boost contrast
              </label>
            </div>

            {cameraError && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* Live camera viewport or captured page preview */}
            <div className="relative bg-slate-900 rounded-lg overflow-hidden aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-contain ${cameraActive ? 'block' : 'hidden'}`}
              />
              {!cameraActive && selectedPage ? (
                <img
                  src={selectedPage.dataUrl}
                  alt="Scanned page preview"
                  className="w-full h-full object-contain"
                />
              ) : null}
              {!cameraActive && !selectedPage && (
                <div className="text-center p-6 text-slate-300">
                  <Camera className="w-10 h-10 mx-auto mb-2 opacity-60" />
                  <p className="text-sm font-medium text-white">Capture one or more textbook pages</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Start your device camera or upload clear photos of printed pages.
                  </p>
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {/* Camera / Upload actions */}
            <div className="flex flex-wrap items-center gap-2">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Start Camera
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Capture Page
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = facingMode === 'environment' ? 'user' : 'environment';
                      setFacingMode(next);
                      void startCamera(next);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Flip Camera
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    Stop
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Photos
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleFileUpload}
              />

              {pages.length > 0 && (
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void runOcrOnPages(pendingIds.length ? pendingIds : pages.map((p) => p.id))}
                  className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                >
                  {isScanning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ScanText className="w-3.5 h-3.5" />
                  )}
                  {pendingIds.length ? `Scan ${pendingIds.length} Page${pendingIds.length > 1 ? 's' : ''}` : 'Re-scan All'}
                </button>
              )}
            </div>

            {isScanning && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>{scanStatusLabel}</span>
                  <span className="font-mono tabular-nums">{scanProgress}%</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1E3A5F] transition-all duration-150"
                    style={{ width: `${Math.max(4, scanProgress)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Multi-page thumbnail strip */}
            {pages.length > 0 && (
              <div>
                <div className="text-xs font-medium text-slate-600 mb-1.5">
                  Captured Pages ({pages.length})
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {pages.map((pg, idx) => (
                    <div
                      key={pg.id}
                      onClick={() => {
                        stopCamera();
                        setSelectedPageId(pg.id);
                      }}
                      className={`relative shrink-0 w-20 h-24 rounded-lg border overflow-hidden cursor-pointer transition-colors ${
                        selectedPage?.id === pg.id
                          ? 'border-[#1E3A5F] ring-2 ring-[#1E3A5F]/15'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <img src={pg.dataUrl} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-slate-900/75 text-white text-[10px] px-1.5 py-0.5 flex items-center justify-between">
                        <span>P{idx + 1}</span>
                        {pg.status === 'done' && <Check className="w-3 h-3 text-emerald-300" />}
                        {pg.status === 'scanning' && <Loader2 className="w-3 h-3 animate-spin" />}
                        {pg.status === 'error' && <AlertCircle className="w-3 h-3 text-red-300" />}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removePage(pg.id);
                        }}
                        className="absolute top-1 right-1 w-5 h-5 rounded bg-slate-900/70 text-white hover:bg-red-600 flex items-center justify-center"
                        aria-label={`Remove page ${idx + 1}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column: Editable OCR text output */}
          <div className="lg:col-span-6 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">
                {selectedPage
                  ? `Extracted Text — Page ${pages.findIndex((p) => p.id === selectedPage.id) + 1}`
                  : 'Extracted Text'}
              </div>
              {selectedPage && (
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void runOcrOnPages([selectedPage.id])}
                  className="text-xs font-medium text-[#1E3A5F] hover:underline disabled:opacity-50 whitespace-nowrap"
                >
                  Scan This Page
                </button>
              )}
            </div>

            {selectedPage?.status === 'error' && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                {selectedPage.errorMsg}
              </div>
            )}

            <textarea
              value={selectedPage?.text ?? ''}
              onChange={(e) => {
                if (!selectedPage) return;
                const val = e.target.value;
                setPages((prev) =>
                  prev.map((item) => (item.id === selectedPage.id ? { ...item, text: val } : item))
                );
              }}
              placeholder={
                pages.length === 0
                  ? 'Capture or upload textbook pages on the left, then click Scan to extract Tamil & English text here.'
                  : 'Click "Scan" to extract text, then manually correct any characters, fractions, or symbols before inserting.'
              }
              className="flex-1 min-h-[260px] w-full rounded-lg border border-slate-200 p-3 text-sm leading-relaxed text-slate-900 paper-font-serif focus:outline-none focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10 resize-none"
            />

            {/* Insert options */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Insert Into Section</label>
                <select
                  value={targetSectionId}
                  onChange={(e) => setTargetSectionId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
                >
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Marks Each</label>
                <select
                  value={defaultMarks}
                  onChange={(e) => setDefaultMarks(Number(e.target.value))}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
                >
                  {QUICK_MARKS.map((m) => (
                    <option key={m} value={m}>
                      {m} {m === 1 ? 'Mark' : 'Marks'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Import Mode</label>
                <select
                  value={splitMode}
                  onChange={(e) => setSplitMode(e.target.value === 'numbered' ? 'numbered' : 'single')}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
                >
                  <option value="single">All as 1 question</option>
                  <option value="numbered">Split by numbered lines</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 bg-slate-50 shrink-0">
          <div className="text-xs text-slate-500">
            {combinedText
              ? splitMode === 'numbered'
                ? `${parseSplitQuestions(combinedText).length} question(s) ready to insert from ${pages.length} page(s)`
                : `Ready to insert text from ${pages.filter((p) => p.text.trim()).length} page(s)`
              : 'No extracted text yet'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!combinedText.trim()}
              onClick={handleInsert}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 rounded-lg whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Insert Into Paper
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
