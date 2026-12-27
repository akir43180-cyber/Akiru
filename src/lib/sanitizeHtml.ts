import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'sub',
  'sup',
  'br',
  'p',
  'div',
  'span',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
];

const ALLOWED_ATTR = ['class', 'colspan', 'rowspan'];

/**
 * Sanitizes rich-text HTML while strictly preserving Tamil Unicode characters,
 * mathematical symbols, fractions, superscripts, subscripts, and basic tables.
 */
export function sanitizePaperHtml(dirty: string): string {
  if (!dirty) return '';
  const cleaned = DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    KEEP_CONTENT: true,
    ALLOW_DATA_ATTR: false,
  });
  return cleaned;
}

/**
 * Converts HTML safely to plain text (used for titles, search indexing, and word counts).
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitizePaperHtml(html), 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Escapes raw text so Tamil/English/math characters (<, >, &, ") stay verbatim
 * when inserted into HTML.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Cleans clipboard HTML from Word, PDFs, or textbooks without altering a single
 * Unicode character (Tamil, math symbols, Greek letters, fractions, sup/sub).
 */
export function cleanPastedHtml(html: string, plainText: string): string {
  if (!html || html.trim().length === 0) {
    return escapeHtml(plainText).replace(/\r\n|\r|\n/g, '<br>');
  }

  // Strip Microsoft Office XML comments and <style>/<script>/<meta>/<link> tags
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<meta[^>]*>/gi, '')
    .replace(/<link[^>]*>/gi, '')
    .replace(/<o:p>[\s\S]*?<\/o:p>/gi, '');

  const parser = new DOMParser();
  const doc = parser.parseFromString(stripped, 'text/html');

  // Preserve inline vertical-align superscript/subscript spans used by Word/Google Docs/PDFs
  doc.querySelectorAll('span').forEach((span) => {
    const style = (span.getAttribute('style') || '').toLowerCase();
    const isSup = /vertical-align\s*:\s*(super|top|\+?\d+%?)/.test(style) && /font-size/.test(style);
    const isSub = /vertical-align\s*:\s*(sub|-\d+%?)/.test(style) && /font-size/.test(style);
    const isBold = /font-weight\s*:\s*(bold|[6-9]00)/.test(style);
    const isItalic = /font-style\s*:\s*italic/.test(style);
    const isUnderline = /text-decoration[^;]*underline/.test(style);

    if (span.classList.contains('math-frac') || span.classList.contains('frac-num') || span.classList.contains('frac-den')) {
      return;
    }

    if (isSup) {
      const sup = doc.createElement('sup');
      sup.innerHTML = span.innerHTML;
      span.replaceWith(sup);
    } else if (isSub) {
      const sub = doc.createElement('sub');
      sub.innerHTML = span.innerHTML;
      span.replaceWith(sub);
    } else if (isBold || isItalic || isUnderline) {
      let current: HTMLElement = span;
      if (isBold) {
        const b = doc.createElement('strong');
        b.innerHTML = current.innerHTML;
        current = b;
      }
      if (isItalic) {
        const em = doc.createElement('em');
        em.innerHTML = current.innerHTML;
        current = em;
      }
      if (isUnderline) {
        const u = doc.createElement('u');
        u.innerHTML = current.innerHTML;
        current = u;
      }
      span.replaceWith(current);
    } else {
      span.removeAttribute('style');
    }
  });

  // Preserve clean class names only for our custom math-frac elements
  doc.querySelectorAll('*').forEach((el) => {
    const cls = el.getAttribute('class') || '';
    if (
      !cls.includes('math-frac') &&
      !cls.includes('frac-num') &&
      !cls.includes('frac-den')
    ) {
      el.removeAttribute('class');
    }
  });

  const sanitized = sanitizePaperHtml(doc.body.innerHTML);
  // If HTML ended up empty, fall back to exact plain text
  if (!sanitized.trim() && plainText) {
    return escapeHtml(plainText).replace(/\r\n|\r|\n/g, '<br>');
  }
  return sanitized;
}
