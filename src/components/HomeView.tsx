import { ArrowRight, BookOpenCheck, CheckCircle2, Flame, Layers, Play, Star, Target } from 'lucide-react';
import type { Catalog, LastQuizRef, QuizProgress, Subject } from '../types';
import { summarizeProgress } from '../utils/storage';
import { IconBadge } from './IconBadge';

interface HomeViewProps {
  catalog: Catalog;
  allProgress: Record<string, QuizProgress>;
  lastQuiz?: LastQuizRef;
  onSelectSubject: (subjectId: string) => void;
  onOpenReview: (subjectId: string) => void;
  onResumeQuiz: (ref: LastQuizRef) => void;
}

export function HomeView({
  catalog,
  allProgress,
  lastQuiz,
  onSelectSubject,
  onOpenReview,
  onResumeQuiz,
}: HomeViewProps) {
  let grandTotal = 0;
  let grandAnswered = 0;
  let grandCorrect = 0;
  let grandStarred = 0;
  let grandHard = 0;

  const subjectCards = catalog.subjects.map((subject: Subject) => {
    let total = 0;
    let answered = 0;
    let correct = 0;
    let starred = 0;
    let hard = 0;
    let reviewCount = 0;
    let quizCount = 0;

    for (const section of subject.sections) {
      for (const quiz of section.quizzes) {
        quizCount++;
        const prog = allProgress[quiz.id];
        const s = summarizeProgress(prog, quiz.questionCount);
        total += s.total;
        answered += s.answered;
        correct += s.correct;
        starred += s.starredCount;
        hard += s.hardCount;
        if (prog) {
          const uniq = new Set<number>([...prog.starred, ...prog.hard]);
          for (const idStr of Object.keys(prog.answers)) {
            const id = Number(idStr);
            if (prog.correctMap[id] === false) uniq.add(id);
          }
          reviewCount += uniq.size;
        }
      }
    }

    grandTotal += total;
    grandAnswered += answered;
    grandCorrect += correct;
    grandStarred += starred;
    grandHard += hard;

    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    const percent = total > 0 ? Math.min(100, Math.round((answered / total) * 100)) : 0;

    return { subject, total, answered, correct, accuracy, percent, starred, hard, reviewCount, quizCount };
  });

  const grandAccuracy = grandAnswered > 0 ? Math.round((grandCorrect / grandAnswered) * 100) : 0;

  // Resolve last quiz metadata if available
  const resolvedLast = (() => {
    if (!lastQuiz) return null;
    const sub = catalog.subjects.find((s) => s.id === lastQuiz.subjectId);
    const sec = sub?.sections.find((s) => s.id === lastQuiz.sectionId);
    const quiz = sec?.quizzes.find((q) => q.id === lastQuiz.quizId);
    if (!sub || !sec || !quiz) return null;
    const stats = summarizeProgress(allProgress[quiz.id], quiz.questionCount);
    return { sub, sec, quiz, stats };
  })();

  return (
    <div className="space-y-8">
      {/* Hero / Overview Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 text-white p-6 sm:p-8 shadow-xl shadow-indigo-500/15">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-14 w-48 h-48 rounded-full bg-violet-400/20 blur-2xl pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-medium backdrop-blur-sm">
              <Target className="w-3.5 h-3.5" />
              <span>Ôn thi thông minh • Lưu tiến trình tự động</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {catalog.appTitle ?? 'Ôn Thi Trắc Nghiệm'}
            </h1>
            <p className="text-indigo-100 text-sm sm:text-base leading-relaxed">
              {catalog.appSubtitle ??
                'Chọn môn học bên dưới để bắt đầu luyện tập, đánh dấu câu hay/câu khó và theo dõi tiến độ từng chương.'}
            </p>
          </div>

          {resolvedLast && (
            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-4 sm:min-w-[280px] flex flex-col gap-3">
              <div className="text-xs uppercase tracking-wider text-indigo-100 font-semibold">
                Đang học dở
              </div>
              <div>
                <div className="font-bold text-sm line-clamp-1">{resolvedLast.quiz.title}</div>
                <div className="text-xs text-indigo-100 mt-0.5">
                  Đã làm {resolvedLast.stats.answered}/{resolvedLast.stats.total} • Đúng{' '}
                  {resolvedLast.stats.accuracy}%
                </div>
              </div>
              <button
                onClick={() => onResumeQuiz(lastQuiz!)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Làm tiếp ngay
              </button>
            </div>
          )}
        </div>

        {/* Quick stats */}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-white/15">
          <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-indigo-100">Tổng đã làm</div>
            <div className="text-xl font-bold mt-0.5">
              {grandAnswered}
              <span className="text-sm font-normal text-indigo-200">/{grandTotal}</span>
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-indigo-100">Tỷ lệ đúng</div>
            <div className="text-xl font-bold mt-0.5 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              {grandAccuracy}%
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-indigo-100">Câu hay nên ôn</div>
            <div className="text-xl font-bold mt-0.5 flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
              {grandStarred}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-indigo-100">Câu khó cần cày</div>
            <div className="text-xl font-bold mt-0.5 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-300 fill-orange-300" />
              {grandHard}
            </div>
          </div>
        </div>
      </section>

      {/* Subject Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Danh sách Môn học ({catalog.subjects.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {subjectCards.map(
            ({ subject, total, answered, accuracy, percent, starred, hard, reviewCount, quizCount }) => {
              const accent = subject.color ?? '#4f46e5';
              return (
                <div
                  key={subject.id}
                  onClick={() => onSelectSubject(subject.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSubject(subject.id);
                    }
                  }}
                  className="group text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 shadow-sm hover:shadow-lg hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all duration-200 flex flex-col justify-between gap-5 cursor-pointer"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <IconBadge icon={subject.icon} color={accent} size="md" />
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {subject.sections.length} chương • {quizCount} đề
                      </span>
                    </div>

                    <div>
                      <h3 className="font-bold text-lg text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {subject.name}
                      </h3>
                      {subject.description && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                          {subject.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-600 dark:text-slate-300">
                        Đã làm{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {answered}/{total}
                        </strong>
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {answered > 0 ? `Đúng ${accuracy}%` : 'Chưa bắt đầu'}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${percent}%`, backgroundColor: accent }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-amber-500" /> {starred}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5 text-orange-500" /> {hard}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {reviewCount > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenReview(subject.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-xs bg-rose-50 hover:bg-rose-600 hover:text-white dark:bg-rose-950/60 dark:hover:bg-rose-600 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 transition-colors cursor-pointer"
                            title="Mở Sổ tay tổng ôn toàn bộ câu sai, câu khó & câu hay"
                          >
                            <BookOpenCheck className="w-3.5 h-3.5" />
                            Tổng ôn ({reviewCount})
                          </button>
                        )}
                        <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                          Vào học <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      </section>
    </div>
  );
}
