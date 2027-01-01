import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Download,
  List,
  Loader2,
  Network,
  Printer,
  Search,
  X,
} from 'lucide-react';
import type { GuideTab, StudyGuideMeta, Subject } from '../types';
import { exportMindmapsPdf } from '../utils/exportDocument';
import { ExportModal } from './ExportModal';
import { MindmapGallery } from './MindmapGallery';

interface GuideViewProps {
  subject: Subject;
  guides: StudyGuideMeta[];
  activeGuideId: string;
  activeTab: GuideTab;
  onSelectGuide: (guideId: string, tab?: GuideTab) => void;
  onSelectTab: (tab: GuideTab) => void;
  onBack: () => void;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightText(text: string, query: string, keyPrefix: string): ReactNode {
  if (!query) return text;
  const re = new RegExp(`(${escapeRegExp(query)})`, 'gi');
  const parts = text.split(re);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark
        key={`${keyPrefix}-h-${i}`}
        className="bg-amber-200 dark:bg-amber-500/40 text-slate-900 dark:text-amber-100 rounded px-0.5"
      >
        {part}
      </mark>
    ) : (
      <span key={`${keyPrefix}-t-${i}`}>{part}</span>
    )
  );
}

function renderInline(text: string, query: string, keyPrefix: string): ReactNode[] {
  const cleaned = text.replace(/<br\s*\/?>/gi, '\n');
  if (cleaned.includes('\n')) {
    const lines = cleaned.split('\n');
    return lines.flatMap((line, idx) =>
      idx === 0
        ? renderInlineSegment(line, query, `${keyPrefix}-ln-${idx}`)
        : [<br key={`${keyPrefix}-br-${idx}`} />, ...renderInlineSegment(line, query, `${keyPrefix}-ln-${idx}`)]
    );
  }
  return renderInlineSegment(cleaned, query, keyPrefix);
}

function renderInlineSegment(text: string, query: string, keyPrefix: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*(?:(?!\*\*).)+\*\*|\*(?!\s)(?:[^*]+?)(?<!\s)\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(
        <span key={`${keyPrefix}-${k++}`}>
          {highlightText(text.slice(lastIdx, match.index), query, `${keyPrefix}-p-${k}`)}
        </span>
      );
    }
    const raw = match[0];
    if (raw.startsWith('`')) {
      tokens.push(
        <code
          key={`${keyPrefix}-${k++}`}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 text-[0.88em] font-mono"
        >
          {highlightText(raw.slice(1, -1), query, `${keyPrefix}-c-${k}`)}
        </code>
      );
    } else if (raw.startsWith('**')) {
      tokens.push(
        <strong key={`${keyPrefix}-${k++}`} className="font-bold text-slate-900 dark:text-white">
          {renderInlineSegment(raw.slice(2, -2), query, `${keyPrefix}-b-${k}`)}
        </strong>
      );
    } else if (raw.startsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}-${k++}`} className="italic text-slate-600 dark:text-slate-300">
          {highlightText(raw.slice(1, -1), query, `${keyPrefix}-i-${k}`)}
        </em>
      );
    }
    lastIdx = match.index + raw.length;
  }

  if (lastIdx < text.length) {
    tokens.push(
      <span key={`${keyPrefix}-${k++}`}>
        {highlightText(text.slice(lastIdx), query, `${keyPrefix}-e-${k}`)}
      </span>
    );
  }

  return tokens;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function extractTocHeadings(markdown: string): { id: string; label: string }[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const toc: { id: string; label: string }[] = [];
  let h2Idx = 0;
  for (const raw of lines) {
    const m = raw.trim().match(/^##\s+(.*)$/);
    if (m) {
      const clean = m[1].replace(/\*\*/g, '').replace(/\*/g, '').replace(/`/g, '').trim();
      toc.push({ id: `sec-${h2Idx++}`, label: clean });
    }
  }
  return toc;
}

function getCalloutStyle(firstLine: string): string {
  const plain = firstLine.replace(/\*\*/g, '').replace(/\*/g, '').trim().toLowerCase();
  if (/^(bẫy|dễ nhầm|lưu ý|cảnh báo|chú ý)/.test(plain)) {
    return 'border-rose-500 bg-rose-50/85 dark:bg-rose-950/30 text-rose-950 dark:text-rose-100';
  }
  if (/^(ghi nhớ|mẹo nhớ|chốt nhanh|quy tắc vàng|ý chính)/.test(plain)) {
    return 'border-emerald-500 bg-emerald-50/85 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100';
  }
  if (/^(ví dụ|tình huống|công thức|cách tính)/.test(plain)) {
    return 'border-indigo-500 bg-indigo-50/85 dark:bg-indigo-950/30 text-indigo-950 dark:text-indigo-100';
  }
  return 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/30 text-slate-700 dark:text-slate-300';
}

function renderMarkdownBlocks(markdown: string, query: string): ReactNode[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let bKey = 0;
  let h2Idx = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`b-${bKey++}`} className="my-6 border-slate-200 dark:border-slate-800" />);
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInline(headingMatch[2], query, `h-${bKey}`);
      if (level === 1) {
        blocks.push(
          <h1
            key={`b-${bKey++}`}
            className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white pb-3 mb-4 border-b-2 border-amber-500/80"
          >
            {content}
          </h1>
        );
      } else if (level === 2) {
        const secId = `sec-${h2Idx++}`;
        blocks.push(
          <h2
            id={secId}
            key={`b-${bKey++}`}
            className="scroll-mt-24 text-base sm:text-lg font-extrabold text-amber-800 dark:text-amber-300 mt-8 mb-3.5 px-3.5 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border-l-4 border-amber-500"
          >
            {content}
          </h2>
        );
      } else if (level === 3) {
        blocks.push(
          <h3
            key={`b-${bKey++}`}
            className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-5 mb-2 flex items-center gap-2"
          >
            {content}
          </h3>
        );
      } else {
        blocks.push(
          <h4
            key={`b-${bKey++}`}
            className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-4 mb-1.5"
          >
            {content}
          </h4>
        );
      }
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const calloutStyle = getCalloutStyle(qLines[0] ?? '');
      blocks.push(
        <blockquote
          key={`b-${bKey++}`}
          className={`my-4 px-4 py-3 rounded-xl border-l-4 text-sm leading-relaxed space-y-1.5 ${calloutStyle}`}
        >
          {qLines.map((ql, qi) => (
            <p key={qi}>{renderInline(ql, query, `q-${bKey}-${qi}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const headers = parseTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      const key = bKey++;
      blocks.push(
        <div
          key={`b-${key}`}
          className="my-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700"
        >
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-white">
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-3 py-2.5 font-bold border-b border-r last:border-r-0 border-slate-200 dark:border-slate-700"
                  >
                    {renderInline(h, query, `th-${key}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.map((row, ri) => (
                <tr
                  key={ri}
                  className="even:bg-slate-50/60 dark:even:bg-slate-800/25 hover:bg-amber-50/40 dark:hover:bg-slate-800/50 transition-colors"
                >
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-3 py-2 align-top text-slate-700 dark:text-slate-300 border-r last:border-r-0 border-slate-200/80 dark:border-slate-800"
                    >
                      {renderInline(cell, query, `td-${key}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list (supports indentation via margin)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: { indent: number; text: string }[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const leading = lines[i].match(/^(\s*)/)?.[1].length ?? 0;
        items.push({
          indent: Math.min(2, Math.floor(leading / 2)),
          text: lines[i].replace(/^\s*[-*]\s+/, ''),
        });
        i++;
      }
      const key = bKey++;
      blocks.push(
        <ul key={`b-${key}`} className="my-2.5 space-y-1.5 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300">
          {items.map((item, li) => (
            <li
              key={li}
              className="flex items-start gap-2 leading-relaxed"
              style={{ paddingLeft: `${item.indent * 18}px` }}
            >
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
              <span className="flex-1">{renderInline(item.text, query, `ul-${key}-${li}`)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: { num: string; indent: number; text: string }[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)(\d+)\.\s+(.*)$/);
        if (m) {
          items.push({
            indent: Math.min(2, Math.floor(m[1].length / 2)),
            num: m[2],
            text: m[3],
          });
        }
        i++;
      }
      const key = bKey++;
      blocks.push(
        <ol key={`b-${key}`} className="my-2.5 space-y-1.5 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300">
          {items.map((item, li) => (
            <li
              key={li}
              className="flex items-start gap-2 leading-relaxed"
              style={{ paddingLeft: `${item.indent * 18}px` }}
            >
              <span className="font-bold text-amber-600 dark:text-amber-400 shrink-0 min-w-[20px]">
                {item.num}.
              </span>
              <span className="flex-1">{renderInline(item.text, query, `ol-${key}-${li}`)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    blocks.push(
      <p
        key={`b-${bKey++}`}
        className="my-2.5 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed"
      >
        {renderInline(trimmed, query, `p-${bKey}`)}
      </p>
    );
    i++;
  }

  return blocks;
}

export function GuideView({
  subject,
  guides,
  activeGuideId,
  activeTab,
  onSelectGuide,
  onSelectTab,
  onBack,
}: GuideViewProps) {
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [exportOpen, setExportOpen] = useState<boolean>(false);

  const activeGuide = useMemo(
    () => guides.find((g) => g.id === activeGuideId) ?? guides[0],
    [guides, activeGuideId]
  );

  const hasTheory = Boolean(activeGuide?.file);
  const mindmaps = activeGuide?.mindmaps ?? [];
  const hasMindmaps = mindmaps.length > 0;
  const effectiveTab: GuideTab =
    activeTab === 'mindmap' && hasMindmaps
      ? 'mindmap'
      : hasTheory
        ? 'theory'
        : hasMindmaps
          ? 'mindmap'
          : 'theory';

  useEffect(() => {
    if (!activeGuide || !activeGuide.file) {
      setContent('');
      setError(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    const url = activeGuide.file.startsWith('./') ? activeGuide.file : `./${activeGuide.file}`;
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (active) {
          setContent(text);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(`Không thể tải tài liệu lý thuyết (${String(err)})`);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [activeGuide]);

  const query = search.trim();
  const matchCount = useMemo(() => {
    if (!query || !content) return 0;
    const m = content.match(new RegExp(escapeRegExp(query), 'gi'));
    return m ? m.length : 0;
  }, [content, query]);

  const tocHeadings = useMemo(
    () => (content ? extractTocHeadings(content) : []),
    [content]
  );

  const renderedBlocks = useMemo(
    () => (content ? renderMarkdownBlocks(content, query) : []),
    [content, query]
  );

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Top Bar */}
      <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                effectiveTab === 'mindmap'
                  ? 'bg-teal-100 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
              }`}
            >
              {effectiveTab === 'mindmap' ? (
                <Network className="w-5 h-5" />
              ) : (
                <BookOpenText className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div
                className={`text-xs font-semibold uppercase tracking-wider ${
                  effectiveTab === 'mindmap'
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {effectiveTab === 'mindmap' ? 'Sơ đồ Mindmap' : 'Lý thuyết rút gọn'} • {subject.name}
              </div>
              <h1 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                {activeGuide?.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {effectiveTab === 'theory' && hasTheory && !loading && !error && (
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/20 transition-colors cursor-pointer"
                title="Xuất nội dung lý thuyết sạch (PDF A4, Word .doc hoặc HTML) — không dính tên web/URL"
              >
                <Download className="w-3.5 h-3.5" />
                Xuất file
              </button>
            )}
            {effectiveTab === 'mindmap' && hasMindmaps && (
              <button
                type="button"
                onClick={() =>
                  exportMindmapsPdf({
                    title: activeGuide?.title ?? subject.name,
                    mindmaps,
                    includeCaptions: true,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-sm shadow-teal-500/20 transition-colors cursor-pointer"
                title="In hoặc Lưu trọn bộ sơ đồ thành PDF A4 ngang sạch, không dính URL/tên web"
              >
                <Printer className="w-3.5 h-3.5" />
                Xuất PDF ({mindmaps.length} tấm)
              </button>
            )}
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay lại môn
            </button>
          </div>
        </div>

        {/* Theory / Mindmap Segmented Switcher */}
        {(hasTheory || hasMindmaps) && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60">
              {hasTheory && (
                <button
                  type="button"
                  onClick={() => onSelectTab('theory')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    effectiveTab === 'theory'
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/20'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <BookOpenText className="w-4 h-4" />
                  Lý thuyết rút gọn
                </button>
              )}
              {hasMindmaps && (
                <button
                  type="button"
                  onClick={() => onSelectTab('mindmap')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    effectiveTab === 'mindmap'
                      ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-md shadow-teal-500/25'
                      : 'text-teal-700 dark:text-teal-300 hover:bg-teal-500/10'
                  }`}
                >
                  <Network className="w-4 h-4" />
                  Sơ đồ Mindmap ({mindmaps.length})
                </button>
              )}
            </div>
          </div>
        )}

        {/* Guide Switcher Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          {guides.map((g) => {
            const isActive = g.id === activeGuide?.id;
            const mmCount = g.mindmaps?.length ?? 0;
            return (
              <button
                key={g.id}
                onClick={() => {
                  const nextTab: GuideTab =
                    !g.file && mmCount > 0
                      ? 'mindmap'
                      : effectiveTab === 'mindmap' && mmCount > 0
                        ? 'mindmap'
                        : 'theory';
                  onSelectGuide(g.id, nextTab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? effectiveTab === 'mindmap'
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-amber-600 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <span>{g.title}</span>
                {mmCount > 0 && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300'
                    }`}
                  >
                    <Network className="w-2.5 h-2.5" />
                    {mmCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search Bar (only on Theory tab) */}
        {effectiveTab === 'theory' && hasTheory && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nhanh từ khóa trong bài (VD: 30 ngày, 2/3, 18 tuổi, 45 ngày, bẫy)..."
              className="w-full pl-10 pr-24 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
            />
            {query && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  {matchCount} kết quả
                </span>
                <button
                  onClick={() => setSearch('')}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quick Mindmap Banner when reading Theory */}
      {effectiveTab === 'theory' && hasMindmaps && (
        <button
          type="button"
          onClick={() => onSelectTab('mindmap')}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-950/40 dark:to-emerald-950/30 border border-teal-200/80 dark:border-teal-800/60 hover:border-teal-400 dark:hover:border-teal-600 text-left transition-all cursor-pointer group print:hidden"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Network className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-teal-900 dark:text-teal-200">
                Mục này có {mindmaps.length} sơ đồ Mindmap trực quan
              </div>
              <div className="text-xs text-teal-700/80 dark:text-teal-300/80 truncate">
                Bấm để xem sơ đồ tư duy phóng to sắc nét, dễ nhớ các mốc điều luật
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 dark:text-teal-300 shrink-0 group-hover:translate-x-0.5 transition-transform">
            Xem Mindmap <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Content Area */}
      {effectiveTab === 'mindmap' && hasMindmaps ? (
        <MindmapGallery mindmaps={mindmaps} />
      ) : loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-amber-600" />
          <span className="text-sm font-medium">Đang tải bản tóm tắt lý thuyết...</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-6 flex items-center gap-3 text-rose-700 dark:text-rose-300">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span className="text-sm font-medium">{error}</span>
        </div>
      ) : (
        <div className="space-y-4">
          {tocHeadings.length >= 2 && (
            <div className="surface-card rounded-2xl p-3.5 sm:p-4 print:hidden">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                <List className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Mục lục nhảy nhanh
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tocHeadings.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(item.id);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 hover:bg-amber-100 dark:bg-slate-800 dark:hover:bg-amber-950/60 text-slate-700 hover:text-amber-800 dark:text-slate-300 dark:hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <article className="surface-card rounded-3xl p-5 sm:p-8 print:shadow-none print:border-0 print:rounded-none print:p-0 print:bg-white">
            {renderedBlocks}
          </article>
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        kind="theory"
        title={activeGuide?.title ?? subject.name}
        markdown={content}
      />
    </div>
  );
}
