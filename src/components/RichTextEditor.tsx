import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Superscript,
  Subscript,
  Sigma,
  Divide,
  RemoveFormatting,
} from 'lucide-react';
import { cleanPastedHtml, escapeHtml, sanitizePaperHtml } from '../lib/sanitizeHtml';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  compact?: boolean;
  paperFont?: 'serif' | 'sans';
}

const MATH_SYMBOLS = [
  '±', '×', '÷', '≠', '≈', '≤', '≥', '∞',
  '√', '∛', '∑', '∫', '∏', 'Δ', '∇', '∂',
  'π', 'θ', 'α', 'β', 'γ', 'λ', 'μ', 'ω',
  '°', '′', '″', '∠', '⊥', '∥', '△', '∴',
  '∵', '∈', '∉', '⊂', '∪', '∩', '→', '⇌',
  '½', '⅓', '⅔', '¼', '¾', '⅕', 'Ω', '₹',
];

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Type in English or தமிழ், or paste directly from textbooks / PDFs…',
  minHeight = 76,
  compact = false,
  paperFont = 'serif',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastHtmlRef = useRef<string>(value);
  const [showSymbols, setShowSymbols] = useState(false);
  const [showFraction, setShowFraction] = useState(false);
  const [fracNum, setFracNum] = useState('');
  const [fracDen, setFracDen] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  // Sync external updates (e.g., reopening paper, OCR insertion) without resetting cursor during typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastHtmlRef.current) {
      el.innerHTML = sanitizePaperHtml(value);
      lastHtmlRef.current = value;
    }
  }, [value]);

  // Initial mount content
  useEffect(() => {
    const el = editorRef.current;
    if (el && el.innerHTML !== sanitizePaperHtml(value)) {
      el.innerHTML = sanitizePaperHtml(value);
      lastHtmlRef.current = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    // Treat single empty <br> as empty string for clean placeholder
    const normalized = raw === '<br>' ? '' : sanitizePaperHtml(raw);
    lastHtmlRef.current = normalized;
    onChange(normalized);
  };

  const exec = (cmd: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false);
    emitChange();
  };

  const insertHtmlAtCursor = (htmlSnippet: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const temp = document.createElement('div');
      temp.innerHTML = htmlSnippet;
      const frag = document.createDocumentFragment();
      let lastNode: Node | null = null;
      while (temp.firstChild) {
        lastNode = frag.appendChild(temp.firstChild);
      }
      range.insertNode(frag);
      if (lastNode) {
        range.setStartAfter(lastNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } else {
      el.innerHTML = el.innerHTML + htmlSnippet;
    }
    emitChange();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const clipboard = e.clipboardData;
    const html = clipboard.getData('text/html');
    const plain = clipboard.getData('text/plain');
    // Preserve exact Tamil Unicode, math symbols, fractions, superscripts, subscripts
    const cleaned = cleanPastedHtml(html, plain);
    insertHtmlAtCursor(cleaned);
  };

  const handleInsertFraction = () => {
    if (!fracNum.trim() && !fracDen.trim()) return;
    const snippet = `<span class="math-frac" contenteditable="false"><span class="frac-num">${escapeHtml(
      fracNum.trim() || '1'
    )}</span><span class="frac-den">${escapeHtml(fracDen.trim() || '2')}</span></span>&nbsp;`;
    insertHtmlAtCursor(snippet);
    setFracNum('');
    setFracDen('');
    setShowFraction(false);
  };

  return (
    <div
      className={`rounded-lg border transition-colors bg-white ${
        isFocused ? 'border-[#1E3A5F] ring-2 ring-[#1E3A5F]/10' : 'border-slate-200'
      }`}
    >
      {/* Formatting toolbar */}
      <div className="flex items-center flex-wrap gap-0.5 px-1.5 py-1 border-b border-slate-100 bg-slate-50/80 rounded-t-lg">
        <ToolbarBtn title="Bold" onClick={() => exec('bold')}>
          <Bold className="w-3.5 h-3.5" />
        </ToolbarBtn>
        <ToolbarBtn title="Italic" onClick={() => exec('italic')}>
          <Italic className="w-3.5 h-3.5" />
        </ToolbarBtn>
        <ToolbarBtn title="Underline" onClick={() => exec('underline')}>
          <Underline className="w-3.5 h-3.5" />
        </ToolbarBtn>
        <span className="w-px h-4 bg-slate-200 mx-1" aria-hidden="true" />
        <ToolbarBtn title="Superscript (x²)" onClick={() => exec('superscript')}>
          <Superscript className="w-3.5 h-3.5" />
        </ToolbarBtn>
        <ToolbarBtn title="Subscript (H₂O)" onClick={() => exec('subscript')}>
          <Subscript className="w-3.5 h-3.5" />
        </ToolbarBtn>
        <span className="w-px h-4 bg-slate-200 mx-1" aria-hidden="true" />
        <ToolbarBtn
          title="Insert Stacked Fraction"
          active={showFraction}
          onClick={() => {
            setShowFraction((v) => !v);
            setShowSymbols(false);
          }}
        >
          <Divide className="w-3.5 h-3.5" />
          {!compact && <span className="ml-1 text-[11px] font-medium">Frac</span>}
        </ToolbarBtn>
        <ToolbarBtn
          title="Insert Math / Science Symbol"
          active={showSymbols}
          onClick={() => {
            setShowSymbols((v) => !v);
            setShowFraction(false);
          }}
        >
          <Sigma className="w-3.5 h-3.5" />
          {!compact && <span className="ml-1 text-[11px] font-medium">Symbols</span>}
        </ToolbarBtn>
        <ToolbarBtn title="Clear Formatting" onClick={() => exec('removeFormat')}>
          <RemoveFormatting className="w-3.5 h-3.5" />
        </ToolbarBtn>
      </div>

      {/* Inline stacked fraction builder */}
      {showFraction && (
        <div className="flex items-center gap-2 px-2.5 py-2 border-b border-slate-100 bg-slate-50 text-xs">
          <span className="text-slate-600 font-medium whitespace-nowrap">Fraction:</span>
          <input
            type="text"
            value={fracNum}
            onChange={(e) => setFracNum(e.target.value)}
            placeholder="Numerator"
            className="w-24 px-2 py-1 border border-slate-200 rounded bg-white text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
          />
          <span className="text-slate-400">/</span>
          <input
            type="text"
            value={fracDen}
            onChange={(e) => setFracDen(e.target.value)}
            placeholder="Denominator"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleInsertFraction();
              }
            }}
            className="w-24 px-2 py-1 border border-slate-200 rounded bg-white text-slate-900 focus:outline-none focus:border-[#1E3A5F]"
          />
          <button
            type="button"
            onClick={handleInsertFraction}
            className="px-2.5 py-1 bg-[#1E3A5F] text-white rounded font-medium hover:bg-[#162C49] whitespace-nowrap"
          >
            Insert
          </button>
        </div>
      )}

      {/* Math symbol picker */}
      {showSymbols && (
        <div className="grid grid-cols-8 sm:grid-cols-10 gap-1 p-2 border-b border-slate-100 bg-slate-50">
          {MATH_SYMBOLS.map((sym) => (
            <button
              key={sym}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertHtmlAtCursor(escapeHtml(sym));
              }}
              className="h-7 rounded border border-slate-200 bg-white text-sm text-slate-900 hover:bg-[#1E3A5F] hover:text-white hover:border-[#1E3A5F] transition-colors"
              title={`Insert ${sym}`}
            >
              {sym}
            </button>
          ))}
        </div>
      )}

      {/* Editable content area */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={emitChange}
        onPaste={handlePaste}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          emitChange();
        }}
        style={{ minHeight: `${minHeight}px` }}
        className={`rich-editor-content px-3 py-2 text-[14px] leading-relaxed text-slate-900 ${
          paperFont === 'serif' ? 'paper-font-serif' : 'paper-font-sans'
        }`}
      />
    </div>
  );
}

function ToolbarBtn({
  children,
  onClick,
  title,
  active = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded text-slate-700 transition-colors ${
        active
          ? 'bg-[#1E3A5F] text-white'
          : 'hover:bg-slate-200/70 hover:text-slate-900'
      }`}
    >
      {children}
    </button>
  );
}
