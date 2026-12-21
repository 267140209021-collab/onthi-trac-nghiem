import { ArrowLeft, ArrowRight, BookMarked, BookOpenText, Flame, Network, Star } from 'lucide-react';
import type { GuideTab, QuizProgress, Subject } from '../types';
import { summarizeProgress } from '../utils/storage';
import { IconBadge } from './IconBadge';

interface SubjectViewProps {
  subject: Subject;
  allProgress: Record<string, QuizProgress>;
  onBack: () => void;
  onSelectSection: (sectionId: string) => void;
  onSelectGuide: (guideId: string, tab?: GuideTab) => void;
}

export function SubjectView({
  subject,
  allProgress,
  onBack,
  onSelectSection,
  onSelectGuide,
}: SubjectViewProps) {
  const accent = subject.color ?? '#4f46e5';
  const totalMindmaps = (subject.guides ?? []).reduce(
    (sum, g) => sum + (g.mindmaps?.length ?? 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <IconBadge icon={subject.icon} color={accent} size="lg" />
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {subject.name}
            </h1>
            {subject.description && (
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {subject.description}
              </p>
            )}
          </div>
        </div>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer self-start sm:self-center shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Đổi môn
        </button>
      </div>

      {subject.guides && subject.guides.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpenText className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            {totalMindmaps > 0
              ? `Tài liệu lý thuyết & Mindmap (${subject.guides.length} mục • ${totalMindmaps} sơ đồ)`
              : `Tài liệu lý thuyết rút gọn (${subject.guides.length} bài)`}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                  className={`group text-left rounded-2xl p-4 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 border ${
                    hasTheory
                      ? 'bg-gradient-to-br from-amber-50/80 to-white dark:from-amber-950/30 dark:to-slate-900 border-amber-200/80 dark:border-amber-800/50 hover:border-amber-400 dark:hover:border-amber-600'
                      : 'bg-gradient-to-br from-teal-50/80 to-white dark:from-teal-950/30 dark:to-slate-900 border-teal-200/80 dark:border-teal-800/50 hover:border-teal-400 dark:hover:border-teal-600'
                  }`}
                >
                  <div>
                    <h3
                      className={`font-bold text-sm sm:text-base text-slate-900 dark:text-white transition-colors ${
                        hasTheory
                          ? 'group-hover:text-amber-700 dark:group-hover:text-amber-400'
                          : 'group-hover:text-teal-700 dark:group-hover:text-teal-400'
                      }`}
                    >
                      {guide.title}
                    </h3>
                    {guide.subtitle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {guide.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                    {hasTheory ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGuide(guide.id, 'theory');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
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

      <div className="space-y-3">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <BookMarked className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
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
                className="group text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition-all cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      Phần {index + 1} • {section.quizzes.length} bộ đề
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      {total} câu hỏi
                    </span>
                  </div>
                  <h3 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {section.name}
                  </h3>
                  {section.description && (
                    <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2">
                      {section.description}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-300">
                      Đã làm <strong>{answered}/{total}</strong>
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {answered > 0 ? `Đúng ${accuracy}%` : 'Chưa làm'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${percent}%`, backgroundColor: accent }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-500" /> {starred}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-orange-500" /> {hard}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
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
