import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpenCheck,
  BookOpenText,
  Flame,
  Network,
  Star,
  XCircle,
} from 'lucide-react';
import type { GuideTab, QuizProgress, Subject } from '../types';
import { summarizeProgress } from '../utils/storage';
import { IconBadge } from './IconBadge';

interface SubjectViewProps {
  subject: Subject;
  allProgress: Record<string, QuizProgress>;
  onBack: () => void;
  onSelectSection: (sectionId: string) => void;
  onSelectGuide: (guideId: string, tab?: GuideTab) => void;
  onOpenReview: () => void;
}

export function SubjectView({
  subject,
  allProgress,
  onBack,
  onSelectSection,
  onSelectGuide,
  onOpenReview,
}: SubjectViewProps) {
  const accent = subject.color ?? '#4f46e5';
  const totalMindmaps = (subject.guides ?? []).reduce(
    (sum, g) => sum + (g.mindmaps?.length ?? 0),
    0
  );

  // Aggregate subject overview + unique review items (wrong / hard / starred)
  const overview = (() => {
    let totalQuestions = 0;
    let totalAnswered = 0;
    let totalCorrect = 0;
    let quizCount = 0;
    let wrong = 0;
    let hard = 0;
    let starred = 0;
    let uniqueTotal = 0;

    for (const sec of subject.sections) {
      for (const q of sec.quizzes) {
        quizCount++;
        const prog = allProgress[q.id];
        const s = summarizeProgress(prog, q.questionCount);
        totalQuestions += s.total;
        totalAnswered += s.answered;
        totalCorrect += s.correct;

        if (!prog) continue;
        const uniqueIds = new Set<number>();
        for (const idStr of Object.keys(prog.answers)) {
          const id = Number(idStr);
          if (prog.correctMap[id] === false) {
            wrong++;
            uniqueIds.add(id);
          }
        }
        for (const id of prog.hard) {
          hard++;
          uniqueIds.add(id);
        }
        for (const id of prog.starred) {
          starred++;
          uniqueIds.add(id);
        }
        uniqueTotal += uniqueIds.size;
      }
    }
    const percent =
      totalQuestions > 0 ? Math.min(100, Math.round((totalAnswered / totalQuestions) * 100)) : 0;
    const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
    return {
      totalQuestions,
      totalAnswered,
      quizCount,
      percent,
      accuracy,
      wrong,
      hard,
      starred,
      uniqueTotal,
    };
  })();

  return (
    <div className="space-y-7 animate-fade-up">
      {/* Elevated Subject Header */}
      <div className="surface-card relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div
          className="absolute -top-20 -right-16 w-64 h-64 rounded-full blur-3xl opacity-15 pointer-events-none"
          style={{ backgroundColor: accent }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <IconBadge icon={subject.icon} color={accent} size="lg" />
            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                {subject.name}
              </h1>
              {subject.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
                  {subject.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200">
                  {subject.sections.length} phần • {overview.quizCount} bộ đề
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                  Đã làm {overview.totalAnswered}/{overview.totalQuestions} ({overview.percent}%)
                </span>
                {overview.totalAnswered > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    Đúng {overview.accuracy}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer self-start sm:self-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Đổi môn
          </button>
        </div>
      </div>

      {/* Pre-exam Review Hub Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-rose-50 via-orange-50/90 to-amber-50 dark:from-rose-950/45 dark:via-orange-950/35 dark:to-amber-950/30 border border-orange-200/80 dark:border-orange-500/25 p-5 sm:p-6 shadow-sm">
        <div className="absolute -right-10 -bottom-10 w-44 h-44 rounded-full bg-orange-300/20 dark:bg-orange-500/10 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <BookOpenCheck className="w-4 h-4" />
              Sổ tay Tổng ôn trước giờ thi • Tự động gom toàn môn
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Đọc lướt siêu nhanh đáp án đúng + giải thích, che đáp án tự nhẩm, luyện nhanh câu hay sai hoặc xuất PDF.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs font-bold">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/85 dark:bg-slate-900/75 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/30 shadow-xs">
                <XCircle className="w-3.5 h-3.5" /> {overview.wrong} từng sai
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/85 dark:bg-slate-900/75 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-500/30 shadow-xs">
                <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500" /> {overview.hard} câu khó
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/85 dark:bg-slate-900/75 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30 shadow-xs">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" /> {overview.starred} câu hay
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenReview}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm bg-gradient-to-r from-rose-600 via-orange-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white shadow-lg shadow-rose-500/25 transition-all cursor-pointer active:scale-[0.98] shrink-0 self-start md:self-center"
          >
            <BookOpenCheck className="w-4 h-4" />
            Mở Sổ tay đọc lại ({overview.uniqueTotal} câu)
          </button>
        </div>
      </section>

      {/* Study Guides & Mindmaps */}
      {subject.guides && subject.guides.length > 0 && (
        <div className="space-y-3.5">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <BookOpenText className="w-4 h-4" />
            </span>
            {totalMindmaps > 0
              ? `Tài liệu lý thuyết & Mindmap (${subject.guides.length} mục • ${totalMindmaps} sơ đồ)`
              : `Tài liệu lý thuyết rút gọn (${subject.guides.length} bài)`}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {subject.guides.map((guide) => {
              const mmCount = guide.mindmaps?.length ?? 0;
              const hasTheory = Boolean(guide.file);
              const defaultTab: GuideTab = hasTheory ? 'theory' : 'mindmap';

              return (
                <div
                  key={guide.id}
                  onClick={() => onSelectGuide(guide.id, defaultTab)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectGuide(guide.id, defaultTab);
                    }
                  }}
                  className={`group text-left rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between gap-3.5 border backdrop-blur-sm ${
                    hasTheory
                      ? 'bg-gradient-to-br from-amber-50/85 via-white/95 to-white dark:from-amber-950/30 dark:via-slate-900/90 dark:to-slate-900/90 border-amber-200/80 dark:border-amber-500/25 hover:border-amber-400 dark:hover:border-amber-500/60'
                      : 'bg-gradient-to-br from-teal-50/85 via-white/95 to-white dark:from-teal-950/30 dark:via-slate-900/90 dark:to-slate-900/90 border-teal-200/80 dark:border-teal-500/25 hover:border-teal-400 dark:hover:border-teal-500/60'
                  }`}
                >
                  <div>
                    <h3
                      className={`font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white leading-snug transition-colors ${
                        hasTheory
                          ? 'group-hover:text-amber-700 dark:group-hover:text-amber-400'
                          : 'group-hover:text-teal-700 dark:group-hover:text-teal-400'
                      }`}
                    >
                      {guide.title}
                    </h3>
                    {guide.subtitle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                        {guide.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/80">
                    {hasTheory ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGuide(guide.id, 'theory');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Đọc tóm tắt <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[11px] font-medium text-teal-700/80 dark:text-teal-300/80">
                        Bộ sơ đồ tư duy
                      </span>
                    )}

                    {mmCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGuide(guide.id, 'mindmap');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-600/10 hover:bg-teal-600 hover:text-white dark:bg-teal-500/15 dark:hover:bg-teal-600 text-teal-700 dark:text-teal-300 border border-teal-500/25 transition-colors cursor-pointer"
                      >
                        <Network className="w-3.5 h-3.5" />
                        Mindmap ({mmCount})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sections Grid */}
      <div className="space-y-3.5">
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <BookMarked className="w-4 h-4" />
          </span>
          Các Chương / Phần ({subject.sections.length})
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {subject.sections.map((section, index) => {
            let total = 0;
            let answered = 0;
            let correct = 0;
            let starred = 0;
            let hard = 0;

            for (const q of section.quizzes) {
              const s = summarizeProgress(allProgress[q.id], q.questionCount);
              total += s.total;
              answered += s.answered;
              correct += s.correct;
              starred += s.starredCount;
              hard += s.hardCount;
            }

            const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
            const percent = total > 0 ? Math.min(100, Math.round((answered / total) * 100)) : 0;

            return (
              <button
                key={section.id}
                onClick={() => onSelectSection(section.id)}
                className="surface-card group text-left rounded-3xl p-5 sm:p-6 hover:shadow-xl hover:-translate-y-0.5 hover:border-indigo-300/90 dark:hover:border-indigo-500/50 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/25">
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <span className="opacity-40">•</span>
                      <span>{section.quizzes.length} bộ đề</span>
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                      {total} câu hỏi
                    </span>
                  </div>
                  <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-snug">
                    {section.name}
                  </h3>
                  {section.description && (
                    <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {section.description}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 pt-3.5 border-t border-slate-200/60 dark:border-slate-800/80">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-300">
                      Đã làm <strong className="tabular-nums">{answered}/{total}</strong>
                    </span>
                    <span
                      className={`font-bold ${
                        answered > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {answered > 0 ? `Đúng ${accuracy}%` : 'Chưa làm'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${percent}%`,
                        background: `linear-gradient(90deg, ${accent}, ${accent}cc)`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-500" /> {starred}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-orange-500" /> {hard}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                      Xem đề <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
