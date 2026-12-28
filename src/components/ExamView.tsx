import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Flag,
  Flame,
  Grid2x2,
  Keyboard,
  Play,
  RotateCcw,
  Save,
  Send,
  Shuffle,
  Sparkles,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import type { AppSettings, Question, QuizMeta, QuizProgress } from '../types';

interface ExamViewProps {
  quiz: QuizMeta;
  questions: Question[];
  progress: QuizProgress;
  settings: AppSettings;
  onUpdateProgress: (next: QuizProgress) => void;
  onSwitchToPractice: () => void;
  onBack: () => void;
}

type ExamPhase = 'setup' | 'taking' | 'result';
type MapFilter = 'all' | 'flagged' | 'unanswered';
type ReviewFilter = 'all' | 'wrong' | 'unanswered' | 'flagged' | 'correct';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const TIME_PRESETS = [20, 30, 40, 45, 50, 60];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationVietnamese(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} giây`;
  if (secs === 0) return `${mins} phút`;
  return `${mins} phút ${secs} giây`;
}

function computeDefaultMinutes(quiz: QuizMeta, count: number): number {
  if (quiz.defaultExamMinutes && quiz.defaultExamMinutes > 0) return quiz.defaultExamMinutes;
  if (count <= 30) return 30;
  if (count <= 50) return 45;
  if (count <= 65) return 50;
  return 60;
}

export function ExamView({
  quiz,
  questions,
  progress,
  settings,
  onUpdateProgress,
  onSwitchToPractice,
  onBack,
}: ExamViewProps) {
  const defaultMinutes = useMemo(
    () => computeDefaultMinutes(quiz, questions.length),
    [quiz, questions.length]
  );

  // Setup state
  const [phase, setPhase] = useState<ExamPhase>('setup');
  const [durationMinutes, setDurationMinutes] = useState<number>(defaultMinutes);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(false);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(settings.shuffleOptions);

  // Active exam state
  const [examQuestions, setExamQuestions] = useState<Question[]>(questions);
  const [optionOrders, setOptionOrders] = useState<Record<number, number[]>>({});
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [flagged, setFlagged] = useState<number[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(defaultMinutes * 60);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [autoSubmitted, setAutoSubmitted] = useState<boolean>(false);

  // UI overlays
  const [mapFilter, setMapFilter] = useState<MapFilter>('all');
  const [mapOpenMobile, setMapOpenMobile] = useState<boolean>(false);
  const [submitModalOpen, setSubmitModalOpen] = useState<boolean>(false);

  // Result state
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [savedToProgress, setSavedToProgress] = useState<boolean>(false);

  const startedAtRef = useRef<number>(0);
  const totalDurationSecRef = useRef<number>(defaultMinutes * 60);

  const finishExam = useCallback((isAuto: boolean) => {
    const spent = Math.min(
      totalDurationSecRef.current,
      Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
    );
    setElapsedSec(spent);
    setAutoSubmitted(isAuto);
    setSubmitModalOpen(false);
    setMapOpenMobile(false);
    setReviewFilter('all');
    setSavedToProgress(false);
    setPhase('result');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Countdown timer effect
  useEffect(() => {
    if (phase !== 'taking') return;
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
      const left = Math.max(0, totalDurationSecRef.current - elapsed);
      setRemainingSec(left);
      if (left <= 0) {
        window.clearInterval(interval);
        finishExam(true);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [phase, finishExam]);

  const startExam = () => {
    const safeMinutes = Math.min(180, Math.max(1, Math.round(durationMinutes) || defaultMinutes));
    const ordered = shuffleQuestions ? shuffleArray(questions) : [...questions];
    const orders: Record<number, number[]> = {};
    for (const q of ordered) {
      const base = Array.from({ length: q.options.length }, (_, i) => i);
      orders[q.id] = shuffleOptions ? shuffleArray(base) : base;
    }
    setExamQuestions(ordered);
    setOptionOrders(orders);
    setAnswers({});
    setFlagged([]);
    setCurrentIndex(0);
    setMapFilter('all');
    setAutoSubmitted(false);
    setSavedToProgress(false);
    totalDurationSecRef.current = safeMinutes * 60;
    startedAtRef.current = Date.now();
    setRemainingSec(safeMinutes * 60);
    setElapsedSec(0);
    setPhase('taking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentQuestion = examQuestions[currentIndex] ?? null;
  const currentOptionOrder = useMemo(() => {
    if (!currentQuestion) return [];
    return (
      optionOrders[currentQuestion.id] ??
      Array.from({ length: currentQuestion.options.length }, (_, i) => i)
    );
  }, [currentQuestion, optionOrders]);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const unansweredCount = examQuestions.length - answeredCount;
  const flaggedSet = useMemo(() => new Set(flagged), [flagged]);

  const handleSelectOption = useCallback(
    (origIdx: number) => {
      if (!currentQuestion || phase !== 'taking') return;
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: origIdx,
      }));
    },
    [currentQuestion, phase]
  );

  const handleToggleFlag = useCallback(
    (questionId?: number) => {
      const targetId = questionId ?? currentQuestion?.id;
      if (targetId === undefined) return;
      setFlagged((prev) =>
        prev.includes(targetId) ? prev.filter((id) => id !== targetId) : [...prev, targetId]
      );
    },
    [currentQuestion]
  );

  const goPrev = useCallback(() => {
    setCurrentIndex((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((i) => Math.min(examQuestions.length - 1, i + 1));
  }, [examQuestions.length]);

  // Keyboard shortcuts during taking phase
  useEffect(() => {
    if (phase !== 'taking' || submitModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'a' || key === '1') {
        e.preventDefault();
        if (currentOptionOrder[0] !== undefined) handleSelectOption(currentOptionOrder[0]);
      } else if (key === 'b' || key === '2') {
        e.preventDefault();
        if (currentOptionOrder[1] !== undefined) handleSelectOption(currentOptionOrder[1]);
      } else if (key === 'c' || key === '3') {
        e.preventDefault();
        if (currentOptionOrder[2] !== undefined) handleSelectOption(currentOptionOrder[2]);
      } else if (key === 'd' || key === '4') {
        e.preventDefault();
        if (currentOptionOrder[3] !== undefined) handleSelectOption(currentOptionOrder[3]);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (key === 'f') {
        e.preventDefault();
        handleToggleFlag();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    submitModalOpen,
    currentOptionOrder,
    handleSelectOption,
    goNext,
    goPrev,
    handleToggleFlag,
  ]);

  const handleSafeExit = () => {
    if (phase === 'taking') {
      if (
        !window.confirm(
          'Bài thi đang diễn ra. Nếu thoát ngay lúc này, toàn bộ đáp án chưa nộp sẽ bị hủy. Bạn có chắc muốn thoát?'
        )
      ) {
        return;
      }
    }
    onBack();
  };

  // Filtered indices for Question Map during taking phase
  const mapEntries = useMemo(() => {
    return examQuestions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        if (mapFilter === 'flagged') return flaggedSet.has(q.id);
        if (mapFilter === 'unanswered') return answers[q.id] === undefined;
        return true;
      });
  }, [examQuestions, mapFilter, flaggedSet, answers]);

  // Result calculations
  const resultSummary = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    const topicMap = new Map<string, { topic: string; total: number; correct: number }>();

    for (const q of examQuestions) {
      const sel = answers[q.id];
      const topicName = q.topic || 'Chung';
      const entry = topicMap.get(topicName) ?? { topic: topicName, total: 0, correct: 0 };
      entry.total += 1;
      if (sel === undefined) {
        blank += 1;
      } else if (sel === q.answer) {
        correct += 1;
        entry.correct += 1;
      } else {
        wrong += 1;
      }
      topicMap.set(topicName, entry);
    }

    const total = examQuestions.length;
    const score10 = total > 0 ? (correct / total) * 10 : 0;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    let rank = 'Cần ôn thêm';
    let rankColor = 'bg-rose-500/20 text-rose-100 border-rose-300/30';
    if (score10 >= 9) {
      rank = 'Xuất sắc';
      rankColor = 'bg-emerald-400/25 text-emerald-50 border-emerald-200/40';
    } else if (score10 >= 8) {
      rank = 'Giỏi';
      rankColor = 'bg-teal-400/25 text-teal-50 border-teal-200/40';
    } else if (score10 >= 6.5) {
      rank = 'Khá';
      rankColor = 'bg-sky-400/25 text-sky-50 border-sky-200/40';
    } else if (score10 >= 5) {
      rank = 'Trung bình';
      rankColor = 'bg-amber-400/25 text-amber-50 border-amber-200/40';
    }

    return {
      total,
      correct,
      wrong,
      blank,
      score10,
      accuracy,
      rank,
      rankColor,
      topics: Array.from(topicMap.values()),
    };
  }, [examQuestions, answers]);

  const reviewQuestions = useMemo(() => {
    return examQuestions
      .map((q, idx) => ({ q, idx, sel: answers[q.id] }))
      .filter(({ q, sel }) => {
        if (reviewFilter === 'wrong') return sel !== undefined && sel !== q.answer;
        if (reviewFilter === 'unanswered') return sel === undefined;
        if (reviewFilter === 'flagged') return flaggedSet.has(q.id);
        if (reviewFilter === 'correct') return sel !== undefined && sel === q.answer;
        return true;
      });
  }, [examQuestions, answers, reviewFilter, flaggedSet]);

  const handleSaveToPracticeProgress = (markFlaggedAsHard: boolean) => {
    const nextAnswers = { ...progress.answers };
    const nextCorrect = { ...progress.correctMap };
    const nextHard = new Set(progress.hard);

    for (const q of examQuestions) {
      const sel = answers[q.id];
      if (sel !== undefined) {
        nextAnswers[q.id] = sel;
        nextCorrect[q.id] = sel === q.answer;
      }
      if (markFlaggedAsHard && flaggedSet.has(q.id)) {
        nextHard.add(q.id);
      }
    }

    onUpdateProgress({
      ...progress,
      answers: nextAnswers,
      correctMap: nextCorrect,
      hard: Array.from(nextHard),
    });
    setSavedToProgress(true);
  };

  const handleToggleStarInReview = (questionId: number) => {
    const exists = progress.starred.includes(questionId);
    const starred = exists
      ? progress.starred.filter((id) => id !== questionId)
      : [...progress.starred, questionId];
    onUpdateProgress({ ...progress, starred });
  };

  const handleToggleHardInReview = (questionId: number) => {
    const exists = progress.hard.includes(questionId);
    const hard = exists
      ? progress.hard.filter((id) => id !== questionId)
      : [...progress.hard, questionId];
    onUpdateProgress({ ...progress, hard });
  };

  // ==================== SETUP PHASE ====================
  if (phase === 'setup') {
    return (
      <div className="max-w-3xl mx-auto space-y-5 animate-fade-up">
        <div className="surface-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300">
                <Clock className="w-3.5 h-3.5" />
                CHẾ ĐỘ THI THỬ TÍNH GIỜ
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                {quiz.title}
              </h1>
              {quiz.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{quiz.description}</p>
              )}
            </div>
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại
            </button>
          </div>

          {/* Rules summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-4 space-y-1">
              <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                1. Ẩn đáp án khi làm
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Không hiện đúng/sai ngay như chế độ ôn tập. Bạn có thể đổi đáp án thoải mái trước khi nộp.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-4 space-y-1">
              <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                2. Cắm cờ câu khó (Phím F)
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Đánh dấu câu phân vân để lọc và quay lại rà soát nhanh trên sơ đồ câu hỏi trước khi nộp bài.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-4 space-y-1">
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                3. Tự nộp & Chấm thang 10
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Hết giờ hệ thống tự nộp bài, thống kê theo từng chương và hiện giải thích chi tiết mọi câu.
              </p>
            </div>
          </div>

          {/* Timer Config */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                Thời gian làm bài ({questions.length} câu)
              </label>
              <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                {durationMinutes} phút
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {TIME_PRESETS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setDurationMinutes(min)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    durationMinutes === min
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {min} phút
                </button>
              ))}
              <div className="inline-flex items-center gap-1.5 pl-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Tùy chỉnh:</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
                  className="w-16 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 focus:border-violet-500 focus:outline-none text-center"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400">phút</span>
              </div>
            </div>
          </div>

          {/* Options Config */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 cursor-pointer select-none">
              <div className="flex items-center gap-2.5">
                <Shuffle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Xáo trộn thứ tự câu hỏi
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Đảo ngẫu nhiên vị trí các câu trong đề
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="w-4 h-4 accent-violet-600 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 cursor-pointer select-none">
              <div className="flex items-center gap-2.5">
                <ArrowUpDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Trộn thứ tự đáp án A–D
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tránh nhớ vị trí chữ cái từ lần làm trước
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="w-4 h-4 accent-violet-600 cursor-pointer"
              />
            </label>
          </div>

          {/* Start Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onSwitchToPractice}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              Chuyển sang Ôn tập (hiện đáp án ngay)
            </button>

            <button
              type="button"
              onClick={startExam}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl text-sm font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-500/25 transition-all cursor-pointer active:scale-[0.99]"
            >
              <Play className="w-4 h-4 fill-current" />
              Bắt đầu tính giờ ({durationMinutes} phút)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== RESULT PHASE ====================
  if (phase === 'result') {
    const reviewTabs: { id: ReviewFilter; label: string; count: number }[] = [
      { id: 'all', label: 'Tất cả', count: resultSummary.total },
      { id: 'wrong', label: '❌ Làm sai', count: resultSummary.wrong },
      { id: 'unanswered', label: '⚪ Bỏ trống', count: resultSummary.blank },
      { id: 'flagged', label: '🚩 Cắm cờ', count: flagged.length },
      { id: 'correct', label: '✅ Làm đúng', count: resultSummary.correct },
    ];

    return (
      <div className="space-y-6">
        {autoSubmitted && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Hết thời gian làm bài! Hệ thống đã tự động nộp và chấm điểm toàn bộ câu bạn đã chọn.
          </div>
        )}

        {/* Scoreboard Hero */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-indigo-600 to-indigo-700 text-white p-6 sm:p-8 shadow-xl shadow-indigo-500/20">
          <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold backdrop-blur-sm">
                  <Award className="w-3.5 h-3.5" />
                  KẾT QUẢ THI THỬ
                </span>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${resultSummary.rankColor}`}
                >
                  Xếp loại: {resultSummary.rank}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold">{quiz.title}</h1>
              <p className="text-indigo-100 text-sm">
                Thời gian hoàn thành: <strong>{formatDurationVietnamese(elapsedSec)}</strong> /{' '}
                {Math.round(totalDurationSecRef.current / 60)} phút
              </p>
            </div>

            <div className="flex items-center gap-5 bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl px-6 py-4 self-start lg:self-center">
              <div className="text-center">
                <div className="text-xs uppercase tracking-wider text-indigo-100 font-semibold">
                  Điểm số
                </div>
                <div className="text-4xl font-black tracking-tight mt-0.5">
                  {resultSummary.score10.toFixed(2)}
                  <span className="text-base font-semibold text-indigo-200">/10</span>
                </div>
              </div>
              <div className="h-12 w-px bg-white/20" />
              <div className="space-y-1 text-xs font-semibold">
                <div className="text-emerald-200">
                  ✅ Đúng: {resultSummary.correct}/{resultSummary.total} ({resultSummary.accuracy}%)
                </div>
                <div className="text-rose-200">❌ Sai: {resultSummary.wrong}</div>
                <div className="text-indigo-100">
                  ⚪ Bỏ trống: {resultSummary.blank} • 🚩 Cắm cờ: {flagged.length}
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="relative flex flex-wrap items-center gap-2.5 mt-6 pt-5 border-t border-white/15">
            {!savedToProgress ? (
              <button
                type="button"
                onClick={() => handleSaveToPracticeProgress(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-xs sm:text-sm shadow-sm transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Lưu bài làm & chuyển câu cắm cờ vào 🔥 Câu khó
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/25 border border-emerald-300/40 text-emerald-50 font-bold text-xs sm:text-sm">
                <CheckCircle2 className="w-4 h-4" />
                Đã lưu vào tiến trình ôn tập & đồng bộ
              </span>
            )}

            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Thi lại đề này
            </button>

            <button
              type="button"
              onClick={onSwitchToPractice}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              Sang chế độ Ôn tập
            </button>

            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Danh sách đề
            </button>
          </div>
        </section>

        {/* Topic Breakdown */}
        {resultSummary.topics.length > 1 && (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Thống kê theo Chương / Chuyên đề
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {resultSummary.topics.map((t) => {
                const pct = t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0;
                return (
                  <div
                    key={t.topic}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-3.5 space-y-2"
                  >
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 line-clamp-2">
                      {t.topic}
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Đúng <strong>{t.correct}/{t.total}</strong> câu
                      </span>
                      <span
                        className={`font-bold ${
                          pct >= 80
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pct >= 60
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 80 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Detailed Review */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Chi tiết bài làm & Giải thích
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {reviewTabs.map((tab) => {
                const active = reviewFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 rounded-md text-[11px] ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {reviewQuestions.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Không có câu hỏi nào trong mục lọc này.
            </div>
          ) : (
            <div className="space-y-4">
              {reviewQuestions.map(({ q, idx, sel }) => {
                const isBlank = sel === undefined;
                const isCorrect = !isBlank && sel === q.answer;
                const wasFlagged = flaggedSet.has(q.id);
                const isStarred = progress.starred.includes(q.id);
                const isHard = progress.hard.includes(q.id);
                const order =
                  optionOrders[q.id] ?? Array.from({ length: q.options.length }, (_, i) => i);

                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 sm:p-6 shadow-sm space-y-4 ${
                      isCorrect
                        ? 'border-emerald-200 dark:border-emerald-900/70'
                        : isBlank
                          ? 'border-slate-200 dark:border-slate-800'
                          : 'border-rose-200 dark:border-rose-900/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold ${
                            isCorrect
                              ? 'bg-emerald-600 text-white'
                              : isBlank
                                ? 'bg-slate-500 text-white'
                                : 'bg-rose-600 text-white'
                          }`}
                        >
                          Câu {idx + 1}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            isCorrect
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : isBlank
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isCorrect ? 'Chính xác' : isBlank ? 'Chưa chọn đáp án' : 'Làm sai'}
                        </span>
                        {wasFlagged && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                            <Flag className="w-3 h-3 fill-current" /> Đã cắm cờ
                          </span>
                        )}
                        {q.topic && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {q.topic}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleStarInReview(q.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                            isStarred
                              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${isStarred ? 'fill-amber-400 text-amber-500' : ''}`} />
                          Hay
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleHardInReview(q.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                            isHard
                              ? 'bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-700 text-orange-700 dark:text-orange-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Flame className={`w-3 h-3 ${isHard ? 'fill-orange-500 text-orange-500' : ''}`} />
                          Khó
                        </button>
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                      {q.question}
                    </h3>

                    <div className="grid grid-cols-1 gap-2">
                      {order.map((origIdx, dispIdx) => {
                        const isOptCorrect = origIdx === q.answer;
                        const isOptSelected = sel === origIdx;
                        let cls =
                          'border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400';
                        let badge = 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400';

                        if (isOptCorrect) {
                          cls =
                            'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100';
                          badge = 'bg-emerald-600 text-white';
                        } else if (isOptSelected) {
                          cls =
                            'border-rose-500 bg-rose-50/90 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100';
                          badge = 'bg-rose-600 text-white';
                        }

                        return (
                          <div
                            key={origIdx}
                            className={`flex items-start gap-3 p-3 rounded-xl border text-sm ${cls}`}
                          >
                            <span
                              className={`w-6 h-6 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 ${badge}`}
                            >
                              {OPTION_LABELS[dispIdx] ?? dispIdx + 1}
                            </span>
                            <span className="flex-1 leading-relaxed">{q.options[origIdx]}</span>
                            {isOptCorrect && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            )}
                            {isOptSelected && !isOptCorrect && (
                              <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {q.explanation && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 p-3.5 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          Giải thích
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                          {q.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ==================== TAKING PHASE ====================
  const isDangerTime = remainingSec <= 60;
  const isWarningTime = !isDangerTime && remainingSec <= 300;
  const selectedAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isCurrentFlagged = currentQuestion ? flaggedSet.has(currentQuestion.id) : false;

  const renderExamMap = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Grid2x2 className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          Phiếu trả lời ({answeredCount}/{examQuestions.length})
        </h3>
        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
          <Flag className="w-3.5 h-3.5 fill-current" />
          {flagged.length}
        </span>
      </div>

      {/* Quick map filter */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'all', label: `Tất cả (${examQuestions.length})` },
            { id: 'flagged', label: `🚩 Cắm cờ (${flagged.length})` },
            { id: 'unanswered', label: `Chưa làm (${unansweredCount})` },
          ] as { id: MapFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMapFilter(tab.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
              mapFilter === tab.id
                ? 'bg-violet-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" /> Đã chọn
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 dark:bg-slate-700" /> Chưa làm
        </span>
        <span className="inline-flex items-center gap-1">🚩 Cắm cờ xem lại</span>
      </div>

      {mapEntries.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
          Không có câu nào trong mục lọc này.
        </div>
      ) : (
        <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2 max-h-[380px] overflow-y-auto pr-1">
          {mapEntries.map(({ q, idx }) => {
            const answered = answers[q.id] !== undefined;
            const isFlagged = flaggedSet.has(q.id);
            const active = idx === currentIndex;

            let cellClass =
              'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700';
            if (answered) {
              cellClass =
                'bg-indigo-600/15 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 border border-indigo-400/60';
            }
            if (isFlagged && !answered) {
              cellClass =
                'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-400/80';
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  setMapOpenMobile(false);
                }}
                className={`relative h-10 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${cellClass} ${
                  active
                    ? 'ring-2 ring-violet-600 dark:ring-violet-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 scale-105 z-10'
                    : ''
                }`}
                title={`Câu ${idx + 1}${isFlagged ? ' (Đã cắm cờ)' : ''}`}
              >
                {idx + 1}
                {isFlagged && (
                  <span className="absolute -top-1 -right-1 text-[10px] leading-none">🚩</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setMapOpenMobile(false);
          setSubmitModalOpen(true);
        }}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-colors cursor-pointer"
      >
        <Send className="w-4 h-4" />
        Nộp bài ({answeredCount}/{examQuestions.length})
      </button>
    </div>
  );

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Sticky Exam Top Bar */}
      <div className="sticky top-18 z-20 surface-card rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            {/* Live Countdown Clock */}
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl font-mono text-base sm:text-lg font-black tabular-nums border transition-colors ${
                isDangerTime
                  ? 'bg-rose-600 text-white border-rose-500 animate-pulse'
                  : isWarningTime
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                    : 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>{formatClock(remainingSec)}</span>
            </div>

            <div className="min-w-0 hidden sm:block">
              <div className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-[320px]">
                {quiz.title}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Đã làm <strong>{answeredCount}/{examQuestions.length}</strong> • Cắm cờ{' '}
                <strong className="text-amber-600 dark:text-amber-400">{flagged.length}</strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMapOpenMobile(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 cursor-pointer"
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              {answeredCount}/{examQuestions.length}
              {flagged.length > 0 && ` • 🚩${flagged.length}`}
            </button>

            <button
              type="button"
              onClick={() => setSubmitModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Nộp bài
            </button>

            <button
              type="button"
              onClick={handleSafeExit}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Thoát</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Question Area */}
        <div className="lg:col-span-8 space-y-4">
          {currentQuestion && (
            <div className="surface-card relative overflow-hidden rounded-3xl p-5 sm:p-7 space-y-6">
              {/* Sleek top exam progress strip */}
              <div className="absolute inset-x-0 top-0 h-1 bg-slate-100 dark:bg-slate-800/80">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-indigo-500 transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((answeredCount / Math.max(1, examQuestions.length)) * 100)
                    )}%`,
                  }}
                />
              </div>
              {/* Header + Flag Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-bold bg-violet-600 text-white">
                    Câu {currentIndex + 1} / {examQuestions.length}
                  </span>
                  {selectedAnswer !== undefined ? (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      Đã chọn đáp án
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      Chưa chọn
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleFlag(currentQuestion.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    isCurrentFlagged
                      ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 dark:border-amber-600 text-amber-700 dark:text-amber-300 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  title="Cắm cờ đánh dấu câu khó cần xem lại (Phím tắt: F)"
                >
                  <Flag
                    className={`w-3.5 h-3.5 ${
                      isCurrentFlagged ? 'fill-amber-500 text-amber-500' : ''
                    }`}
                  />
                  <span>{isCurrentFlagged ? 'Đã cắm cờ' : 'Cắm cờ câu khó'}</span>
                </button>
              </div>

              {/* Question Text */}
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-relaxed">
                {currentQuestion.question}
              </h2>

              {/* Options (No answer reveal — freely switchable) */}
              <div className="space-y-3">
                {currentOptionOrder.map((origIdx, displayIdx) => {
                  const optText = currentQuestion.options[origIdx];
                  const isSelected = selectedAnswer === origIdx;

                  return (
                    <button
                      key={origIdx}
                      type="button"
                      onClick={() => handleSelectOption(origIdx)}
                      className={`group w-full text-left p-4 rounded-2xl border-2 transition-all duration-150 flex items-start gap-3.5 cursor-pointer active:scale-[0.995] ${
                        isSelected
                          ? 'border-violet-600 bg-violet-50/80 dark:bg-violet-950/40 text-violet-950 dark:text-violet-100 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-violet-400 dark:hover:border-violet-500 hover:bg-violet-50/30 dark:hover:bg-violet-950/20'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl font-bold text-sm flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 group-hover:bg-violet-600 group-hover:text-white'
                        }`}
                      >
                        {OPTION_LABELS[displayIdx] ?? displayIdx + 1}
                      </span>
                      <span className="flex-1 text-sm sm:text-base leading-relaxed pt-0.5">
                        {optText}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Footer Nav */}
              <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={currentIndex <= 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Câu trước
                </button>

                <span className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {currentIndex + 1} / {examQuestions.length}
                </span>

                {currentIndex < examQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={goNext}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-colors cursor-pointer"
                  >
                    Câu tiếp
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSubmitModalOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    Nộp bài
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Keyboard Hints */}
          <div className="hidden sm:flex items-center justify-center gap-4 text-xs text-slate-400 dark:text-slate-500 py-1">
            <span className="inline-flex items-center gap-1">
              <Keyboard className="w-3.5 h-3.5" /> Phím tắt:
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                A-D
              </kbd>{' '}
              /{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                1-4
              </kbd>{' '}
              chọn đáp án
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                ←
              </kbd>{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                →
              </kbd>{' '}
              chuyển câu
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                F
              </kbd>{' '}
              🚩 Cắm cờ
            </span>
          </div>
        </div>

        {/* Desktop Sticky Answer Sheet */}
        <aside className="hidden lg:block lg:col-span-4 sticky top-36 surface-card rounded-3xl p-5">
          {renderExamMap()}
        </aside>
      </div>

      {/* Mobile Map Drawer */}
      {mapOpenMobile && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMapOpenMobile(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 max-h-[82vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMapOpenMobile(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderExamMap()}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {submitModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSubmitModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Xác nhận nộp bài thi?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Thời gian còn lại: <strong>{formatClock(remainingSec)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 p-3">
                <div className="text-xl font-black text-indigo-600 dark:text-indigo-400">
                  {answeredCount}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Đã làm
                </div>
              </div>
              <div className="rounded-2xl bg-slate-100 dark:bg-slate-800 p-3">
                <div className="text-xl font-black text-slate-700 dark:text-slate-200">
                  {unansweredCount}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Chưa làm
                </div>
              </div>
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 p-3">
                <div className="text-xl font-black text-amber-600 dark:text-amber-400">
                  {flagged.length}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Cắm cờ 🚩
                </div>
              </div>
            </div>

            {(unansweredCount > 0 || flagged.length > 0) && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Bạn vẫn còn{' '}
                  {unansweredCount > 0 && <strong>{unansweredCount} câu chưa làm</strong>}
                  {unansweredCount > 0 && flagged.length > 0 && ' và '}
                  {flagged.length > 0 && <strong>{flagged.length} câu đang cắm cờ</strong>}. Bạn có muốn rà soát lại trước khi nộp không?
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              {flagged.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const firstFlagIdx = examQuestions.findIndex((q) => flaggedSet.has(q.id));
                    if (firstFlagIdx >= 0) setCurrentIndex(firstFlagIdx);
                    setMapFilter('flagged');
                    setSubmitModalOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 transition-colors cursor-pointer"
                >
                  Xem câu cắm cờ
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                onClick={() => finishExam(false)}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Nộp bài ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
