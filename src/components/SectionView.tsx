import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Flame,
  Loader2,
  Network,
  Play,
  RotateCcw,
  Star,
  XCircle,
} from 'lucide-react';
import type {
  FilterType,
  GuideTab,
  Question,
  QuizMeta,
  QuizMode,
  QuizProgress,
  Section,
  Subject,
} from '../types';
import { questionsToExportItems } from '../utils/exportDocument';
import { summarizeProgress } from '../utils/storage';
import { ExportModal } from './ExportModal';

interface SectionViewProps {
  subject: Subject;
  section: Section;
  allProgress: Record<string, QuizProgress>;
  onBack: () => void;
  onStartQuiz: (
    quizId: string,
    options?: { reset?: boolean; initialFilter?: FilterType; mode?: QuizMode }
  ) => void;
  onOpenGuide?: (guideId: string, tab?: GuideTab) => void;
}

export function SectionView({
  subject,
  section,
  allProgress,
  onBack,
  onStartQuiz,
  onOpenGuide,
}: SectionViewProps) {
  const accent = subject.color ?? '#4f46e5';
  const [exportTarget, setExportTarget] = useState<{
    quiz: QuizMeta;
    questions: Question[];
  } | null>(null);
  const [loadingExportId, setLoadingExportId] = useState<string | null>(null);

  const handleOpenExport = async (quiz: QuizMeta) => {
    setLoadingExportId(quiz.id);
    try {
      const url = quiz.file.startsWith('./') ? quiz.file : `./${quiz.file}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Question[];
      setExportTarget({ quiz, questions: data });
    } catch {
      window.alert('Không thể tải dữ liệu bộ đề để xuất file.');
    } finally {
      setLoadingExportId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="surface-card relative overflow-hidden rounded-[28px] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: `linear-gradient(90deg, ${accent}, ${accent}55 70%, transparent)` }}
        />
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            {subject.name}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
            {section.name}
          </h1>
          {section.description && (
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-3xl">
              {section.description}
            </p>
          )}
        </div>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-sm font-semibold bg-slate-100/90 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/60 transition-colors cursor-pointer self-start sm:self-center shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại môn
        </button>
      </div>

      <div className="space-y-4">
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </span>
          Danh sách Bộ đề ({section.quizzes.length})
        </h2>

        <div className="grid grid-cols-1 gap-4">
          {section.quizzes.map((quiz, idx) => {
            const stats = summarizeProgress(allProgress[quiz.id], quiz.questionCount);
            const hasStarted = stats.answered > 0;
            const isCompleted = stats.answered >= stats.total && stats.total > 0;
            const linkedGuide = quiz.guideId
              ? subject.guides?.find((g) => g.id === quiz.guideId)
              : undefined;
            const linkedMindmapCount = linkedGuide?.mindmaps?.length ?? 0;

            return (
              <div
                key={quiz.id}
                className={`surface-card surface-card-interactive relative overflow-hidden rounded-[26px] p-5 sm:p-6 hover:border-indigo-300/90 dark:hover:border-indigo-500/50 ${
                  isCompleted ? 'border-emerald-300/70 dark:border-emerald-500/35' : ''
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-3 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-extrabold bg-slate-900 dark:bg-slate-800 text-white dark:text-slate-200 tabular-nums">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/25">
                        {quiz.questionCount} câu hỏi
                      </span>
                      {quiz.defaultExamMinutes && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/60 dark:border-violet-500/25">
                          <Clock className="w-3 h-3" />
                          {quiz.defaultExamMinutes} phút
                        </span>
                      )}
                      {hasStarted ? (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${
                            isCompleted
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30'
                              : 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-500/30'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isCompleted ? 'Hoàn thành' : `Đã làm ${stats.answered}/${stats.total}`} • Đúng{' '}
                          {stats.accuracy}%
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                          Chưa làm
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display font-extrabold text-lg text-slate-900 dark:text-white leading-snug">
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    {/* Progress bar */}
                    <div className="max-w-xl flex items-center gap-3">
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full progress-shimmer transition-all duration-500"
                          style={{
                            width: `${stats.percent}%`,
                            background: isCompleted
                              ? 'linear-gradient(90deg, #10b981, #14b8a6)'
                              : `linear-gradient(90deg, ${accent}, ${accent}bb)`,
                          }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums w-9 text-right">
                        {stats.percent}%
                      </span>
                    </div>

                    {/* Quick review chips */}
                    {(stats.starredCount > 0 || stats.hardCount > 0 || stats.wrong > 0) && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {stats.starredCount > 0 && (
                          <button
                            onClick={() => onStartQuiz(quiz.id, { initialFilter: 'starred' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/25 transition-colors cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            Ôn {stats.starredCount} câu hay
                          </button>
                        )}
                        {stats.hardCount > 0 && (
                          <button
                            onClick={() => onStartQuiz(quiz.id, { initialFilter: 'hard' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-orange-50 hover:bg-orange-100 dark:bg-orange-500/15 dark:hover:bg-orange-500/25 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-500/25 transition-colors cursor-pointer"
                          >
                            <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500" />
                            Cày {stats.hardCount} câu khó
                          </button>
                        )}
                        {stats.wrong > 0 && (
                          <button
                            onClick={() => onStartQuiz(quiz.id, { initialFilter: 'wrong' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/25 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Sửa {stats.wrong} câu sai
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Primary Actions */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    {linkedGuide && linkedMindmapCount > 0 && onOpenGuide && (
                      <button
                        type="button"
                        onClick={() => onOpenGuide(linkedGuide.id, 'mindmap')}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-2xl font-bold text-sm bg-teal-50 hover:bg-teal-600 hover:text-white dark:bg-teal-500/15 dark:hover:bg-teal-600 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-500/30 transition-all cursor-pointer active:scale-[0.98]"
                      >
                        <Network className="w-4 h-4" />
                        Mindmap ({linkedMindmapCount})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleOpenExport(quiz)}
                      disabled={loadingExportId === quiz.id}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-2xl font-semibold text-sm bg-slate-100/90 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:hover:bg-indigo-500/20 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/60 transition-colors cursor-pointer disabled:opacity-60"
                      title="Xuất bộ đề sạch (PDF A4, Word .doc hoặc HTML) — không dính tên web/URL"
                    >
                      {loadingExportId === quiz.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">Xuất</span>
                    </button>

                    <button
                      onClick={() => onStartQuiz(quiz.id, { mode: 'exam' })}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl font-bold text-sm bg-violet-50 hover:bg-violet-600 hover:text-white dark:bg-violet-500/15 dark:hover:bg-violet-600 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30 transition-all cursor-pointer active:scale-[0.98]"
                      title="Thi thử tính giờ đếm ngược, ẩn đáp án và cắm cờ câu khó"
                    >
                      <Clock className="w-4 h-4" />
                      Thi thử
                    </button>

                    <button
                      onClick={() => onStartQuiz(quiz.id, { mode: 'practice' })}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-lg shadow-indigo-500/25 transition-all cursor-pointer active:scale-[0.98]"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      {hasStarted ? 'Làm tiếp' : 'Ôn tập'}
                    </button>

                    {hasStarted && (
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              'Xóa toàn bộ đáp án đã chọn của đề này để làm lại từ đầu? (Danh sách ⭐ Câu hay và 🔥 Câu khó vẫn được giữ nguyên)'
                            )
                          ) {
                            onStartQuiz(quiz.id, { reset: true });
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1.5 p-3 rounded-2xl font-semibold text-sm bg-slate-100/90 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/60 transition-colors cursor-pointer"
                        title="Làm lại từ đầu"
                        aria-label="Làm lại từ đầu"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {exportTarget && (
        <ExportModal
          open={true}
          onClose={() => setExportTarget(null)}
          kind="questions"
          title={exportTarget.quiz.title}
          subtitle={`${exportTarget.questions.length} câu hỏi`}
          items={questionsToExportItems(
            exportTarget.questions,
            allProgress[exportTarget.quiz.id]?.notes
          )}
          defaultLayout="separate-key"
        />
      )}
    </div>
  );
}
