import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  FileCode2,
  FileText,
  Printer,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  exportQuestions,
  exportTheoryGuide,
  type ExportFormat,
  type ExportQuestionItem,
  type QuestionExportLayout,
} from '../utils/exportDocument';

export interface QuestionScopeOption {
  id: string;
  label: string;
  items: ExportQuestionItem[];
  subtitle?: string;
}

interface ExportModalBaseProps {
  open: boolean;
  onClose: () => void;
}

interface QuestionExportModalProps extends ExportModalBaseProps {
  kind: 'questions';
  title: string;
  subtitle?: string;
  items: ExportQuestionItem[];
  scopes?: QuestionScopeOption[];
  defaultLayout?: QuestionExportLayout;
}

interface TheoryExportModalProps extends ExportModalBaseProps {
  kind: 'theory';
  title: string;
  markdown: string;
}

export type ExportModalProps = QuestionExportModalProps | TheoryExportModalProps;

const FORMAT_OPTIONS: {
  id: ExportFormat;
  label: string;
  hint: string;
  badge: string;
}[] = [
  {
    id: 'pdf',
    label: 'In / Lưu PDF sạch (A4)',
    hint: 'Khổ A4 chuẩn, tự ẩn URL, tên web & thanh menu',
    badge: 'Khuyên dùng',
  },
  {
    id: 'word',
    label: 'Tải file Word (.doc)',
    hint: 'Mở trực tiếp trên Word, WPS, Google Docs để chỉnh sửa',
    badge: 'Chỉnh sửa',
  },
  {
    id: 'html',
    label: 'Tải file HTML offline',
    hint: '1 file nhẹ mở đọc mọi lúc không cần mạng',
    badge: 'Nhẹ gọn',
  },
];

const LAYOUT_OPTIONS: {
  id: QuestionExportLayout;
  label: string;
  desc: string;
}[] = [
  {
    id: 'separate-key',
    label: 'Đề riêng + Đáp án cuối file',
    desc: 'Phần I là toàn bộ câu hỏi → sang trang → Phần II là bảng đáp án & giải thích',
  },
  {
    id: 'study-inline',
    label: 'Đề kèm đáp án ngay dưới câu',
    desc: 'Tô xanh đáp án đúng kèm giải thích ngay dưới từng câu — tiện đọc lướt',
  },
  {
    id: 'exam-only',
    label: 'Chỉ đề câu hỏi (không đáp án)',
    desc: 'Chỉ xuất câu hỏi và 4 phương án A–D để tự làm trên giấy',
  },
];

export function ExportModal(props: ExportModalProps) {
  const { open, onClose } = props;

  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [layout, setLayout] = useState<QuestionExportLayout>(
    props.kind === 'questions' ? (props.defaultLayout ?? 'separate-key') : 'separate-key'
  );
  const [selectedScopeId, setSelectedScopeId] = useState<string>(
    props.kind === 'questions' && props.scopes && props.scopes.length > 0 ? props.scopes[0].id : ''
  );
  const [includeExplanation, setIncludeExplanation] = useState(true);
  const [includeTopic, setIncludeTopic] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [includeAnswerGrid, setIncludeAnswerGrid] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);

  if (!open) return null;

  const activeScope =
    props.kind === 'questions' && props.scopes && props.scopes.length > 0
      ? props.scopes.find((s) => s.id === selectedScopeId) ?? props.scopes[0]
      : null;

  const activeItems =
    props.kind === 'questions' ? (activeScope ? activeScope.items : props.items) : [];

  const hasAnyNotes =
    props.kind === 'questions' && activeItems.some((it) => Boolean(it.note?.trim()));

  const handleConfirmExport = () => {
    if (props.kind === 'theory') {
      exportTheoryGuide({
        title: props.title,
        markdown: props.markdown,
        format,
      });
      onClose();
      return;
    }

    if (activeItems.length === 0) return;

    exportQuestions({
      title: props.title,
      subtitle: activeScope?.subtitle ?? props.subtitle,
      items: activeItems,
      layout,
      format,
      includeExplanation: layout !== 'exam-only' && includeExplanation,
      includeTopic,
      includeNotes: layout !== 'exam-only' && hasAnyNotes && includeNotes,
      includeAnswerGrid: layout === 'separate-key' && includeAnswerGrid,
      shuffleQuestions,
    });
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md print:hidden"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-5 animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white leading-tight">
                Xuất tài liệu sạch
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {props.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean Guarantee Banner */}
        <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/50 text-xs text-emerald-800 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            <strong>Chỉ xuất nội dung thuần:</strong> tự động loại bỏ tên trang web, đường link URL,
            thanh menu, danh sách mục và các nút giao diện.
          </span>
        </div>

        {/* Optional Scope Picker (e.g., Filtered vs All questions) */}
        {props.kind === 'questions' && props.scopes && props.scopes.length > 1 && (
          <div className="space-y-2">
            <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Phạm vi câu hỏi
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {props.scopes.map((sc) => {
                const active = (activeScope?.id ?? '') === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedScopeId(sc.id)}
                    className={`text-left px-3.5 py-2.5 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500 text-indigo-800 dark:text-indigo-200 shadow-xs'
                        : 'bg-slate-50/80 dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">{sc.label}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 text-[11px] tabular-nums shrink-0">
                        {sc.items.length} câu
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Question Layout Picker */}
        {props.kind === 'questions' && (
          <div className="space-y-2">
            <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Bố cục nội dung
            </label>
            <div className="space-y-2">
              {LAYOUT_OPTIONS.map((opt) => {
                const active = layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayout(opt.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500'
                        : 'bg-slate-50/60 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Fine-Grained Checkboxes for Questions */}
        {props.kind === 'questions' && (
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
            {layout !== 'exam-only' && (
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeExplanation}
                  onChange={(e) => setIncludeExplanation(e.target.checked)}
                  className="accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
                />
                Kèm giải thích
              </label>
            )}
            {layout === 'separate-key' && (
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeAnswerGrid}
                  onChange={(e) => setIncludeAnswerGrid(e.target.checked)}
                  className="accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
                />
                Bảng đáp án nhanh
              </label>
            )}
            {layout !== 'exam-only' && hasAnyNotes && (
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                  className="accent-amber-600 w-3.5 h-3.5 cursor-pointer"
                />
                Kèm ghi chú cá nhân
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeTopic}
                onChange={(e) => setIncludeTopic(e.target.checked)}
                className="accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
              />
              Hiện nhãn chuyên đề
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
              />
              Trộn thứ tự câu
            </label>
          </div>
        )}

        {/* Output Format Picker */}
        <div className="space-y-2">
          <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Định dạng file xuất
          </label>
          <div className="grid grid-cols-1 gap-2">
            {FORMAT_OPTIONS.map((opt) => {
              const active = format === opt.id;
              const Icon =
                opt.id === 'pdf' ? Printer : opt.id === 'word' ? FileText : FileCode2;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                    active
                      ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500'
                      : 'bg-slate-50/60 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {opt.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {opt.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleConfirmExport}
            disabled={props.kind === 'questions' && activeItems.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50 text-white shadow-lg shadow-indigo-500/25 transition-all cursor-pointer active:scale-[0.98]"
          >
            {format === 'pdf' ? <Printer className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            {format === 'pdf'
              ? 'Mở in / Lưu PDF'
              : format === 'word'
              ? 'Tải file Word (.doc)'
              : 'Tải file HTML'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
