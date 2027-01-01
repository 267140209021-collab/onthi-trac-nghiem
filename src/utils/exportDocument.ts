import type { MindmapItem, Question } from '../types';

export type ExportFormat = 'pdf' | 'word' | 'html';
export type QuestionExportLayout = 'exam-only' | 'separate-key' | 'study-inline';

export interface ExportQuestionItem {
  id: number;
  question: string;
  options: string[];
  answer: number;
  explanation?: string;
  topic?: string;
  note?: string;
}

export interface QuestionExportOptions {
  title: string;
  subtitle?: string;
  items: ExportQuestionItem[];
  layout: QuestionExportLayout;
  format: ExportFormat;
  includeExplanation: boolean;
  includeTopic: boolean;
  includeNotes: boolean;
  includeAnswerGrid: boolean;
  shuffleQuestions?: boolean;
}

export interface TheoryExportOptions {
  title: string;
  markdown: string;
  format: ExportFormat;
}

export interface MindmapExportOptions {
  title: string;
  mindmaps: MindmapItem[];
  includeCaptions: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function slugifyFilename(input: string, fallback = 'tai-lieu-on-tap'): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return normalized || fallback;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAbsoluteUrl(assetPath: string): string {
  if (/^(https?:|data:|blob:)/i.test(assetPath)) return assetPath;
  const cleaned = assetPath.startsWith('./') ? assetPath.slice(2) : assetPath.replace(/^\/+/, '');
  return new URL(cleaned, window.location.href).href;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Print a clean standalone HTML document via a hidden iframe.
 * Uses @page { margin: 0 } + table thead/tfoot margin spacers so Chrome/Edge/CocCoc/Firefox
 * NEVER stamp the website URL, page title, or timestamp onto printed/PDF pages.
 */
function printCleanHtml(
  bodyHtml: string,
  extraStyles: string,
  orientation: 'portrait' | 'landscape' = 'portrait'
): void {
  const pageSize = orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';
  const sidePad = orientation === 'landscape' ? '10mm' : '16mm';
  const vertPad = orientation === 'landscape' ? '8mm' : '14mm';

  const docHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>&nbsp;</title>
<style>
  @page {
    size: ${pageSize};
    margin: 0;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #0f172a;
    font-family: "Segoe UI", "Inter", system-ui, -apple-system, Roboto, Arial, sans-serif;
    font-size: 10.5pt;
    line-height: 1.52;
  }
  table.print-shell {
    width: 100%;
    border-collapse: collapse;
    border: 0;
  }
  table.print-shell > thead > tr > td.page-spacer {
    height: ${vertPad};
    border: 0;
    padding: 0;
  }
  table.print-shell > tfoot > tr > td.page-spacer {
    height: ${vertPad};
    border: 0;
    padding: 0;
  }
  table.print-shell > tbody > tr > td.page-content {
    padding: 0 ${sidePad};
    border: 0;
    vertical-align: top;
  }
  ${extraStyles}
</style>
</head>
<body>
  <table class="print-shell">
    <thead><tr><td class="page-spacer"></td></tr></thead>
    <tbody><tr><td class="page-content">${bodyHtml}</td></tr></tbody>
    <tfoot><tr><td class="page-spacer"></td></tr></tfoot>
  </table>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument ?? iframe.contentWindow?.document;
  const iframeWin = iframe.contentWindow;
  if (!iframeDoc || !iframeWin) {
    iframe.remove();
    return;
  }

  iframeDoc.open();
  iframeDoc.write(docHtml);
  iframeDoc.close();

  const waitForImages = (): Promise<void> => {
    const imgs = Array.from(iframeDoc.images);
    if (imgs.length === 0) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = 0;
      const total = imgs.length;
      const timer = window.setTimeout(resolve, 6000);
      const doneOne = () => {
        settled++;
        if (settled >= total) {
          window.clearTimeout(timer);
          resolve();
        }
      };
      for (const img of imgs) {
        if (img.complete) {
          doneOne();
        } else {
          img.addEventListener('load', doneOne, { once: true });
          img.addEventListener('error', doneOne, { once: true });
        }
      }
    });
  };

  void waitForImages().then(() => {
    const prevTitle = document.title;
    document.title = '\u00A0';

    const cleanup = () => {
      document.title = prevTitle;
      window.setTimeout(() => iframe.remove(), 400);
    };

    iframeWin.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(() => {
      iframeWin.focus();
      iframeWin.print();
      // Fallback title restore in case afterprint doesn't fire on some browsers
      window.setTimeout(() => {
        if (document.title === '\u00A0') {
          document.title = prevTitle;
        }
      }, 1500);
    }, 80);
  });
}

function downloadWordDoc(bodyHtml: string, extraStyles: string, filenameBase: string): void {
  const wordHtml = `\ufeff<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40"
      lang="vi">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<title>${escapeHtml(filenameBase)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page WordSection1 {
    size: 21cm 29.7cm;
    margin: 1.8cm 1.8cm 1.8cm 2cm;
    mso-header-margin: 0.8cm;
    mso-footer-margin: 0.8cm;
  }
  div.WordSection1 {
    page: WordSection1;
  }
  body {
    font-family: "Times New Roman", "Segoe UI", serif;
    font-size: 11.5pt;
    line-height: 1.45;
    color: #111827;
    background: #ffffff;
  }
  ${extraStyles}
</style>
</head>
<body>
  <div class="WordSection1">${bodyHtml}</div>
</body>
</html>`;

  const blob = new Blob([wordHtml], { type: 'application/msword;charset=utf-8' });
  triggerBlobDownload(blob, `${slugifyFilename(filenameBase)}.doc`);
}

function downloadStandaloneHtml(
  bodyHtml: string,
  extraStyles: string,
  docTitle: string,
  filenameBase: string
): void {
  const standalone = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(docTitle)}</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 28px 16px;
    background: #f1f5f9;
    color: #0f172a;
    font-family: "Segoe UI", "Inter", system-ui, -apple-system, Roboto, Arial, sans-serif;
    font-size: 10.5pt;
    line-height: 1.55;
  }
  .sheet {
    max-width: 820px;
    margin: 0 auto;
    background: #ffffff;
    padding: 36px 42px;
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
  }
  @media print {
    body { background: #ffffff; padding: 14mm 16mm; }
    .sheet { max-width: none; padding: 0; border-radius: 0; box-shadow: none; }
  }
  ${extraStyles}
</style>
</head>
<body>
  <div class="sheet">${bodyHtml}</div>
</body>
</html>`;

  const blob = new Blob([standalone], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, `${slugifyFilename(filenameBase)}.html`);
}

/* ========================================================================== */
/*  1. CLEAN QUESTION SET EXPORT (Exam / Study Sheet / Review Hub)            */
/* ========================================================================== */

const QUESTION_DOCUMENT_STYLES = `
  .doc-header {
    text-align: center;
    padding-bottom: 12px;
    margin-bottom: 18px;
    border-bottom: 2px solid #0f172a;
  }
  .doc-title {
    margin: 0;
    font-size: 15pt;
    font-weight: 800;
    color: #0f172a;
    text-transform: uppercase;
    letter-spacing: 0.01em;
  }
  .doc-subtitle {
    margin: 5px 0 0;
    font-size: 10pt;
    color: #475569;
  }
  .section-heading {
    margin: 18px 0 12px;
    padding: 6px 10px;
    font-size: 12pt;
    font-weight: 800;
    color: #0f172a;
    background: #f1f5f9;
    border-left: 4px solid #0f172a;
    text-transform: uppercase;
  }
  .page-break {
    page-break-before: always;
    break-before: page;
  }
  .q-block {
    margin-bottom: 13px;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .q-topic {
    display: inline-block;
    margin-bottom: 3px;
    padding: 1px 7px;
    font-size: 8.5pt;
    font-weight: 700;
    color: #334155;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 4px;
  }
  .q-stem {
    margin: 0 0 5px;
    font-size: 10.5pt;
    color: #0f172a;
  }
  .q-num {
    font-weight: 800;
  }
  .q-options {
    margin: 0;
    padding-left: 16px;
    list-style: none;
  }
  .q-opt {
    margin: 2.5px 0;
    padding: 1.5px 4px;
    border-radius: 4px;
  }
  .q-opt-correct {
    font-weight: 700;
    color: #065f46;
    background: #ecfdf5;
  }
  .q-explain {
    margin: 6px 0 0 16px;
    padding: 6px 10px;
    font-size: 9.5pt;
    color: #1e293b;
    background: #f8fafc;
    border-left: 3px solid #059669;
  }
  .q-note {
    margin: 5px 0 0 16px;
    padding: 5px 10px;
    font-size: 9.5pt;
    color: #78350f;
    background: #fffbeb;
    border-left: 3px solid #d97706;
  }
  table.key-grid {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 16px;
    font-size: 9.5pt;
  }
  table.key-grid td {
    border: 1px solid #cbd5e1;
    padding: 5px 4px;
    text-align: center;
    width: 10%;
  }
  table.key-grid td strong {
    color: #065f46;
  }
  .key-item {
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px dashed #e2e8f0;
    page-break-inside: avoid;
    break-inside: avoid;
    font-size: 9.8pt;
  }
  .key-badge {
    display: inline-block;
    font-weight: 800;
    color: #065f46;
    margin-right: 4px;
  }
`;

function shuffleCopy<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildAnswerGridHtml(items: ExportQuestionItem[]): string {
  const cols = 10;
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += cols) {
    const cells: string[] = [];
    for (let c = 0; c < cols; c++) {
      const idx = i + c;
      if (idx < items.length) {
        const letter = OPTION_LETTERS[items[idx].answer] ?? '?';
        cells.push(`<td>${idx + 1}. <strong>${letter}</strong></td>`);
      } else {
        cells.push('<td></td>');
      }
    }
    rows.push(`<tr>${cells.join('')}</tr>`);
  }
  return `<table class="key-grid"><tbody>${rows.join('')}</tbody></table>`;
}

export function exportQuestions(options: QuestionExportOptions): void {
  const items = options.shuffleQuestions ? shuffleCopy(options.items) : options.items;
  if (items.length === 0) return;

  const headerHtml = `
    <div class="doc-header">
      <h1 class="doc-title">${escapeHtml(options.title)}</h1>
      ${options.subtitle ? `<p class="doc-subtitle">${escapeHtml(options.subtitle)}</p>` : ''}
    </div>
  `;

  const renderQuestionBlock = (item: ExportQuestionItem, index: number, showInlineKey: boolean): string => {
    const topicHtml =
      options.includeTopic && item.topic
        ? `<div class="q-topic">${escapeHtml(item.topic)}</div>`
        : '';

    const optsHtml = item.options
      .map((opt, oi) => {
        const letter = OPTION_LETTERS[oi] ?? String(oi + 1);
        const isCorrect = showInlineKey && oi === item.answer;
        return `<li class="q-opt${isCorrect ? ' q-opt-correct' : ''}"><strong>${letter}.</strong> ${escapeHtml(opt)}</li>`;
      })
      .join('');

    const explainHtml =
      showInlineKey && options.includeExplanation && item.explanation
        ? `<div class="q-explain"><strong>Giải thích:</strong> ${escapeHtml(item.explanation)}</div>`
        : '';

    const noteHtml =
      showInlineKey && options.includeNotes && item.note?.trim()
        ? `<div class="q-note"><strong>Ghi chú:</strong> ${escapeHtml(item.note.trim())}</div>`
        : '';

    return `
      <div class="q-block">
        ${topicHtml}
        <p class="q-stem"><span class="q-num">Câu ${index + 1}.</span> ${escapeHtml(item.question)}</p>
        <ul class="q-options">${optsHtml}</ul>
        ${explainHtml}
        ${noteHtml}
      </div>
    `;
  };

  let bodyHtml = headerHtml;

  if (options.layout === 'exam-only') {
    bodyHtml += items.map((it, idx) => renderQuestionBlock(it, idx, false)).join('');
  } else if (options.layout === 'study-inline') {
    bodyHtml += items.map((it, idx) => renderQuestionBlock(it, idx, true)).join('');
  } else {
    // separate-key: Part 1 questions -> Page Break -> Part 2 answer table & explanations
    bodyHtml += `<div class="section-heading">Phần I. Đề câu hỏi (${items.length} câu)</div>`;
    bodyHtml += items.map((it, idx) => renderQuestionBlock(it, idx, false)).join('');

    bodyHtml += `<div class="page-break"></div>`;
    bodyHtml += `<div class="section-heading">Phần II. Bảng đáp án${options.includeExplanation ? ' & Giải thích chi tiết' : ''}</div>`;

    if (options.includeAnswerGrid) {
      bodyHtml += buildAnswerGridHtml(items);
    }

    if (options.includeExplanation || options.includeNotes) {
      const detailHtml = items
        .map((it, idx) => {
          const letter = OPTION_LETTERS[it.answer] ?? '?';
          const answerText = it.options[it.answer] ?? '';
          const expPart =
            options.includeExplanation && it.explanation
              ? `<div><strong>Giải thích:</strong> ${escapeHtml(it.explanation)}</div>`
              : '';
          const notePart =
            options.includeNotes && it.note?.trim()
              ? `<div style="color:#78350f;margin-top:2px;"><strong>Ghi chú:</strong> ${escapeHtml(it.note.trim())}</div>`
              : '';
          return `
            <div class="key-item">
              <div><span class="key-badge">Câu ${idx + 1}: ${letter}.</span> ${escapeHtml(answerText)}</div>
              ${expPart}
              ${notePart}
            </div>
          `;
        })
        .join('');
      bodyHtml += detailHtml;
    }
  }

  const suffix =
    options.layout === 'exam-only'
      ? 'de-thi'
      : options.layout === 'separate-key'
      ? 'de-va-dap-an'
      : 'on-tap-kem-dap-an';
  const filenameBase = `${options.title}-${suffix}`;

  if (options.format === 'pdf') {
    printCleanHtml(bodyHtml, QUESTION_DOCUMENT_STYLES, 'portrait');
  } else if (options.format === 'word') {
    downloadWordDoc(bodyHtml, QUESTION_DOCUMENT_STYLES, filenameBase);
  } else {
    downloadStandaloneHtml(bodyHtml, QUESTION_DOCUMENT_STYLES, options.title, filenameBase);
  }
}

export function questionsToExportItems(
  questions: Question[],
  notes?: Record<number, string>
): ExportQuestionItem[] {
  return questions.map((q) => ({
    id: q.id,
    question: q.question,
    options: q.options,
    answer: q.answer,
    explanation: q.explanation,
    topic: q.topic,
    note: notes?.[q.id],
  }));
}

/* ========================================================================== */
/*  2. CLEAN THEORY GUIDE EXPORT (Pure Markdown Content Only)                 */
/* ========================================================================== */

const THEORY_DOCUMENT_STYLES = `
  .theory-doc h1 {
    margin: 0 0 12px;
    padding-bottom: 8px;
    font-size: 16pt;
    font-weight: 800;
    color: #0f172a;
    border-bottom: 2px solid #d97706;
  }
  .theory-doc h2 {
    margin: 18px 0 8px;
    padding: 6px 10px;
    font-size: 12.5pt;
    font-weight: 800;
    color: #92400e;
    background: #fffbeb;
    border-left: 4px solid #d97706;
    page-break-after: avoid;
    break-after: avoid;
  }
  .theory-doc h3 {
    margin: 13px 0 5px;
    font-size: 11pt;
    font-weight: 700;
    color: #0f172a;
    page-break-after: avoid;
    break-after: avoid;
  }
  .theory-doc h4 {
    margin: 10px 0 4px;
    font-size: 10.5pt;
    font-weight: 700;
    color: #1e293b;
  }
  .theory-doc p {
    margin: 5px 0;
  }
  .theory-doc hr {
    border: 0;
    border-top: 1px solid #cbd5e1;
    margin: 14px 0;
  }
  .theory-doc ul, .theory-doc ol {
    margin: 5px 0 8px;
    padding-left: 20px;
  }
  .theory-doc li {
    margin: 3px 0;
  }
  .theory-doc code {
    font-family: Consolas, "Courier New", monospace;
    font-size: 9.5pt;
    background: #f1f5f9;
    padding: 1px 4px;
    border-radius: 3px;
    color: #3730a3;
  }
  .theory-doc blockquote {
    margin: 10px 0;
    padding: 8px 12px;
    border-left: 4px solid #d97706;
    background: #fffbeb;
    color: #1e293b;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .theory-doc blockquote.callout-warn {
    border-left-color: #e11d48;
    background: #fff1f2;
  }
  .theory-doc blockquote.callout-tip {
    border-left-color: #059669;
    background: #ecfdf5;
  }
  .theory-doc blockquote.callout-info {
    border-left-color: #4f46e5;
    background: #eef2ff;
  }
  .theory-doc blockquote p {
    margin: 3px 0;
  }
  .theory-doc table {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 12px;
    font-size: 9.6pt;
    page-break-inside: auto;
  }
  .theory-doc tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .theory-doc th {
    background: #f1f5f9;
    color: #0f172a;
    font-weight: 700;
    text-align: left;
    padding: 6px 8px;
    border: 1px solid #cbd5e1;
  }
  .theory-doc td {
    padding: 6px 8px;
    vertical-align: top;
    border: 1px solid #cbd5e1;
  }
`;

function inlineMarkdownToHtml(text: string): string {
  const cleaned = text.replace(/<br\s*\/?>/gi, '\n');
  const lines = cleaned.split('\n');
  return lines
    .map((segment) => {
      const pattern = /(`[^`]+`|\*\*(?:(?!\*\*).)+\*\*|\*(?!\s)(?:[^*]+?)(?<!\s)\*)/g;
      let out = '';
      let last = 0;
      let m: RegExpExecArray | null;
      while ((m = pattern.exec(segment)) !== null) {
        if (m.index > last) {
          out += escapeHtml(segment.slice(last, m.index));
        }
        const raw = m[0];
        if (raw.startsWith('`')) {
          out += `<code>${escapeHtml(raw.slice(1, -1))}</code>`;
        } else if (raw.startsWith('**')) {
          out += `<strong>${inlineMarkdownToHtml(raw.slice(2, -2))}</strong>`;
        } else if (raw.startsWith('*')) {
          out += `<em>${escapeHtml(raw.slice(1, -1))}</em>`;
        }
        last = m.index + raw.length;
      }
      if (last < segment.length) {
        out += escapeHtml(segment.slice(last));
      }
      return out;
    })
    .join('<br />');
}

function parseMdTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function getCalloutClass(firstLine: string): string {
  const plain = firstLine.replace(/\*\*/g, '').replace(/\*/g, '').trim().toLowerCase();
  if (/^(bẫy|dễ nhầm|lưu ý|cảnh báo|chú ý)/.test(plain)) return 'callout-warn';
  if (/^(ghi nhớ|mẹo nhớ|chốt nhanh|quy tắc vàng|ý chính)/.test(plain)) return 'callout-tip';
  if (/^(ví dụ|tình huống|công thức|cách tính)/.test(plain)) return 'callout-info';
  return '';
}

export function markdownToCleanHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      out.push('<hr />');
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      out.push(`<h${level}>${inlineMarkdownToHtml(headingMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const cls = getCalloutClass(qLines[0] ?? '');
      const inner = qLines.map((ql) => `<p>${inlineMarkdownToHtml(ql)}</p>`).join('');
      out.push(`<blockquote${cls ? ` class="${cls}"` : ''}>${inner}</blockquote>`);
      continue;
    }

    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const headers = parseMdTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(parseMdTableRow(lines[i]));
        i++;
      }
      const ths = headers.map((h) => `<th>${inlineMarkdownToHtml(h)}</th>`).join('');
      const trs = rows
        .map(
          (r) =>
            `<tr>${r.map((cell) => `<td>${inlineMarkdownToHtml(cell)}</td>`).join('')}</tr>`
        )
        .join('');
      out.push(`<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`);
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const leading = lines[i].match(/^(\s*)/)?.[1].length ?? 0;
        const indent = Math.min(2, Math.floor(leading / 2));
        const text = lines[i].replace(/^\s*[-*]\s+/, '');
        const style = indent > 0 ? ` style="margin-left:${indent * 16}px"` : '';
        items.push(`<li${style}>${inlineMarkdownToHtml(text)}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)\d+\.\s+(.*)$/);
        if (m) {
          const indent = Math.min(2, Math.floor(m[1].length / 2));
          const style = indent > 0 ? ` style="margin-left:${indent * 16}px"` : '';
          items.push(`<li${style}>${inlineMarkdownToHtml(m[2])}</li>`);
        }
        i++;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    out.push(`<p>${inlineMarkdownToHtml(trimmed)}</p>`);
    i++;
  }

  return `<div class="theory-doc">${out.join('\n')}</div>`;
}

export function exportTheoryGuide(options: TheoryExportOptions): void {
  const bodyHtml = markdownToCleanHtml(options.markdown);
  if (options.format === 'pdf') {
    printCleanHtml(bodyHtml, THEORY_DOCUMENT_STYLES, 'portrait');
  } else if (options.format === 'word') {
    downloadWordDoc(bodyHtml, THEORY_DOCUMENT_STYLES, options.title);
  } else {
    downloadStandaloneHtml(bodyHtml, THEORY_DOCUMENT_STYLES, options.title, options.title);
  }
}

/* ========================================================================== */
/*  3. CLEAN MINDMAP EXPORT (Landscape A4 PDF & Direct PNG Image Download)    */
/* ========================================================================== */

const MINDMAP_PRINT_STYLES = `
  .mm-page {
    page-break-after: always;
    break-after: page;
    text-align: center;
    padding: 0;
  }
  .mm-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .mm-caption {
    margin: 0 0 6px;
    font-size: 11pt;
    font-weight: 800;
    color: #0f172a;
  }
  .mm-img {
    display: block;
    margin: 0 auto;
    max-width: 100%;
    max-height: 178mm;
    width: auto;
    height: auto;
    object-fit: contain;
  }
  .mm-img-nocap {
    max-height: 190mm;
  }
`;

export function exportMindmapsPdf(options: MindmapExportOptions): void {
  if (options.mindmaps.length === 0) return;

  const pagesHtml = options.mindmaps
    .map((m) => {
      const absUrl = resolveAbsoluteUrl(m.image);
      return `
        <div class="mm-page">
          ${options.includeCaptions ? `<div class="mm-caption">${escapeHtml(m.title)}</div>` : ''}
          <img class="mm-img${options.includeCaptions ? '' : ' mm-img-nocap'}" src="${escapeHtml(absUrl)}" alt="${escapeHtml(m.title)}" />
        </div>
      `;
    })
    .join('');

  printCleanHtml(pagesHtml, MINDMAP_PRINT_STYLES, 'landscape');
}

/**
 * Download a mindmap image cleanly as PNG (universally supported by Word, PowerPoint, Zalo, Photos)
 * with automatic fallback to original WebP if canvas conversion is unavailable.
 */
export async function downloadMindmapImage(item: MindmapItem): Promise<void> {
  const absUrl = resolveAbsoluteUrl(item.image);
  const baseName = slugifyFilename(item.title, 'so-do-tu-duy');

  try {
    const res = await fetch(absUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();

    // Try converting WebP -> PNG for universal compatibility
    try {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (pngBlob) {
          triggerBlobDownload(pngBlob, `${baseName}.png`);
          return;
        }
      }
      bitmap.close();
    } catch {
      // Fall back to raw file blob
    }

    const ext = item.image.split('.').pop()?.split('?')[0] || 'webp';
    triggerBlobDownload(blob, `${baseName}.${ext}`);
  } catch {
    // Fallback open link
    window.open(absUrl, '_blank', 'noopener,noreferrer');
  }
}
