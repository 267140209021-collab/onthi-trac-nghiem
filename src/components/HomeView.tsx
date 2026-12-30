import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  BookOpenText,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  Layers,
  Network,
  Play,
  Search,
  Sparkles,
  Star,
  Target,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  Catalog,
  GuideTab,
  LastQuizRef,
  QuizMode,
  QuizProgress,
  StudyActivityLog,
  Subject,
} from '../types';
import { summarizeProgress } from '../utils/storage';
import { IconBadge } from './IconBadge';
import { StudyMomentumBar } from './StudyMomentumBar';

interface HomeViewProps {
  catalog: Catalog;
  allProgress: Record<string, QuizProgress>;
  activity: StudyActivityLog;
  settings: AppSettings;
  lastQuiz?: LastQuizRef;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenPomodoro: () => void;
  onSelectSubject: (subjectId: string) => void;
  onOpenReview: (subjectId: string) => void;
  onOpenGuide: (subjectId: string, guideId: string, tab?: GuideTab) => void;
  onJumpToQuiz: (subjectId: string, sectionId: string, quizId: string, mode?: QuizMode) => void;
  onResumeQuiz: (ref: LastQuizRef) => void;
}

interface SearchHit {
  key: string;
  kind: 'quiz' | 'guide' | 'mindmap';
  title: string;
  subtitle: string;
  subjectName: string;
  badge: string;
  onOpen: () => void;
}

function getVietnameseGreeting(): { text: string; hint: string } {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) {
    return { text: 'Chào buổi sáng', hint: 'Khởi động nhẹ nhàng với 15–20 câu nhé!' };
  }
  if (hour >= 11 && hour < 14) {
    return { text: 'Chào buổi trưa', hint: 'Ôn nhanh vài sơ đồ tư duy cho nhớ sâu.' };
  }
  if (hour >= 14 && hour < 18) {
    return { text: 'Chào buổi chiều', hint: 'Khung giờ vàng để luyện đề & thi thử.' };
  }
  if (hour >= 18 && hour < 22) {
    return { text: 'Chào buổi tối', hint: 'Sẵn sàng bứt phá điểm cao kỳ thi sắp tới!' };
  }
  return { text: 'Cày đêm bền bỉ', hint: 'Tổng ôn câu sai + đọc sơ đồ rồi nghỉ ngơi sớm nhé!' };
}

function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export function HomeView({
  catalog,
  allProgress,
  activity,
  settings,
  lastQuiz,
  onUpdateSettings,
  onOpenPomodoro,
  onSelectSubject,
  onOpenReview,
  onOpenGuide,
  onJumpToQuiz,
  onResumeQuiz,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const greeting = useMemo(() => getVietnameseGreeting(), []);

  let grandTotal = 0;
  let grandAnswered = 0;
  let grandCorrect = 0;
  let grandStarred = 0;
  let grandHard = 0;
  let grandMindmaps = 0;

  const subjectCards = catalog.subjects.map((subject: Subject) => {
    let total = 0;
    let answered = 0;
    let correct = 0;
    let starred = 0;
    let hard = 0;
    let reviewCount = 0;
    let quizCount = 0;
    const mindmapCount = (subject.guides ?? []).reduce(
      (sum, g) => sum + (g.mindmaps?.length ?? 0),
      0
    );
    grandMindmaps += mindmapCount;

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

    return {
      subject,
      total,
      answered,
      correct,
      accuracy,
      percent,
      starred,
      hard,
      reviewCount,
      quizCount,
      mindmapCount,
    };
  });

  const grandAccuracy = grandAnswered > 0 ? Math.round((grandCorrect / grandAnswered) * 100) : 0;
  const grandPercent =
    grandTotal > 0 ? Math.min(100, Math.round((grandAnswered / grandTotal) * 100)) : 0;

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

  // Instant Global Search hits
  const searchHits = useMemo<SearchHit[]>(() => {
    const qNorm = normalizeSearch(query.trim());
    if (!qNorm) return [];
    const results: SearchHit[] = [];

    for (const sub of catalog.subjects) {
      const subName = sub.shortName ?? sub.name;
      for (const g of sub.guides ?? []) {
        const hay = normalizeSearch(`${sub.name} ${g.title} ${g.subtitle ?? ''}`);
        if (hay.includes(qNorm) && g.file) {
          results.push({
            key: `guide-${sub.id}-${g.id}`,
            kind: 'guide',
            title: g.title,
            subtitle: g.subtitle ?? 'Lý thuyết rút gọn bám sát vở học',
            subjectName: subName,
            badge: 'Lý thuyết',
            onOpen: () => onOpenGuide(sub.id, g.id, 'theory'),
          });
        }
        if (g.mindmaps && g.mindmaps.length > 0) {
          const mmHay = normalizeSearch(
            `${sub.name} ${g.title} mindmap so do tu duy ${g.mindmaps.map((m) => m.title).join(' ')}`
          );
          if (mmHay.includes(qNorm)) {
            results.push({
              key: `mm-${sub.id}-${g.id}`,
              kind: 'mindmap',
              title: `Mindmap: ${g.title}`,
              subtitle: `${g.mindmaps.length} sơ đồ tư duy trực quan`,
              subjectName: subName,
              badge: `${g.mindmaps.length} Mindmap`,
              onOpen: () => onOpenGuide(sub.id, g.id, 'mindmap'),
            });
          }
        }
      }

      for (const sec of sub.sections) {
        for (const quiz of sec.quizzes) {
          const hay = normalizeSearch(
            `${sub.name} ${sec.name} ${quiz.title} ${quiz.description ?? ''}`
          );
          if (hay.includes(qNorm)) {
            results.push({
              key: `quiz-${quiz.id}`,
              kind: 'quiz',
              title: quiz.title,
              subtitle: sec.name,
              subjectName: subName,
              badge: `${quiz.questionCount} câu`,
              onOpen: () => onJumpToQuiz(sub.id, sec.id, quiz.id, 'practice'),
            });
          }
        }
      }
    }
    return results.slice(0, 8);
  }, [catalog.subjects, onJumpToQuiz, onOpenGuide, query]);

  // SVG circular gauge geometry
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (grandAccuracy / 100) * ringC;

  return (
    <div className="space-y-7 animate-fade-up">
      {/* Editorial Bento Hero Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Luminous Study Studio Welcome + Instant Search */}
        <div className="lg:col-span-7 surface-card relative overflow-hidden rounded-[28px] p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="absolute -right-20 -top-20 w-64 h-64 rounded-full bg-indigo-500/12 dark:bg-indigo-500/18 blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -bottom-24 w-56 h-56 rounded-full bg-sky-400/12 dark:bg-cyan-500/12 blur-3xl pointer-events-none" />

          <div className="relative space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-300" />
                {greeting.text}
              </span>
              {grandMindmaps > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-50 dark:bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-500/25">
                  <Network className="w-3 h-3" />
                  {grandMindmaps} sơ đồ tư duy
                </span>
              )}
            </div>

            <div>
              <h1 className="text-2xl sm:text-[34px] font-extrabold tracking-tight leading-[1.18] text-slate-900 dark:text-white">
                {catalog.appTitle ?? 'Ôn Thi Trắc Nghiệm'}
              </h1>
              <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-[15px] leading-relaxed mt-2 max-w-xl">
                {greeting.hint}{' '}
                <span className="hidden sm:inline">
                  Luyện đề tập trung, thi thử bấm giờ, xem mindmap và tổng ôn câu sai ngay trên 1 không gian.
                </span>
              </p>
            </div>
          </div>

          {/* Instant Global Search Bar */}
          <div className="relative z-20">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm nhanh bộ đề, lý thuyết, mindmap (VD: thừa kế, lao động, đề cuối kì)..."
                className="w-full pl-10 pr-10 py-3 rounded-2xl text-sm bg-slate-50/90 dark:bg-slate-900/80 border border-slate-200/90 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {query.trim() && (
              <div className="mt-2.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/90 dark:border-slate-700/80 shadow-xl overflow-hidden animate-scale-in">
                {searchHits.length === 0 ? (
                  <div className="px-4 py-5 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Không tìm thấy đề hoặc tài liệu khớp với &ldquo;{query.trim()}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-72 overflow-y-auto">
                    {searchHits.map((hit) => (
                      <button
                        key={hit.key}
                        type="button"
                        onClick={() => {
                          setQuery('');
                          hit.onOpen();
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              hit.kind === 'mindmap'
                                ? 'bg-teal-100 dark:bg-teal-500/15 text-teal-600 dark:text-teal-300'
                                : hit.kind === 'guide'
                                ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                : 'bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                            }`}
                          >
                            {hit.kind === 'mindmap' ? (
                              <Network className="w-4 h-4" />
                            ) : hit.kind === 'guide' ? (
                              <BookOpenText className="w-4 h-4" />
                            ) : (
                              <FileText className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-300">
                              {hit.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {hit.subjectName} • {hit.subtitle}
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {hit.badge}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Obsidian Spotlight Card (Continue Studying OR Overall Mastery) */}
        <div className="lg:col-span-5 relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0f172a] via-[#172038] to-[#1e1b4b] text-white p-6 sm:p-7 shadow-2xl shadow-indigo-950/25 ring-1 ring-white/15 flex flex-col justify-between gap-5">
          <div className="absolute inset-0 hero-dot-grid opacity-30 pointer-events-none" />
          <div className="absolute -right-14 -top-14 w-52 h-52 rounded-full bg-indigo-500/35 blur-3xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-16 w-48 h-48 rounded-full bg-cyan-400/20 blur-3xl pointer-events-none" />

          {resolvedLast ? (
            <>
              <div className="relative flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] uppercase tracking-wider font-bold text-indigo-100 backdrop-blur-md">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Đang học dở
                </span>
                <span className="text-xs font-extrabold tabular-nums px-2.5 py-1 rounded-full bg-emerald-400/15 text-emerald-300 border border-emerald-400/25">
                  {resolvedLast.stats.percent}% hoàn thành
                </span>
              </div>

              <div className="relative space-y-2.5">
                <div className="text-xs font-semibold text-indigo-200/85">
                  {resolvedLast.sub.shortName ?? resolvedLast.sub.name}
                </div>
                <h2 className="font-display font-extrabold text-lg sm:text-xl leading-snug line-clamp-2">
                  {resolvedLast.quiz.title}
                </h2>
                <div className="flex items-center gap-3 text-xs text-slate-300 pt-1">
                  <span>
                    Đã làm{' '}
                    <strong className="text-white tabular-nums">
                      {resolvedLast.stats.answered}/{resolvedLast.stats.total}
                    </strong>
                  </span>
                  <span className="opacity-40">•</span>
                  <span className="text-emerald-300 font-semibold">
                    Đúng {resolvedLast.stats.accuracy}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/12 overflow-hidden mt-2">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 progress-shimmer transition-all duration-500"
                    style={{ width: `${Math.max(4, resolvedLast.stats.percent)}%` }}
                  />
                </div>
              </div>

              <div className="relative flex items-center gap-2.5">
                <button
                  onClick={() => onResumeQuiz(lastQuiz!)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white text-slate-900 hover:bg-indigo-50 font-bold text-sm shadow-lg shadow-black/20 transition-all cursor-pointer active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-current text-indigo-600" />
                  Làm tiếp ngay
                </button>
                <button
                  onClick={() =>
                    onJumpToQuiz(
                      resolvedLast.sub.id,
                      resolvedLast.sec.id,
                      resolvedLast.quiz.id,
                      'exam'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-2xl bg-white/12 hover:bg-white/20 text-white border border-white/15 font-bold text-sm transition-all cursor-pointer active:scale-[0.98]"
                  title="Thi thử đếm ngược đề này"
                >
                  <Clock className="w-4 h-4 text-violet-300" />
                  Thi
                </button>
              </div>
            </>
          ) : (
            <div className="relative flex flex-col justify-between h-full gap-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] uppercase tracking-wider font-bold text-indigo-100 self-start">
                <Target className="w-3.5 h-3.5 text-cyan-300" />
                Sẵn sàng ôn thi
              </div>
              <div className="space-y-2">
                <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-snug">
                  {grandTotal.toLocaleString('vi-VN')} câu hỏi trắc nghiệm chuẩn đề
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Tích hợp chế độ luyện tập có giải thích, thi thử tính giờ, sơ đồ tư duy vẽ tay và sổ tay tổng ôn tự động.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Chọn môn học bên dưới để bắt đầu ngay
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Study Momentum: Daily Goal + Streak + 7-Day Activity + Exam Countdown */}
      <StudyMomentumBar
        activity={activity}
        dailyGoal={settings.dailyGoal ?? 30}
        examCountdowns={settings.examCountdowns ?? []}
        onUpdateDailyGoal={(dailyGoal) => onUpdateSettings({ dailyGoal })}
        onUpdateExamCountdowns={(examCountdowns) => onUpdateSettings({ examCountdowns })}
        onOpenPomodoro={onOpenPomodoro}
      />

      {/* 4 Tactile Bento Metric Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Tổng tiến độ
            </span>
            <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
              {grandAnswered}
              <span className="text-sm font-semibold text-slate-400 dark:text-slate-500">
                /{grandTotal}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-3">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-500 progress-shimmer"
                style={{ width: `${grandPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Độ chính xác
            </div>
            <div className="text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tabular-nums leading-none pt-1">
              {grandAccuracy}%
            </div>
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 pt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {grandCorrect} câu đúng
            </div>
          </div>
          <svg className="w-14 h-14 -rotate-90 shrink-0" viewBox="0 0 64 64">
            <circle
              cx="32"
              cy="32"
              r={ringR}
              fill="none"
              className="stroke-slate-100 dark:stroke-slate-800"
              strokeWidth="6"
            />
            <circle
              cx="32"
              cy="32"
              r={ringR}
              fill="none"
              stroke="#10b981"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={ringOffset}
            />
          </svg>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Câu hay nên ôn
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Star className="w-4 h-4 fill-amber-400" />
            </span>
          </div>
          <div>
            <div className="text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
              {grandStarred}
            </div>
            <div className="text-[11px] font-medium text-amber-600 dark:text-amber-400 mt-1.5">
              Đánh dấu ghi nhớ
            </div>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Câu khó cần cày
            </span>
            <span className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-500 flex items-center justify-center">
              <Flame className="w-4 h-4 fill-orange-500" />
            </span>
          </div>
          <div>
            <div className="text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
              {grandHard}
            </div>
            <div className="text-[11px] font-medium text-orange-600 dark:text-orange-400 mt-1.5">
              Ưu tiên cày kỹ
            </div>
          </div>
        </div>
      </section>

      {/* Subject Showcase Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            Môn học của bạn
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {catalog.subjects.length}
            </span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {subjectCards.map(
            ({
              subject,
              total,
              answered,
              accuracy,
              percent,
              starred,
              hard,
              reviewCount,
              quizCount,
              mindmapCount,
            }) => {
              const accent = subject.color ?? '#4f46e5';
              const subRingR = 19;
              const subRingC = 2 * Math.PI * subRingR;
              const subRingOff = subRingC - (percent / 100) * subRingC;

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
                  className="surface-card surface-card-interactive group relative overflow-hidden text-left rounded-[28px] p-6 hover:border-indigo-300/90 dark:hover:border-indigo-500/45 flex flex-col justify-between gap-5 cursor-pointer"
                >
                  {/* Signature Radial Corner Wash */}
                  <div
                    className="absolute -top-24 -right-24 w-64 h-64 rounded-full blur-3xl opacity-[0.14] group-hover:opacity-[0.24] transition-opacity duration-300 pointer-events-none"
                    style={{ backgroundColor: accent }}
                  />
                  {/* Top hairline glow */}
                  <div
                    className="absolute inset-x-0 top-0 h-[3px] opacity-90"
                    style={{
                      background: `linear-gradient(90deg, ${accent}, ${accent}66 65%, transparent)`,
                    }}
                  />

                  <div className="relative space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <IconBadge icon={subject.icon} color={accent} size="lg" />

                      {/* Mini Circular Mastery Ring */}
                      <div className="flex items-center gap-2.5">
                        <div className="text-right">
                          <div className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                            {subject.sections.length} phần • {quizCount} đề
                          </div>
                          <div className="flex items-center justify-end gap-1.5 mt-1">
                            {mindmapCount > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-500/25">
                                <Network className="w-2.5 h-2.5" />
                                {mindmapCount} Mindmap
                              </span>
                            )}
                            {subject.guides && subject.guides.length > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/25">
                                {subject.guides.length} Lý thuyết
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                          <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                            <circle
                              cx="24"
                              cy="24"
                              r={subRingR}
                              fill="none"
                              className="stroke-slate-100 dark:stroke-slate-800"
                              strokeWidth="4"
                            />
                            <circle
                              cx="24"
                              cy="24"
                              r={subRingR}
                              fill="none"
                              stroke={accent}
                              strokeWidth="4"
                              strokeLinecap="round"
                              strokeDasharray={subRingC}
                              strokeDashoffset={subRingOff}
                            />
                          </svg>
                          <span className="absolute text-[11px] font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                            {percent}%
                          </span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-display font-extrabold text-xl sm:text-[22px] text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors leading-snug">
                        {subject.name}
                      </h3>
                      {subject.description && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                          {subject.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="relative space-y-3.5 pt-4 border-t border-slate-200/70 dark:border-slate-800/80">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-600 dark:text-slate-300">
                        Tiến độ:{' '}
                        <strong className="text-slate-900 dark:text-white tabular-nums">
                          {answered}/{total} câu
                        </strong>
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          answered > 0
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {answered > 0 ? `Đúng ${accuracy}%` : 'Chưa bắt đầu'}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
                      <div
                        className="h-full rounded-full progress-shimmer transition-all duration-500"
                        style={{
                          width: `${percent}%`,
                          background: `linear-gradient(90deg, ${accent}, ${accent}bb)`,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400/35" />
                          <span className="tabular-nums">{starred}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500/25" />
                          <span className="tabular-nums">{hard}</span>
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
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-xs bg-rose-50 hover:bg-rose-600 hover:text-white dark:bg-rose-500/15 dark:hover:bg-rose-600 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30 transition-all cursor-pointer"
                            title="Mở Sổ tay tổng ôn toàn bộ câu sai, câu khó & câu hay"
                          >
                            <BookOpenCheck className="w-3.5 h-3.5" />
                            Tổng ôn ({reviewCount})
                          </button>
                        )}
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold text-xs bg-slate-900 dark:bg-indigo-600 text-white group-hover:bg-indigo-600 dark:group-hover:bg-indigo-500 shadow-sm transition-all">
                          Vào học
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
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
