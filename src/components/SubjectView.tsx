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

  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const ringOff = ringC - (overview.percent / 100) * ringC;

  return (
    <div className="space-y-7 animate-fade-up">
      {/* Elevated Subject Hero */}
      <div className="surface-card relative overflow-hidden rounded-[28px] p-6 sm:p-7">
        <div
          className="absolute -top-24 -right-16 w-72 h-72 rounded-full blur-3xl opacity-20 pointer-events-none"
          style={{ backgroundColor: accent }}
        />
        <div
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: `linear-gradient(90deg, ${accent}, ${accent}55 70%, transparent)` }}
        />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <IconBadge icon={subject.icon} color={accent} size="lg" />
            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                {subject.name}
              </h1>
              {subject.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
                  {subject.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/60">
                  {subject.sections.length} phần • {overview.quizCount} bộ đề
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/25 tabular-nums">
                  {overview.totalAnswered}/{overview.totalQuestions} câu
                </span>
                {overview.totalAnswered > 0 && (
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-500/25">
                    Đúng {overview.accuracy}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 self-start md:self-center shrink-0">
            <div className="relative w-16 h-16 flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={ringR}
                  fill="none"
                  className="stroke-slate-100 dark:stroke-slate-800"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringR}
                  fill="none"
                  stroke={accent}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOff}
                />
              </svg>
              <span className="absolute text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                {overview.percent}%
              </span>
            </div>

            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-sm font-semibold bg-slate-100/90 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/60 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Đổi môn
            </button>
          </div>
        </div>
      </div>

      {/* Pre-exam Review Hub Executive Card */}
      <section className="surface-card relative overflow-hidden rounded-[26px] p-5 sm:p-6 border-rose-200/80 dark:border-rose-500/25">
        <div className="absolute -right-14 -bottom-14 w-56 h-56 rounded-full bg-gradient-to-br from-rose-400/20 to-amber-400/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <span className="w-6 h-6 rounded-lg bg-rose-100 dark:bg-rose-500/20 flex items-center justify-center">
                <BookOpenCheck className="w-3.5 h-3.5" />
              </span>
              Sổ tay Tổng ôn trước giờ thi • Tự động gom toàn môn
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Đọc lướt siêu nhanh đáp án đúng + giải thích, che đáp án tự nhẩm, luyện nhanh câu hay sai hoặc xuất PDF.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/30">
                <XCircle className="w-3.5 h-3.5" /> {overview.wrong} từng sai
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-500/30">
                <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500" /> {overview.hard} câu khó
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30">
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
            Mở Sổ tay ({overview.uniqueTotal} câu)
          </button>
        </div>
      </section>

      {/* Study Guides & Mindmaps */}
      {subject.guides && subject.guides.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <BookOpenText className="w-4 h-4" />
              </span>
              {totalMindmaps > 0 ? 'Lý thuyết & Sơ đồ tư duy' : 'Tài liệu lý thuyết rút gọn'}
            </h2>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/25">
                {subject.guides.length} mục
              </span>
              {totalMindmaps > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-500/25">
                  {totalMindmaps} sơ đồ
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {subject.guides.map((guide, idx) => {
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
                  className="surface-card surface-card-interactive group relative overflow-hidden text-left rounded-2xl p-4 sm:p-5 cursor-pointer flex flex-col justify-between gap-4 hover:border-amber-400/80 dark:hover:border-amber-500/50"
                >
                  <div
                    className={`absolute inset-x-0 top-0 h-[2.5px] ${
                      mmCount > 0
                        ? 'bg-gradient-to-r from-amber-500 via-teal-500 to-emerald-400'
                        : 'bg-gradient-to-r from-amber-500 to-orange-400'
                    }`}
                  />
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 tabular-nums">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                      {mmCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-500/25">
                          <Network className="w-3 h-3" />
                          {mmCount} sơ đồ
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
                      {guide.title}
                    </h3>
                    {guide.subtitle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {guide.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/60 dark:border-slate-800/80">
                    {hasTheory ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGuide(guide.id, 'theory');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Đọc lý thuyết <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-teal-700/80 dark:text-teal-300/80">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-all cursor-pointer active:scale-[0.97]"
                      >
                        <Network className="w-3.5 h-3.5" />
                        Xem Mindmap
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
      <div className="space-y-4">
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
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
                className="surface-card surface-card-interactive group text-left rounded-[26px] p-5 sm:p-6 hover:border-indigo-300/90 dark:hover:border-indigo-500/50 cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/25">
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <span className="opacity-40">•</span>
                      <span>{section.quizzes.length} bộ đề</span>
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-bold tabular-nums">
                      {total} câu hỏi
                    </span>
                  </div>
                  <h3 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors leading-snug">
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
                      Đã làm <strong className="tabular-nums">{answered}/{total}</strong>{' '}
                      <span className="text-slate-400">({percent}%)</span>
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
                      className="h-full rounded-full progress-shimmer transition-all duration-500"
                      style={{
                        width: `${percent}%`,
                        background: `linear-gradient(90deg, ${accent}, ${accent}bb)`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Star className="w-3.5 h-3.5 text-amber-500" /> {starred}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Flame className="w-3.5 h-3.5 text-orange-500" /> {hard}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                      Mở bộ đề <ArrowRight className="w-3.5 h-3.5" />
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
