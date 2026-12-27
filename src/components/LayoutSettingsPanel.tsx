import type { NumberStyle, PaperLayout } from '../types/paper';

interface LayoutSettingsPanelProps {
  layout: PaperLayout;
  onChange: (next: PaperLayout) => void;
}

export function LayoutSettingsPanel({ layout, onChange }: LayoutSettingsPanelProps) {
  const update = <K extends keyof PaperLayout>(key: K, value: PaperLayout[K]) => {
    onChange({ ...layout, [key]: value });
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Page setup */}
      <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-3.5">
        <h3 className="text-sm font-semibold text-slate-900">A4 Page & Columns</h3>

        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Orientation</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            {(['portrait', 'landscape'] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => update('orientation', o)}
                className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  layout.orientation === o
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                A4 {o}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Question Columns</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            {([1, 2] as const).map((cols) => (
              <button
                key={cols}
                type="button"
                onClick={() => update('columns', cols)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  layout.columns === cols
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cols === 1 ? 'Single Column' : 'Two Columns'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-slate-600">Page Margins</span>
            <span className="font-mono tabular-nums text-slate-900">{layout.marginMm} mm</span>
          </div>
          <input
            type="range"
            min={8}
            max={25}
            step={1}
            value={layout.marginMm}
            onChange={(e) => update('marginMm', Number(e.target.value))}
            className="w-full accent-[#1E3A5F]"
          />
        </div>
      </div>

      {/* Typography */}
      <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-3.5">
        <h3 className="text-sm font-semibold text-slate-900">Typography (Tamil & English)</h3>

        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Print Font Style</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => update('fontFamily', 'serif')}
              className={`py-1.5 text-xs font-medium rounded-md paper-font-serif transition-colors ${
                layout.fontFamily === 'serif'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Serif (Classic)
            </button>
            <button
              type="button"
              onClick={() => update('fontFamily', 'sans')}
              className={`py-1.5 text-xs font-medium rounded-md paper-font-sans transition-colors ${
                layout.fontFamily === 'sans'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sans (Modern)
            </button>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-slate-600">Font Size</span>
            <span className="font-mono tabular-nums text-slate-900">{layout.fontSize} pt</span>
          </div>
          <input
            type="range"
            min={9}
            max={16}
            step={0.5}
            value={layout.fontSize}
            onChange={(e) => update('fontSize', Number(e.target.value))}
            className="w-full accent-[#1E3A5F]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-slate-600">Line Spacing</span>
            <span className="font-mono tabular-nums text-slate-900">{layout.lineSpacing.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={1.15}
            max={2.2}
            step={0.05}
            value={layout.lineSpacing}
            onChange={(e) => update('lineSpacing', Number(e.target.value))}
            className="w-full accent-[#1E3A5F]"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Auto Numbering Style</span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'numeric', label: '1.' },
                { id: 'qprefix', label: 'Q1.' },
                { id: 'paren', label: '(1)' },
              ] as { id: NumberStyle; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update('numberStyle', opt.id)}
                className={`py-1.5 text-xs font-medium rounded-md font-mono transition-colors ${
                  layout.numberStyle === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Display Toggles */}
      <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2.5">
        <h3 className="text-sm font-semibold text-slate-900 mb-1">Elements & PDF Options</h3>
        <ToggleRow
          label="Outer page border"
          checked={layout.showBorder}
          onChange={(v) => update('showBorder', v)}
        />
        <ToggleRow
          label="Show institution logo"
          checked={layout.showLogo}
          onChange={(v) => update('showLogo', v)}
        />
        <ToggleRow
          label="Show Name & Roll No. line"
          checked={layout.showStudentFields}
          onChange={(v) => update('showStudentFields', v)}
        />
        <ToggleRow
          label="Show general instructions"
          checked={layout.showInstructions}
          onChange={(v) => update('showInstructions', v)}
        />
        <ToggleRow
          label="Show section-wise marks"
          checked={layout.showSectionMarks}
          onChange={(v) => update('showSectionMarks', v)}
        />
        <ToggleRow
          label="Compact header on pages 2+"
          checked={layout.showHeaderOnAllPages}
          onChange={(v) => update('showHeaderOnAllPages', v)}
        />
        <ToggleRow
          label="Page numbers in PDF footer"
          checked={layout.showPageNumbers}
          onChange={(v) => update('showPageNumbers', v)}
        />
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between py-1 cursor-pointer select-none">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 rounded border-slate-300 text-[#1E3A5F] focus:ring-[#1E3A5F]"
      />
    </label>
  );
}
