import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  calculatePaperMarks,
  formatDisplayDate,
  formatMarks,
  getAutoNumberMap,
  resolveQuestionNumber,
} from './paperCalc';
import { sanitizePaperHtml } from './sanitizeHtml';
import type { PaperSection, QuestionItem, QuestionPaper } from '../types/paper';

// 1mm = 3.7795275591px at 96 CSS DPI
const MM_TO_PX = 96 / 25.4;

function getPageDimensionsMm(orientation: 'portrait' | 'landscape') {
  return orientation === 'landscape'
    ? { widthMm: 297, heightMm: 210 }
    : { widthMm: 210, heightMm: 297 };
}

function getFontStack(family: 'serif' | 'sans'): string {
  if (family === 'sans') {
    return '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif';
  }
  return '"Source Serif 4", "Noto Serif Tamil", Georgia, serif';
}

function escapeText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildFullHeaderHtml(paper: QuestionPaper, effectiveTotal: number): string {
  const { header, layout } = paper;
  const hasLogo = layout.showLogo && Boolean(header.logoDataUrl);
  const metaLeft: string[] = [];
  if (header.classStandard.trim()) metaLeft.push(`<strong>Class:</strong> ${escapeText(header.classStandard.trim())}`);
  if (header.subject.trim()) metaLeft.push(`<strong>Subject:</strong> ${escapeText(header.subject.trim())}`);
  if (header.date.trim()) metaLeft.push(`<strong>Date:</strong> ${escapeText(formatDisplayDate(header.date.trim()))}`);

  const metaRight: string[] = [];
  if (header.duration.trim()) metaRight.push(`<strong>Time:</strong> ${escapeText(header.duration.trim())}`);
  metaRight.push(`<strong>Max. Marks:</strong> ${formatMarks(effectiveTotal)}`);

  return `
    <div style="padding-bottom: 10px; border-bottom: 1.5px solid #0F172A; margin-bottom: 12px;">
      <div style="display: flex; align-items: center; justify-content: ${hasLogo ? 'space-between' : 'center'}; gap: 14px;">
        ${
          hasLogo
            ? `<div style="width: 60px; height: 60px; flex-shrink: 0; display: flex; align-items: center; justify-content: center;">
                <img src="${header.logoDataUrl}" alt="Logo" style="max-width: 60px; max-height: 60px; object-fit: contain;" />
              </div>`
            : ''
        }
        <div style="flex: 1; text-align: center;">
          ${
            header.schoolName.trim()
              ? `<div style="font-size: 1.38em; font-weight: 700; color: #0F172A; line-height: 1.25; letter-spacing: 0.01em;">${escapeText(header.schoolName.trim())}</div>`
              : ''
          }
          ${
            header.subtitle.trim()
              ? `<div style="font-size: 0.88em; color: #334155; margin-top: 2px; line-height: 1.3;">${escapeText(header.subtitle.trim())}</div>`
              : ''
          }
          ${
            header.examName.trim()
              ? `<div style="font-size: 1.05em; font-weight: 700; color: #0F172A; margin-top: 5px; line-height: 1.3;">${escapeText(header.examName.trim())}</div>`
              : ''
          }
        </div>
        ${hasLogo ? `<div style="width: 60px; height: 1px; flex-shrink: 0;"></div>` : ''}
      </div>

      <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-top: 10px; font-size: 0.92em; color: #0F172A; flex-wrap: wrap;">
        <div style="display: flex; gap: 16px; flex-wrap: wrap;">${metaLeft.join('')}</div>
        <div style="display: flex; gap: 16px; flex-wrap: wrap; text-align: right;">${metaRight.join('')}</div>
      </div>

      ${
        layout.showStudentFields
          ? `<div style="display: flex; justify-content: space-between; gap: 20px; margin-top: 10px; padding-top: 8px; border-top: 1px dashed #94A3B8; font-size: 0.88em; color: #1E293B;">
              <div style="flex: 1.4;">Name: ____________________________________</div>
              <div style="flex: 0.8; text-align: right;">Roll No.: ________________</div>
            </div>`
          : ''
      }

      ${
        layout.showInstructions && header.instructions.trim()
          ? `<div style="margin-top: 8px; padding: 6px 10px; background: #F8FAFC; border: 1px solid #CBD5E1; font-size: 0.84em; color: #1E293B; line-height: 1.4;">
              <strong>Instructions:</strong> ${escapeText(header.instructions.trim()).replace(/\n/g, '<br/>')}
            </div>`
          : ''
      }
    </div>
  `;
}

function buildCompactHeaderHtml(paper: QuestionPaper, effectiveTotal: number): string {
  const { header, layout } = paper;
  const hasLogo = layout.showLogo && Boolean(header.logoDataUrl);
  const titleParts = [header.schoolName.trim(), header.examName.trim(), header.subject.trim()].filter(Boolean);
  return `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 6px; border-bottom: 1px solid #475569; margin-bottom: 10px; font-size: 0.82em; color: #334155;">
      <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
        ${hasLogo ? `<img src="${header.logoDataUrl}" alt="Logo" style="width: 22px; height: 22px; object-fit: contain;" />` : ''}
        <span style="font-weight: 600; color: #0F172A;">${escapeText(titleParts.join(' · ') || paper.title)}</span>
      </div>
      <div style="white-space: nowrap;">
        ${header.classStandard.trim() ? `${escapeText(header.classStandard.trim())} · ` : ''}Max. Marks: ${formatMarks(effectiveTotal)}
      </div>
    </div>
  `;
}

function buildSectionHeadingHtml(
  section: PaperSection,
  sectionMarks: number,
  showSectionMarks: boolean,
  isFirst: boolean
): string {
  return `
    <div style="margin-top: ${isFirst ? '4px' : '14px'}; margin-bottom: 7px; padding-bottom: 4px; border-bottom: 1px solid #CBD5E1;">
      <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 12px;">
        <div style="font-size: 1.02em; font-weight: 700; color: #0F172A; line-height: 1.35;">${escapeText(section.title || 'Section')}</div>
        ${
          showSectionMarks
            ? `<div style="font-size: 0.88em; font-weight: 700; color: #0F172A; white-space: nowrap; font-variant-numeric: tabular-nums;">[${formatMarks(sectionMarks)} ${sectionMarks === 1 ? 'Mark' : 'Marks'}]</div>`
            : ''
        }
      </div>
      ${
        section.instruction.trim()
          ? `<div style="font-size: 0.88em; font-style: italic; color: #334155; margin-top: 2px; line-height: 1.35;">${escapeText(section.instruction.trim())}</div>`
          : ''
      }
    </div>
  `;
}

function buildQuestionHtml(
  q: QuestionItem,
  qNumLabel: string
): string {
  const safeBody = sanitizePaperHtml(q.html) || '<span style="color:#94A3B8;">(Blank question)</span>';
  const gridCols =
    q.mcqColumns === 1
      ? 'repeat(1, minmax(0, 1fr))'
      : q.mcqColumns === 4
      ? 'repeat(4, minmax(0, 1fr))'
      : 'repeat(2, minmax(0, 1fr))';

  const mcqHtml =
    q.type === 'mcq'
      ? `<div style="display: grid; grid-template-columns: ${gridCols}; gap: 4px 14px; margin-top: 5px;">
          ${q.options
            .map(
              (opt) => `
              <div style="display: flex; align-items: flex-start; gap: 5px; line-height: 1.4;">
                <span style="font-weight: 600; flex-shrink: 0;">(${opt.label})</span>
                <div class="paper-rendered-html" style="min-width: 0; overflow-wrap: anywhere;">${sanitizePaperHtml(opt.html) || '&nbsp;'}</div>
              </div>`
            )
            .join('')}
        </div>`
      : '';

  const linesHtml =
    q.type === 'descriptive' && q.spaceLines > 0
      ? `<div style="margin-top: 6px;">
          ${Array.from({ length: q.spaceLines })
            .map(() => `<div style="height: 20px; border-bottom: 1px dotted #94A3B8;"></div>`)
            .join('')}
        </div>`
      : '';

  return `
    <div style="display: flex; align-items: flex-start; gap: 8px; padding: 4px 0 7px 0; color: #0F172A;">
      <div style="font-weight: 600; min-width: 26px; flex-shrink: 0; font-variant-numeric: tabular-nums;">${escapeText(qNumLabel)}</div>
      <div style="flex: 1; min-width: 0;">
        <div class="paper-rendered-html" style="overflow-wrap: anywhere;">${safeBody}</div>
        ${mcqHtml}
        ${linesHtml}
      </div>
      <div style="font-weight: 600; font-size: 0.9em; color: #0F172A; white-space: nowrap; flex-shrink: 0; padding-left: 8px; font-variant-numeric: tabular-nums;">(${formatMarks(q.marks)})</div>
    </div>
  `;
}

function buildFooterHtml(paper: QuestionPaper, pageIndex: number, totalPages: number): string {
  const leftText = paper.header.examName.trim() || paper.header.subject.trim() || paper.title;
  return `
    <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 6px; border-top: 1px solid #CBD5E1; font-size: 0.78em; color: #475569; width: 100%;">
      <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 72%;">${escapeText(leftText)}</div>
      ${
        paper.layout.showPageNumbers
          ? `<div style="white-space: nowrap; font-variant-numeric: tabular-nums;">Page ${pageIndex} of ${totalPages}</div>`
          : '<div></div>'
      }
    </div>
  `;
}

interface MeasurableBlock {
  kind: 'section' | 'question-row';
  html: string;
  sectionId: string;
  heightPx: number;
}

/**
 * Generates and downloads a print-ready A4 Portrait or Landscape PDF file
 * with native browser Tamil HarfBuzz shaping (via bundled same-origin fonts)
 * and smart block-level pagination (no cut questions, no blank pages).
 */
export async function exportPaperToPdf(
  paper: QuestionPaper,
  onProgress?: (label: string) => void
): Promise<void> {
  onProgress?.('Preparing Unicode fonts…');
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const { widthMm, heightMm } = getPageDimensionsMm(paper.layout.orientation);
  const pageWidthPx = Math.round(widthMm * MM_TO_PX);
  const pageHeightPx = Math.round(heightMm * MM_TO_PX);
  const marginPx = Math.round(paper.layout.marginMm * MM_TO_PX);
  const borderPadPx = paper.layout.showBorder ? 12 : 0;
  const contentWidthPx = pageWidthPx - (marginPx + borderPadPx) * 2;
  const contentHeightPx = pageHeightPx - (marginPx + borderPadPx) * 2;
  const fontStack = getFontStack(paper.layout.fontFamily);
  const fontSizePx = paper.layout.fontSize * (96 / 72);

  const calc = calculatePaperMarks(
    paper.sections,
    paper.questions,
    paper.header.manualTotalMarks,
    paper.header.maxMarks
  );
  const autoNumMap = getAutoNumberMap(paper);

  // Offscreen host for exact DOM height measurement & capture
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-16000px';
  host.style.top = '0';
  host.style.width = `${pageWidthPx}px`;
  host.style.background = '#FFFFFF';
  host.style.zIndex = '-9999';
  host.style.pointerEvents = 'none';
  document.body.appendChild(host);

  try {
    // 1. Measure header and footer heights
    const measureBox = document.createElement('div');
    measureBox.style.width = `${contentWidthPx}px`;
    measureBox.style.fontFamily = fontStack;
    measureBox.style.fontSize = `${fontSizePx}px`;
    measureBox.style.lineHeight = String(paper.layout.lineSpacing);
    measureBox.style.color = '#0F172A';
    measureBox.style.background = '#FFFFFF';
    host.appendChild(measureBox);

    measureBox.innerHTML = buildFullHeaderHtml(paper, calc.effectiveTotal);
    const fullHeaderH = measureBox.getBoundingClientRect().height;

    measureBox.innerHTML = buildCompactHeaderHtml(paper, calc.effectiveTotal);
    const compactHeaderH = paper.layout.showHeaderOnAllPages
      ? measureBox.getBoundingClientRect().height
      : 0;

    measureBox.innerHTML = buildFooterHtml(paper, 1, 1);
    const footerH = paper.layout.showPageNumbers
      ? measureBox.getBoundingClientRect().height + 10
      : 6;

    // 2. Build measurable blocks (section heading + single or 2-column question rows)
    const blocks: MeasurableBlock[] = [];
    calc.sections.forEach((secSummary, secIdx) => {
      const secHtml = buildSectionHeadingHtml(
        secSummary.section,
        secSummary.totalMarks,
        paper.layout.showSectionMarks,
        secIdx === 0
      );
      measureBox.innerHTML = secHtml;
      blocks.push({
        kind: 'section',
        sectionId: secSummary.section.id,
        html: secHtml,
        heightPx: Math.ceil(measureBox.getBoundingClientRect().height),
      });

      const qs = secSummary.questions;
      if (paper.layout.columns === 2) {
        for (let i = 0; i < qs.length; i += 2) {
          const left = qs[i];
          const right = qs[i + 1];
          const leftHtml = buildQuestionHtml(
            left,
            resolveQuestionNumber(left, autoNumMap.get(left.id) ?? i, paper.layout.numberStyle)
          );
          const rightHtml = right
            ? buildQuestionHtml(
                right,
                resolveQuestionNumber(
                  right,
                  autoNumMap.get(right.id) ?? i + 1,
                  paper.layout.numberStyle
                )
              )
            : '<div></div>';
          const rowHtml = `
            <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; align-items: start;">
              <div>${leftHtml}</div>
              <div>${rightHtml}</div>
            </div>
          `;
          measureBox.innerHTML = rowHtml;
          blocks.push({
            kind: 'question-row',
            sectionId: secSummary.section.id,
            html: rowHtml,
            heightPx: Math.ceil(measureBox.getBoundingClientRect().height),
          });
        }
      } else {
        for (let i = 0; i < qs.length; i += 1) {
          const q = qs[i];
          const qHtml = buildQuestionHtml(
            q,
            resolveQuestionNumber(q, autoNumMap.get(q.id) ?? i, paper.layout.numberStyle)
          );
          measureBox.innerHTML = qHtml;
          blocks.push({
            kind: 'question-row',
            sectionId: secSummary.section.id,
            html: qHtml,
            heightPx: Math.ceil(measureBox.getBoundingClientRect().height),
          });
        }
      }
    });

    // 3. Smart pagination: never orphan section heading, never split question, zero blank pages
    const pages: MeasurableBlock[][] = [[]];
    let currentY = 0;

    const getAvailableBodyHeight = (pageIdx: number) => {
      const headerH = pageIdx === 0 ? fullHeaderH : compactHeaderH;
      return Math.max(120, contentHeightPx - headerH - footerH - 4);
    };

    for (let i = 0; i < blocks.length; i += 1) {
      const blk = blocks[i];
      const nextBlk = blocks[i + 1];
      const pageIdx = pages.length - 1;
      const available = getAvailableBodyHeight(pageIdx);
      const neededHeight =
        blk.kind === 'section' && nextBlk && nextBlk.sectionId === blk.sectionId
          ? blk.heightPx + nextBlk.heightPx
          : blk.heightPx;

      if (pages[pageIdx].length > 0 && currentY + neededHeight > available) {
        pages.push([]);
        currentY = 0;
      }

      pages[pages.length - 1].push(blk);
      currentY += blk.heightPx;
    }

    // Ensure non-empty page 1 even if paper has zero questions yet
    const nonEmptyPages = pages.filter((p, idx) => idx === 0 || p.length > 0);
    const totalPages = nonEmptyPages.length;

    // 4. Create jsPDF document
    const pdf = new jsPDF({
      orientation: paper.layout.orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    host.innerHTML = '';

    for (let pIdx = 0; pIdx < totalPages; pIdx += 1) {
      onProgress?.(`Rendering page ${pIdx + 1} of ${totalPages}…`);

      const pageEl = document.createElement('div');
      pageEl.style.width = `${pageWidthPx}px`;
      pageEl.style.height = `${pageHeightPx}px`;
      pageEl.style.padding = `${marginPx}px`;
      pageEl.style.background = '#FFFFFF';
      pageEl.style.color = '#0F172A';
      pageEl.style.fontFamily = fontStack;
      pageEl.style.fontSize = `${fontSizePx}px`;
      pageEl.style.lineHeight = String(paper.layout.lineSpacing);
      pageEl.style.boxSizing = 'border-box';
      pageEl.style.display = 'flex';
      pageEl.style.flexDirection = 'column';

      const frameStyle = paper.layout.showBorder
        ? `border: 1.5px solid #0F172A; padding: ${borderPadPx}px;`
        : '';

      const headerMarkup =
        pIdx === 0
          ? buildFullHeaderHtml(paper, calc.effectiveTotal)
          : paper.layout.showHeaderOnAllPages
          ? buildCompactHeaderHtml(paper, calc.effectiveTotal)
          : '';

      const bodyMarkup = nonEmptyPages[pIdx].map((b) => b.html).join('');
      const footerMarkup = buildFooterHtml(paper, pIdx + 1, totalPages);

      pageEl.innerHTML = `
        <div style="flex: 1; display: flex; flex-direction: column; min-height: 0; ${frameStyle}">
          <div style="flex-shrink: 0;">${headerMarkup}</div>
          <div style="flex: 1; min-height: 0; overflow: hidden;">${bodyMarkup}</div>
          <div style="flex-shrink: 0; margin-top: auto;">${footerMarkup}</div>
        </div>
      `;

      host.innerHTML = '';
      host.appendChild(pageEl);

      // Ensure embedded logo image inside pageEl is decoded before snapshot
      const imgs = Array.from(pageEl.querySelectorAll('img'));
      await Promise.all(
        imgs.map(
          (img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  img.onload = () => res();
                  img.onerror = () => res();
                })
        )
      );

      // Allow browser layout engine one frame to settle HarfBuzz Tamil shaping
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

      const canvas = await toCanvas(pageEl, {
        width: pageWidthPx,
        height: pageHeightPx,
        pixelRatio: 2.5,
        backgroundColor: '#FFFFFF',
        cacheBust: false,
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      if (pIdx > 0) {
        pdf.addPage('a4', paper.layout.orientation);
      }
      pdf.addImage(imgData, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST');
    }

    onProgress?.('Saving PDF file…');
    const safeTitle = (paper.title || 'question-paper')
      .replace(/[^\p{L}\p{N}\-_ ]+/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'question-paper';

    pdf.save(`${safeTitle}.pdf`);
  } finally {
    host.remove();
  }
}

/**
 * Sets dynamic @page orientation rule and triggers native browser vector print.
 */
export function triggerNativePrint(orientation: 'portrait' | 'landscape'): void {
  const styleId = 'exampress-dynamic-print-page';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@media print { @page { size: A4 ${orientation}; margin: 0; } }`;
  window.print();
}
