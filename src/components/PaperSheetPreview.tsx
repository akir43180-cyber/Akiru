import {
  calculatePaperMarks,
  formatDisplayDate,
  formatMarks,
  getAutoNumberMap,
  resolveQuestionNumber,
} from '../lib/paperCalc';
import { sanitizePaperHtml } from '../lib/sanitizeHtml';
import type { QuestionPaper } from '../types/paper';

interface PaperSheetPreviewProps {
  paper: QuestionPaper;
  zoom?: number;
  printOnly?: boolean;
}

/**
 * Exact A4 Portrait (210mm × 297mm) / Landscape (297mm × 210mm) live WYSIWYG paper preview.
 * Used both on the editing desk and for native vector print output.
 */
export function PaperSheetPreview({
  paper,
  zoom = 1,
  printOnly = false,
}: PaperSheetPreviewProps) {
  const { header, layout } = paper;
  const isLandscape = layout.orientation === 'landscape';
  const widthMm = isLandscape ? 297 : 210;
  const minHeightMm = isLandscape ? 210 : 297;
  const widthPx = widthMm * (96 / 25.4);
  const minHeightPx = minHeightMm * (96 / 25.4);
  const marginPx = layout.marginMm * (96 / 25.4);
  const fontSizePx = layout.fontSize * (96 / 72);

  const calc = calculatePaperMarks(
    paper.sections,
    paper.questions,
    header.manualTotalMarks,
    header.maxMarks
  );
  const autoNumMap = getAutoNumberMap(paper);
  const hasLogo = layout.showLogo && Boolean(header.logoDataUrl);

  const fontClass = layout.fontFamily === 'sans' ? 'paper-font-sans' : 'paper-font-serif';

  const sheetInner = (
    <div
      className={`bg-white text-[#0F172A] ${fontClass} flex flex-col`}
      style={{
        width: `${widthPx}px`,
        minHeight: `${minHeightPx}px`,
        padding: `${marginPx}px`,
        fontSize: `${fontSizePx}px`,
        lineHeight: layout.lineSpacing,
        boxShadow: printOnly ? 'none' : '0 10px 30px -12px rgba(15, 23, 42, 0.22), 0 1px 4px rgba(15, 23, 42, 0.08)',
      }}
    >
      <div
        className="flex-1 flex flex-col"
        style={
          layout.showBorder
            ? { border: '1.5px solid #0F172A', padding: '12px' }
            : undefined
        }
      >
        {/* Institution Header */}
        <div className="pb-2.5 border-b-[1.5px] border-[#0F172A] mb-3">
          <div
            className="flex items-center gap-3.5"
            style={{ justifyContent: hasLogo ? 'space-between' : 'center' }}
          >
            {hasLogo && (
              <div className="w-[60px] h-[60px] shrink-0 flex items-center justify-center">
                <img
                  src={header.logoDataUrl}
                  alt="Institution logo"
                  className="max-w-[60px] max-h-[60px] object-contain"
                />
              </div>
            )}
            <div className="flex-1 text-center min-w-0">
              <div
                className="font-bold text-[#0F172A] leading-snug"
                style={{ fontSize: '1.38em' }}
              >
                {header.schoolName.trim() || 'School / Tuition Centre Name'}
              </div>
              {header.subtitle.trim() && (
                <div className="text-[#334155] mt-0.5 leading-snug" style={{ fontSize: '0.88em' }}>
                  {header.subtitle.trim()}
                </div>
              )}
              {header.examName.trim() && (
                <div
                  className="font-bold text-[#0F172A] mt-1 leading-snug"
                  style={{ fontSize: '1.05em' }}
                >
                  {header.examName.trim()}
                </div>
              )}
            </div>
            {hasLogo && <div className="w-[60px] shrink-0" aria-hidden="true" />}
          </div>

          {/* Exam metadata line */}
          <div
            className="flex flex-wrap justify-between items-end gap-x-4 gap-y-1 mt-2.5 text-[#0F172A]"
            style={{ fontSize: '0.92em' }}
          >
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {header.classStandard.trim() && (
                <span>
                  <strong>Class:</strong> {header.classStandard.trim()}
                </span>
              )}
              {header.subject.trim() && (
                <span>
                  <strong>Subject:</strong> {header.subject.trim()}
                </span>
              )}
              {header.date.trim() && (
                <span>
                  <strong>Date:</strong> {formatDisplayDate(header.date.trim())}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-right">
              {header.duration.trim() && (
                <span>
                  <strong>Time:</strong> {header.duration.trim()}
                </span>
              )}
              <span className="tabular-nums">
                <strong>Max. Marks:</strong> {formatMarks(calc.effectiveTotal)}
              </span>
            </div>
          </div>

          {layout.showStudentFields && (
            <div
              className="flex justify-between gap-5 mt-2.5 pt-2 border-t border-dashed border-[#94A3B8] text-[#1E293B]"
              style={{ fontSize: '0.88em' }}
            >
              <div className="flex-[1.4]">Name: __________________________________</div>
              <div className="flex-[0.8] text-right">Roll No.: ______________</div>
            </div>
          )}

          {layout.showInstructions && header.instructions.trim() && (
            <div
              className="mt-2 px-2.5 py-1.5 bg-[#F8FAFC] border border-[#CBD5E1] text-[#1E293B] whitespace-pre-wrap"
              style={{ fontSize: '0.84em', lineHeight: 1.4 }}
            >
              <strong>Instructions:</strong> {header.instructions.trim()}
            </div>
          )}
        </div>

        {/* Sections & Questions */}
        <div className="flex-1">
          {calc.sections.length === 0 ? (
            <div className="text-center py-12 text-[#94A3B8]" style={{ fontSize: '0.9em' }}>
              Add a section and questions from the editor to preview your A4 paper.
            </div>
          ) : (
            calc.sections.map((secSummary, secIdx) => (
              <div key={secSummary.section.id} className={secIdx === 0 ? 'mt-1' : 'mt-3.5'}>
                <div className="mb-1.5 pb-1 border-b border-[#CBD5E1]">
                  <div className="flex justify-between items-baseline gap-3">
                    <div className="font-bold text-[#0F172A]" style={{ fontSize: '1.02em' }}>
                      {secSummary.section.title || 'Section'}
                    </div>
                    {layout.showSectionMarks && (
                      <div
                        className="font-bold text-[#0F172A] whitespace-nowrap tabular-nums"
                        style={{ fontSize: '0.88em' }}
                      >
                        [{formatMarks(secSummary.totalMarks)}{' '}
                        {secSummary.totalMarks === 1 ? 'Mark' : 'Marks'}]
                      </div>
                    )}
                  </div>
                  {secSummary.section.instruction.trim() && (
                    <div className="italic text-[#334155] mt-0.5" style={{ fontSize: '0.88em' }}>
                      {secSummary.section.instruction.trim()}
                    </div>
                  )}
                </div>

                {secSummary.questions.length === 0 ? (
                  <div className="text-[#94A3B8] italic py-2" style={{ fontSize: '0.86em' }}>
                    No questions added to this section yet.
                  </div>
                ) : (
                  <div
                    className={
                      layout.columns === 2
                        ? 'grid grid-cols-2 gap-x-5 items-start'
                        : 'flex flex-col'
                    }
                  >
                    {secSummary.questions.map((q, qIdx) => {
                      const qLabel = resolveQuestionNumber(
                        q,
                        autoNumMap.get(q.id) ?? qIdx,
                        layout.numberStyle
                      );
                      const optGridClass =
                        q.mcqColumns === 1
                          ? 'grid-cols-1'
                          : q.mcqColumns === 4
                          ? 'grid-cols-4'
                          : 'grid-cols-2';
                      return (
                        <div
                          key={q.id}
                          className="flex items-start gap-2 py-1 pb-2 break-inside-avoid"
                        >
                          <div className="font-semibold min-w-[26px] shrink-0 tabular-nums">
                            {qLabel}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div
                              className="paper-rendered-html"
                              dangerouslySetInnerHTML={{
                                __html:
                                  sanitizePaperHtml(q.html) ||
                                  '<span style="color:#94A3B8;">(Blank question)</span>',
                              }}
                            />
                            {q.type === 'mcq' && (
                              <div className={`grid ${optGridClass} gap-x-3.5 gap-y-1 mt-1.5`}>
                                {q.options.map((opt) => (
                                  <div key={opt.label} className="flex items-start gap-1.5 min-w-0">
                                    <span className="font-semibold shrink-0">({opt.label})</span>
                                    <div
                                      className="paper-rendered-html min-w-0"
                                      dangerouslySetInnerHTML={{
                                        __html: sanitizePaperHtml(opt.html) || '&nbsp;',
                                      }}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                            {q.type === 'descriptive' && q.spaceLines > 0 && (
                              <div className="mt-1.5">
                                {Array.from({ length: q.spaceLines }).map((_, lineIdx) => (
                                  <div
                                    key={lineIdx}
                                    className="h-5 border-b border-dotted border-[#94A3B8]"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                          <div
                            className="font-semibold text-[#0F172A] whitespace-nowrap shrink-0 pl-2 tabular-nums"
                            style={{ fontSize: '0.9em' }}
                          >
                            ({formatMarks(q.marks)})
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div
          className="flex justify-between items-center pt-1.5 mt-6 border-t border-[#CBD5E1] text-[#475569]"
          style={{ fontSize: '0.78em' }}
        >
          <span className="truncate max-w-[75%]">
            {header.examName.trim() || header.subject.trim() || paper.title}
          </span>
          {layout.showPageNumbers && <span className="tabular-nums whitespace-nowrap">A4 · {isLandscape ? 'Landscape' : 'Portrait'}</span>}
        </div>
      </div>
    </div>
  );

  if (printOnly) {
    return sheetInner;
  }

  return (
    <div
      style={{
        width: `${widthPx * zoom}px`,
        minHeight: `${minHeightPx * zoom}px`,
      }}
      className="mx-auto transition-[width] duration-150"
    >
      <div
        style={{
          transform: `scale(${zoom})`,
          transformOrigin: 'top left',
          width: `${widthPx}px`,
        }}
      >
        {sheetInner}
      </div>
    </div>
  );
}
