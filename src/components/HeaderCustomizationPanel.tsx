import { useRef, useState } from 'react';
import { Upload, Trash2, AlertTriangle, Check } from 'lucide-react';
import { resizeLogoFile } from '../lib/imageUtils';
import { formatMarks } from '../lib/paperCalc';
import type { PaperHeader } from '../types/paper';

interface HeaderCustomizationPanelProps {
  header: PaperHeader;
  calculatedTotal: number;
  onChange: (next: PaperHeader) => void;
  onSaveAsDefault?: () => Promise<void>;
}

export function HeaderCustomizationPanel({
  header,
  calculatedTotal,
  onChange,
  onSaveAsDefault,
}: HeaderCustomizationPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [savingDefault, setSavingDefault] = useState(false);
  const [savedDefaultMsg, setSavedDefaultMsg] = useState(false);

  const update = <K extends keyof PaperHeader>(key: K, value: PaperHeader[K]) => {
    onChange({ ...header, [key]: value });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    try {
      const dataUrl = await resizeLogoFile(file);
      update('logoDataUrl', dataUrl);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Logo upload failed.');
    }
    e.target.value = '';
  };

  const hasMismatch =
    header.manualTotalMarks && Math.abs(header.maxMarks - calculatedTotal) > 0.001;

  return (
    <div className="space-y-4 pb-6">
      {/* Institution Logo */}
      <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Institution Logo</h3>
            <p className="text-xs text-slate-500">Aligned at the top-left of your question paper</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {header.logoDataUrl ? 'Change' : 'Upload Logo'}
            </button>
            {header.logoDataUrl && (
              <button
                type="button"
                onClick={() => update('logoDataUrl', '')}
                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                title="Remove logo"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => void handleLogoUpload(e)}
          />
        </div>

        {header.logoDataUrl && (
          <div className="flex items-center gap-3 p-2 bg-slate-50 rounded-lg border border-slate-100">
            <img
              src={header.logoDataUrl}
              alt="Uploaded institution logo"
              className="w-12 h-12 object-contain bg-white rounded border border-slate-200 p-1"
            />
            <span className="text-xs text-slate-600">
              Automatically resized and embedded for crisp A4 PDF headers.
            </span>
          </div>
        )}
        {logoError && <p className="text-xs text-red-600">{logoError}</p>}
      </div>

      {/* Institution & Exam Details */}
      <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Header Details</h3>

        <Field label="School / Tuition Centre Name">
          <input
            type="text"
            value={header.schoolName}
            maxLength={200}
            onChange={(e) => update('schoolName', e.target.value)}
            placeholder="e.g., Sri Saraswathi Matriculation School"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
          />
        </Field>

        <Field label="Address / Subtitle (Optional)">
          <input
            type="text"
            value={header.subtitle}
            maxLength={200}
            onChange={(e) => update('subtitle', e.target.value)}
            placeholder="e.g., Chennai - 600001"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
          />
        </Field>

        <Field label="Examination Name">
          <input
            type="text"
            value={header.examName}
            maxLength={160}
            onChange={(e) => update('examName', e.target.value)}
            placeholder="e.g., Half-Yearly Examination / காலாண்டுத் தேர்வு"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Class & Standard">
            <input
              type="text"
              value={header.classStandard}
              maxLength={80}
              onChange={(e) => update('classStandard', e.target.value)}
              placeholder="e.g., X Standard"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
            />
          </Field>
          <Field label="Subject">
            <input
              type="text"
              value={header.subject}
              maxLength={120}
              onChange={(e) => update('subject', e.target.value)}
              placeholder="e.g., Mathematics / தமிழ்"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Date">
            <input
              type="date"
              value={header.date}
              onChange={(e) => update('date', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
            />
          </Field>
          <Field label="Time Duration">
            <input
              type="text"
              value={header.duration}
              maxLength={60}
              onChange={(e) => update('duration', e.target.value)}
              placeholder="e.g., 2½ Hours"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
            />
          </Field>
        </div>

        <Field label="General Instructions">
          <textarea
            value={header.instructions}
            maxLength={1200}
            rows={3}
            onChange={(e) => update('instructions', e.target.value)}
            placeholder="Write exam instructions in English or Tamil…"
            className="w-full p-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1E3A5F] resize-y"
          />
        </Field>
      </div>

      {/* Total Marks */}
      <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Maximum Marks</h3>
            <p className="text-xs text-slate-500 tabular-nums">
              Calculated from questions: {formatMarks(calculatedTotal)}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={header.manualTotalMarks}
              onChange={(e) =>
                onChange({
                  ...header,
                  manualTotalMarks: e.target.checked,
                  maxMarks: e.target.checked ? header.maxMarks || calculatedTotal : calculatedTotal,
                })
              }
              className="rounded border-slate-300 text-[#1E3A5F] focus:ring-[#1E3A5F]"
            />
            Edit manually
          </label>
        </div>

        {header.manualTotalMarks && (
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={0}
              max={10000}
              step="0.5"
              value={header.maxMarks}
              onChange={(e) => update('maxMarks', Math.max(0, Number(e.target.value) || 0))}
              className="w-32 h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
            />
            <button
              type="button"
              onClick={() => update('maxMarks', calculatedTotal)}
              className="text-xs font-medium text-[#1E3A5F] hover:underline whitespace-nowrap"
            >
              Match calculated ({formatMarks(calculatedTotal)})
            </button>
          </div>
        )}

        {hasMismatch && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="tabular-nums">
              Manual total ({formatMarks(header.maxMarks)}) differs from the sum of questions ({formatMarks(calculatedTotal)}). Useful when offering internal choice ("Answer any 5").
            </span>
          </div>
        )}
      </div>

      {onSaveAsDefault && (
        <button
          type="button"
          disabled={savingDefault}
          onClick={async () => {
            setSavingDefault(true);
            try {
              await onSaveAsDefault();
              setSavedDefaultMsg(true);
              setTimeout(() => setSavedDefaultMsg(false), 2500);
            } finally {
              setSavingDefault(false);
            }
          }}
          className="w-full py-2 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5"
        >
          {savedDefaultMsg ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              Saved as default institution header
            </>
          ) : savingDefault ? (
            'Saving defaults…'
          ) : (
            'Save School Name & Logo as Default'
          )}
        </button>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
