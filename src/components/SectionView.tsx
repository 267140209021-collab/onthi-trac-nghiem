import { ArrowLeft, CheckCircle2, Clock, FileText, Flame, Network, Play, RotateCcw, Star, XCircle } from 'lucide-react';
import type { FilterType, GuideTab, QuizMode, QuizProgress, Section, Subject } from '../types';
import { summarizeProgress } from '../utils/storage';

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            {subject.name}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {section.name}
          </h1>
          {section.description && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{section.description}</p>
          )}
        </div>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer self-start sm:self-center shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại môn
        </button>
      </div>

      <div className="space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Danh sách Bộ đề ({section.quizzes.length})
        </h2>

        <div className="grid grid-cols-1 gap-4">
          {section.quizzes.map((quiz) => {
            const stats = summarizeProgress(allProgress[quiz.id], quiz.questionCount);
            const hasStarted = stats.answered > 0;
            const linkedGuide = quiz.guideId
              ? subject.guides?.find((g) => g.id === quiz.guideId)
              : undefined;
            const linkedMindmapCount = linkedGuide?.mindmaps?.length ?? 0;

            return (
              <div
                key={quiz.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                        {quiz.questionCount} câu hỏi
                      </span>
                      {hasStarted ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã làm {stats.answered}/{stats.total} • Đúng {stats.accuracy}%
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          Chưa làm
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-bold text-lg text-slate-900 dark:text-white">
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    {/* Progress bar */}
                    <div className="max-w-xl">
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${stats.percent}%`, backgroundColor: accent }}
                        />
                      </div>
                    </div>

                    {/* Quick review chips */}
                    {(stats.starredCount > 0 || stats.hardCount > 0 || stats.wrong > 0) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {stats.starredCount > 0 && (
                          <button
                            onClick={() => onStartQuiz(quiz.id, { initialFilter: 'starred' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50 transition-colors cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            Ôn {stats.starredCount} câu hay
                          </button>
                        )}
                        {stats.hardCount > 0 && (
                          <button
                            onClick={() => onStartQuiz(quiz.id, { initialFilter: 'hard' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/40 dark:hover:bg-orange-950/70 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/50 transition-colors cursor-pointer"
                          >
                            <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500" />
                            Cày {stats.hardCount} câu khó
                          </button>
                        )}
                        {stats.wrong > 0 && (
                          <button
                            onClick={() => onStartQuiz(quiz.id, { initialFilter: 'wrong' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/50 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Sửa {stats.wrong} câu sai
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Primary Actions */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                    {linkedGuide && linkedMindmapCount > 0 && onOpenGuide && (
                      <button
                        type="button"
                        onClick={() => onOpenGuide(linkedGuide.id, 'mindmap')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl font-semibold text-sm bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-950/80 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60 transition-colors cursor-pointer"
                      >
                        <Network className="w-4 h-4" />
                        Mindmap ({linkedMindmapCount})
                      </button>
                    )}

                    <button
                      onClick={() => onStartQuiz(quiz.id, { mode: 'exam' })}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl font-semibold text-sm bg-violet-600 hover:bg-violet-700 text-white shadow-sm shadow-violet-500/20 transition-colors cursor-pointer"
                      title="Thi thử tính giờ đếm ngược, ẩn đáp án và cắm cờ câu khó"
                    >
                      <Clock className="w-4 h-4" />
                      Thi thử
                    </button>

                    <button
                      onClick={() => onStartQuiz(quiz.id, { mode: 'practice' })}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/20 transition-colors cursor-pointer"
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
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl font-semibold text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Làm lại
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
