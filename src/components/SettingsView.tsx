import { useEffect, useRef, useState } from 'react';
import { Upload, Trash2, Check, Loader2, LogIn } from 'lucide-react';
import { resizeLogoFile } from '../lib/imageUtils';
import type { UserPreferences } from '../types/paper';

interface SettingsViewProps {
  preferences: UserPreferences;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSave: (next: UserPreferences) => Promise<void>;
}

export function SettingsView({ preferences, isSignedIn, onSignIn, onSave }: SettingsViewProps) {
  const [draft, setDraft] = useState<UserPreferences>(preferences);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(preferences);
  }, [preferences]);

  const update = <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handleLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeLogoFile(file);
      update('defaultLogoDataUrl', dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed.');
    }
    e.target.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure your default school or tuition centre header, logo, and A4 PDF preferences.
        </p>
      </div>

      {!isSignedIn && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Sign in with Google to save your institution logo and default paper settings permanently.
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in with Google
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Default Institution Header</h2>

        <div className="flex flex-wrap items-center gap-4">
          <div className="w-16 h-16 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
            {draft.defaultLogoDataUrl ? (
              <img
                src={draft.defaultLogoDataUrl}
                alt="Default logo"
                className="max-w-full max-h-full object-contain p-1"
              />
            ) : (
              <span className="text-[11px] text-slate-400">No Logo</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {draft.defaultLogoDataUrl ? 'Replace Logo' : 'Upload Logo'}
            </button>
            {draft.defaultLogoDataUrl && (
              <button
                type="button"
                onClick={() => update('defaultLogoDataUrl', '')}
                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                title="Remove logo"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => void handleLogo(e)}
            />
          </div>
        </div>

        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            School / Tuition Centre Name
          </span>
          <input
            type="text"
            value={draft.defaultSchoolName}
            maxLength={200}
            onChange={(e) => update('defaultSchoolName', e.target.value)}
            placeholder="Used automatically on new question papers"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Address / Subtitle</span>
            <input
              type="text"
              value={draft.defaultSubtitle}
              maxLength={200}
              onChange={(e) => update('defaultSubtitle', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Default Duration</span>
            <input
              type="text"
              value={draft.defaultDuration}
              maxLength={60}
              onChange={(e) => update('defaultDuration', e.target.value)}
              placeholder="e.g., 3 Hours"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
            />
          </label>
        </div>

        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            Default General Instructions
          </span>
          <textarea
            rows={3}
            value={draft.defaultInstructions}
            maxLength={1200}
            onChange={(e) => update('defaultInstructions', e.target.value)}
            className="w-full p-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
          />
        </label>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Default A4 Export Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Orientation</span>
            <select
              value={draft.defaultOrientation}
              onChange={(e) =>
                update(
                  'defaultOrientation',
                  e.target.value === 'landscape' ? 'landscape' : 'portrait'
                )
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm"
            >
              <option value="portrait">A4 Portrait</option>
              <option value="landscape">A4 Landscape</option>
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Print Font Family (English & தமிழ்)
            </span>
            <select
              value={draft.defaultFontFamily}
              onChange={(e) =>
                update('defaultFontFamily', e.target.value === 'sans' ? 'sans' : 'serif')
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm"
            >
              <option value="serif">Serif (Source Serif 4 + Noto Serif Tamil)</option>
              <option value="sans">Sans (Plus Jakarta Sans + Noto Sans Tamil)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Font Size ({draft.defaultFontSize} pt)
            </span>
            <input
              type="range"
              min={9}
              max={16}
              step={0.5}
              value={draft.defaultFontSize}
              onChange={(e) => update('defaultFontSize', Number(e.target.value))}
              className="w-full accent-[#1E3A5F]"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Line Spacing ({draft.defaultLineSpacing.toFixed(2)}×)
            </span>
            <input
              type="range"
              min={1.15}
              max={2.2}
              step={0.05}
              value={draft.defaultLineSpacing}
              onChange={(e) => update('defaultLineSpacing', Number(e.target.value))}
              className="w-full accent-[#1E3A5F]"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Margins ({draft.defaultMarginMm} mm)
            </span>
            <input
              type="range"
              min={8}
              max={25}
              step={1}
              value={draft.defaultMarginMm}
              onChange={(e) => update('defaultMarginMm', Number(e.target.value))}
              className="w-full accent-[#1E3A5F]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.defaultShowBorder}
              onChange={(e) => update('defaultShowBorder', e.target.checked)}
              className="rounded border-slate-300 text-[#1E3A5F]"
            />
            Page border
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.defaultShowHeaderOnAllPages}
              onChange={(e) => update('defaultShowHeaderOnAllPages', e.target.checked)}
              className="rounded border-slate-300 text-[#1E3A5F]"
            />
            Repeat header on pages 2+
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.defaultShowPageNumbers}
              onChange={(e) => update('defaultShowPageNumbers', e.target.checked)}
              className="rounded border-slate-300 text-[#1E3A5F]"
            />
            Show page numbers
          </label>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={!isSignedIn || saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 rounded-lg"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : saved ? (
            <Check className="w-4 h-4" />
          ) : null}
          {saved ? 'Preferences Saved' : 'Save Settings'}
        </button>
      </div>
    </div>
  );
}
