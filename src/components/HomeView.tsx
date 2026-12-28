import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Flame,
  Layers,
  Play,
  Sparkles,
  Star,
  Target,
} from 'lucide-react';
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
  const grandPercent = grandTotal > 0 ? Math.min(100, Math.round((grandAnswered / grandTotal) * 100)) : 0;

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

  // SVG circular gauge geometry
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (grandAccuracy / 100) * ringC;

  return (
    <div className="space-y-8 animate-fade-up">
      {/* Hero / Overview Bento Banner */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-700 text-white p-6 sm:p-8 shadow-2xl shadow-indigo-600/20 ring-1 ring-white/20">
        {/* Decorative dot grid & ambient glows */}
        <div className="absolute inset-0 hero-dot-grid opacity-30 pointer-events-none" />
        <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-fuchsia-400/25 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-20 w-64 h-64 rounded-full bg-sky-400/25 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Ôn thi thông minh • Thi thử tính giờ • Sổ tay tổng ôn</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              {catalog.appTitle ?? 'Ôn Thi Trắc Nghiệm'}
            </h1>
            <p className="text-indigo-100/95 text-sm sm:text-base leading-relaxed">
              {catalog.appSubtitle ??
                'Chọn môn học bên dưới để luyện tập, thi thử đếm ngược, đọc sơ đồ tư duy và tổng ôn câu sai trước giờ thi.'}
            </p>
          </div>

          {resolvedLast && (
            <div className="bg-white/14 backdrop-blur-xl border border-white/25 rounded-2xl p-4 sm:min-w-[300px] lg:max-w-[340px] flex flex-col gap-3 shadow-lg shadow-black/10">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-indigo-100 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                  Đang học dở
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/15 text-white">
                  {resolvedLast.stats.percent}%
                </span>
              </div>
              <div>
                <div className="font-bold text-sm leading-snug line-clamp-1">
                  {resolvedLast.quiz.title}
                </div>
                <div className="text-xs text-indigo-100/90 mt-1">
                  Đã làm {resolvedLast.stats.answered}/{resolvedLast.stats.total} • Đúng{' '}
                  {resolvedLast.stats.accuracy}%
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden mt-2">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-teal-200 transition-all duration-500"
                    style={{ width: `${resolvedLast.stats.percent}%` }}
                  />
                </div>
              </div>
              <button
                onClick={() => onResumeQuiz(lastQuiz!)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-sm shadow-md transition-all cursor-pointer active:scale-[0.98]"
              >
                <Play className="w-4 h-4 fill-current" />
                Làm tiếp ngay
              </button>
            </div>
          )}
        </div>

        {/* Quick Bento Stats */}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-3 mt-7 pt-6 border-t border-white/15">
          <div className="rounded-2xl bg-white/12 border border-white/15 px-4 py-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs text-indigo-100 font-medium">Tổng đã làm</span>
              <Target className="w-4 h-4 text-sky-200" />
            </div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">
              {grandAnswered}
              <span className="text-xs font-semibold text-indigo-200">/{grandTotal}</span>
            </div>
            <div className="w-full h-1 rounded-full bg-white/20 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-sky-300"
                style={{ width: `${grandPercent}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl bg-white/12 border border-white/15 px-4 py-3.5 backdrop-blur-md flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-indigo-100 font-medium">Tỷ lệ đúng</div>
              <div className="text-2xl font-extrabold mt-1 flex items-center gap-1.5 tabular-nums">
                {grandAccuracy}%
              </div>
              <div className="text-[11px] text-emerald-200 font-medium mt-0.5 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> {grandCorrect} câu đúng
              </div>
            </div>
            <svg className="w-14 h-14 -rotate-90 shrink-0 hidden sm:block" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r={ringR}
                fill="none"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="5"
              />
              <circle
                cx="32"
                cy="32"
                r={ringR}
                fill="none"
                stroke="#6ee7b7"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringOffset}
              />
            </svg>
          </div>

          <div className="rounded-2xl bg-white/12 border border-white/15 px-4 py-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs text-indigo-100 font-medium">Câu hay nên ôn</span>
              <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
            </div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">{grandStarred}</div>
            <div className="text-[11px] text-amber-100/80 mt-0.5">Đánh dấu nổi bật</div>
          </div>

          <div className="rounded-2xl bg-white/12 border border-white/15 px-4 py-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs text-indigo-100 font-medium">Câu khó cần cày</span>
              <Flame className="w-4 h-4 text-orange-300 fill-orange-300" />
            </div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">{grandHard}</div>
            <div className="text-[11px] text-orange-100/80 mt-0.5">Ưu tiên ôn kỹ</div>
          </div>
        </div>
      </section>

      {/* Subject Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            Danh sách Môn học ({catalog.subjects.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                  className="surface-card group relative overflow-hidden text-left rounded-3xl p-6 hover:shadow-xl hover:-translate-y-1 hover:border-indigo-300/90 dark:hover:border-indigo-500/50 transition-all duration-200 flex flex-col justify-between gap-5 cursor-pointer"
                >
                  {/* Top accent gradient hairline */}
                  <div
                    className="absolute inset-x-0 top-0 h-1 opacity-85 group-hover:opacity-100 transition-opacity"
                    style={{
                      background: `linear-gradient(90deg, ${accent}, ${accent}88, transparent)`,
                    }}
                  />

                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <IconBadge icon={subject.icon} color={accent} size="lg" />
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-100/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/60">
                          {subject.sections.length} phần • {quizCount} đề
                        </span>
                        {subject.guides && subject.guides.length > 0 && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50">
                            Có Lý thuyết & Mindmap
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-extrabold text-xl text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {subject.name}
                      </h3>
                      {subject.description && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                          {subject.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3.5 pt-4 border-t border-slate-200/70 dark:border-slate-800/80">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-600 dark:text-slate-300">
                        Tiến độ:{' '}
                        <strong className="text-slate-900 dark:text-white tabular-nums">
                          {answered}/{total} câu
                        </strong>{' '}
                        <span className="text-slate-400">({percent}%)</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          answered > 0
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {answered > 0 ? `Đúng ${accuracy}%` : 'Chưa bắt đầu'}
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden p-0.5">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${percent}%`,
                          background: `linear-gradient(90deg, ${accent}, ${accent}cc)`,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400/30" /> {starred}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500/20" /> {hard}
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
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-xs bg-rose-50 hover:bg-rose-600 hover:text-white dark:bg-rose-500/15 dark:hover:bg-rose-600 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30 transition-colors cursor-pointer"
                            title="Mở Sổ tay tổng ôn toàn bộ câu sai, câu khó & câu hay"
                          >
                            <BookOpenCheck className="w-3.5 h-3.5" />
                            Tổng ôn ({reviewCount})
                          </button>
                        )}
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-xs bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                          Vào học <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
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
