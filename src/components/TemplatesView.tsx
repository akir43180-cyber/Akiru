import { useState } from 'react';
import { Plus, Trash2, FilePlus2, LogIn, X } from 'lucide-react';
import { formatShortDate } from '../lib/paperCalc';
import {
  createDefaultHeader,
  createDefaultLayout,
  createEmptySection,
  makeId,
  type PaperSection,
  type PaperTemplate,
  type UserPreferences,
} from '../types/paper';

interface TemplatesViewProps {
  templates: PaperTemplate[];
  preferences: UserPreferences;
  isSignedIn: boolean;
  onSignIn: () => void;
  onUseTemplate: (tpl: PaperTemplate) => void;
  onCreateTemplate: (tpl: PaperTemplate) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
}

export function TemplatesView({
  templates,
  preferences,
  isSignedIn,
  onSignIn,
  onUseTemplate,
  onCreateTemplate,
  onDeleteTemplate,
}: TemplatesViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(
    preferences.defaultOrientation
  );
  const [fontFamily, setFontFamily] = useState<'serif' | 'sans'>(preferences.defaultFontFamily);
  const [sections, setSections] = useState<PaperSection[]>([
    { ...createEmptySection(1), title: 'Part I', instruction: '' },
    { ...createEmptySection(2), title: 'Part II', instruction: '' },
  ]);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const now = Date.now();
      const tpl: PaperTemplate = {
        id: makeId('tpl'),
        ownerId: preferences.ownerId,
        name: name.trim(),
        description: description.trim(),
        header: createDefaultHeader(preferences),
        layout: {
          ...createDefaultLayout(preferences),
          orientation,
          fontFamily,
        },
        sections: sections.filter((s) => s.title.trim()),
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onCreateTemplate(tpl);
      setShowCreate(false);
      setName('');
      setDescription('');
      setSections([createEmptySection(1), createEmptySection(2)]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Templates</h1>
          <p className="text-sm text-slate-600 mt-1">
            Save reusable blank header, font, A4 orientation, and section layouts for recurring examinations.
          </p>
        </div>
        {isSignedIn && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Template
          </button>
        )}
      </div>

      {!isSignedIn ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">Sign in to save reusable templates</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Templates store your institution header, logo, A4 margins, and section structure privately in your account.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in with Google
          </button>
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">No templates saved yet</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Create a blank template here, or click "Save Template" inside the Question Paper Editor to save its layout.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            Create First Template
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{tpl.name}</h3>
                {tpl.description && <p className="text-xs text-slate-600">{tpl.description}</p>}
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 pt-1">
                  <span>{tpl.sections.length} sections</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">A4 {tpl.layout.orientation}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{tpl.layout.fontFamily}</span>
                </div>
                {tpl.sections.length > 0 && (
                  <p className="text-[11px] text-slate-400 truncate pt-1">
                    {tpl.sections.map((s) => s.title).join(' / ')}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <span className="text-[11px] text-slate-400">
                  {formatShortDate(tpl.updatedAtMs)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onDeleteTemplate(tpl.id)}
                    className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Delete template"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-md whitespace-nowrap"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Use Template
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Template Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Create Structure Template</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Template Name</span>
                <input
                  type="text"
                  value={name}
                  maxLength={120}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Monthly Unit Test Pattern"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Description</span>
                <input
                  type="text"
                  value={description}
                  maxLength={300}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short note about this layout"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#1E3A5F]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">Orientation</span>
                  <select
                    value={orientation}
                    onChange={(e) =>
                      setOrientation(e.target.value === 'landscape' ? 'landscape' : 'portrait')
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm"
                  >
                    <option value="portrait">A4 Portrait</option>
                    <option value="landscape">A4 Landscape</option>
                  </select>
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">Font Style</span>
                  <select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value === 'sans' ? 'sans' : 'serif')}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm"
                  >
                    <option value="serif">Serif (Classic)</option>
                    <option value="sans">Sans (Modern)</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Sections</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSections((prev) => [...prev, createEmptySection(prev.length + 1)])
                    }
                    className="text-xs font-medium text-[#1E3A5F] hover:underline"
                  >
                    + Add Section
                  </button>
                </div>
                {sections.map((s, idx) => (
                  <div key={s.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={s.title}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((item) =>
                            item.id === s.id ? { ...item, title: e.target.value } : item
                          )
                        )
                      }
                      placeholder={`Section ${idx + 1} title`}
                      className="flex-1 h-8 px-2.5 rounded border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      disabled={sections.length <= 1}
                      onClick={() => setSections((prev) => prev.filter((item) => item.id !== s.id))}
                      className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!name.trim() || saving}
                onClick={() => void handleSave()}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 rounded-lg"
              >
                {saving ? 'Saving…' : 'Create Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
