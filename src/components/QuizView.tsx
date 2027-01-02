import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Flame,
  Grid2x2,
  Keyboard,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  StickyNote,
  Timer,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AppSettings,
  AutoAdvanceDelay,
  FilterType,
  Question,
  QuizMeta,
  QuizProgress,
} from '../types';
import { questionsToExportItems } from '../utils/exportDocument';
import { studySound } from '../utils/soundEngine';
import { ExportModal, type QuestionScopeOption } from './ExportModal';

interface QuizViewProps {
  quiz: QuizMeta;
  questions: Question[];
  progress: QuizProgress;
  settings: AppSettings;
  initialFilter?: FilterType;
  onUpdateProgress: (next: QuizProgress) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onQuestionAnswered?: (isCorrect: boolean) => void;
  onSwitchToExam?: () => void;
  onBack: () => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const DELAY_OPTIONS: { value: AutoAdvanceDelay; label: string }[] = [
  { value: 1200, label: '1.2s' },
  { value: 1800, label: '1.8s' },
  { value: 2500, label: '2.5s' },
];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getOptionOrder(
  quizId: string,
  questionId: number,
  optionCount: number,
  enabled: boolean
): number[] {
  const indices = Array.from({ length: optionCount }, (_, i) => i);
  if (!enabled || optionCount <= 1) return indices;

  // Deterministic seeded shuffle per (quizId, questionId) to break repeating answer key patterns
  const key = `${quizId}#${questionId}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let seed = h >>> 0;
  const nextRand = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

export function QuizView({
  quiz,
  questions,
  progress,
  settings,
  initialFilter = 'all',
  onUpdateProgress,
  onUpdateSettings,
  onQuestionAnswered,
  onSwitchToExam,
  onBack,
}: QuizViewProps) {
  const [filter, setFilter] = useState<FilterType>(initialFilter);
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [shuffledOrder, setShuffledOrder] = useState<number[] | null>(null);
  const [mapOpenMobile, setMapOpenMobile] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [exportOpen, setExportOpen] = useState(false);

  // Pin currently viewed question so answering in "unanswered" or "wrong" filter
  // doesn't immediately hide the question before the user sees the explanation.
  const [pinnedId, setPinnedId] = useState<number | null>(null);

  // Auto-advance countdown state
  const [countdownMs, setCountdownMs] = useState<number | null>(null);
  const [countdownPaused, setCountdownPaused] = useState(false);
  const timerRef = useRef<number | null>(null);

  const topics = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const q of questions) {
      if (q.topic && !seen.has(q.topic)) {
        seen.add(q.topic);
        list.push(q.topic);
      }
    }
    return list;
  }, [questions]);

  const orderedQuestions = useMemo(() => {
    if (!shuffledOrder) return questions;
    const map = new Map(questions.map((q) => [q.id, q]));
    return shuffledOrder.map((id) => map.get(id)).filter((q): q is Question => Boolean(q));
  }, [questions, shuffledOrder]);

  const matchesBaseFilter = useCallback(
    (q: Question, f: FilterType) => {
      if (topicFilter !== 'all' && q.topic !== topicFilter) return false;
      const ans = progress.answers[q.id];
      const isAnswered = ans !== undefined;
      const isCorrect =
        isAnswered &&
        (progress.correctMap[q.id] !== undefined ? progress.correctMap[q.id] : ans === q.answer);
      switch (f) {
        case 'starred':
          return progress.starred.includes(q.id);
        case 'hard':
          return progress.hard.includes(q.id);
        case 'wrong':
          return isAnswered && !isCorrect;
        case 'unanswered':
          return !isAnswered;
        default:
          return true;
      }
    },
    [progress.answers, progress.correctMap, progress.hard, progress.starred, topicFilter]
  );

  const filterCounts = useMemo(() => {
    const topicPool =
      topicFilter === 'all' ? questions : questions.filter((q) => q.topic === topicFilter);
    let starred = 0;
    let hard = 0;
    let wrong = 0;
    let unanswered = 0;
    let correct = 0;
    for (const q of topicPool) {
      if (progress.starred.includes(q.id)) starred++;
      if (progress.hard.includes(q.id)) hard++;
      const ans = progress.answers[q.id];
      if (ans === undefined) {
        unanswered++;
      } else {
        const ok =
          progress.correctMap[q.id] !== undefined ? progress.correctMap[q.id] : ans === q.answer;
        if (ok) {
          correct++;
        } else {
          wrong++;
        }
      }
    }
    return {
      all: topicPool.length,
      starred,
      hard,
      wrong,
      unanswered,
      correct,
      answered: topicPool.length - unanswered,
    };
  }, [questions, topicFilter, progress.answers, progress.correctMap, progress.hard, progress.starred]);

  const filteredQuestions = useMemo(() => {
    return orderedQuestions.filter((q) => matchesBaseFilter(q, filter) || q.id === pinnedId);
  }, [orderedQuestions, matchesBaseFilter, filter, pinnedId]);

  const [currentId, setCurrentId] = useState<number | null>(() => {
    if (
      progress.currentQuestionId !== null &&
      questions.some((q) => q.id === progress.currentQuestionId)
    ) {
      return progress.currentQuestionId;
    }
    return questions[0]?.id ?? null;
  });

  // Ensure currentId stays valid within filteredQuestions
  const currentIndex = useMemo(() => {
    if (filteredQuestions.length === 0) return -1;
    const idx = filteredQuestions.findIndex((q) => q.id === currentId);
    return idx >= 0 ? idx : 0;
  }, [filteredQuestions, currentId]);

  const currentQuestion = currentIndex >= 0 ? filteredQuestions[currentIndex] : null;

  const optionOrder = useMemo(() => {
    if (!currentQuestion) return [];
    return getOptionOrder(
      quiz.id,
      currentQuestion.id,
      currentQuestion.options.length,
      settings.shuffleOptions
    );
  }, [quiz.id, currentQuestion, settings.shuffleOptions]);

  useEffect(() => {
    if (currentQuestion && currentQuestion.id !== currentId) {
      setCurrentId(currentQuestion.id);
    }
  }, [currentQuestion, currentId]);

  // Sync personal note draft when moving between questions
  const savedNote =
    currentQuestion !== null ? progress.notes?.[currentQuestion.id] ?? '' : '';
  useEffect(() => {
    setNoteDraft(savedNote);
    setNoteOpen(false);
  }, [currentQuestion?.id, savedNote]);

  const handleSaveNote = useCallback(
    (text: string) => {
      if (!currentQuestion) return;
      const trimmed = text.trim();
      const nextNotes = { ...(progress.notes ?? {}) };
      if (trimmed) {
        nextNotes[currentQuestion.id] = trimmed;
      } else {
        delete nextNotes[currentQuestion.id];
      }
      onUpdateProgress({ ...progress, notes: nextNotes });
    },
    [currentQuestion, onUpdateProgress, progress]
  );

  const stopCountdown = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdownMs(null);
    setCountdownPaused(false);
  }, []);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const goToQuestion = useCallback(
    (targetId: number) => {
      stopCountdown();
      setPinnedId(null);
      setCurrentId(targetId);
      onUpdateProgress({
        ...progress,
        currentQuestionId: targetId,
      });
    },
    [onUpdateProgress, progress, stopCountdown]
  );

  const goNext = useCallback(() => {
    if (filteredQuestions.length === 0) return;
    stopCountdown();
    // If current question was pinned (no longer matches filter), stay at same index
    // (which becomes the next matching question once unpinned)
    const nextList = orderedQuestions.filter((q) => matchesBaseFilter(q, filter));
    if (nextList.length === 0) {
      setPinnedId(null);
      return;
    }
    if (pinnedId !== null && !matchesBaseFilter(currentQuestion!, filter)) {
      const currPosInOrdered = orderedQuestions.findIndex((q) => q.id === currentQuestion!.id);
      const after = nextList.find(
        (q) => orderedQuestions.findIndex((oq) => oq.id === q.id) > currPosInOrdered
      );
      const target = after ?? nextList[0];
      setPinnedId(null);
      setCurrentId(target.id);
      onUpdateProgress({ ...progress, currentQuestionId: target.id });
      return;
    }
    if (currentIndex < filteredQuestions.length - 1) {
      const nextQ = filteredQuestions[currentIndex + 1];
      setPinnedId(null);
      setCurrentId(nextQ.id);
      onUpdateProgress({ ...progress, currentQuestionId: nextQ.id });
    }
  }, [
    currentIndex,
    currentQuestion,
    filter,
    filteredQuestions,
    matchesBaseFilter,
    onUpdateProgress,
    orderedQuestions,
    pinnedId,
    progress,
    stopCountdown,
  ]);

  const goPrev = useCallback(() => {
    if (currentIndex > 0) {
      const prevQ = filteredQuestions[currentIndex - 1];
      goToQuestion(prevQ.id);
    }
  }, [currentIndex, filteredQuestions, goToQuestion]);

  // Keep a ref to latest goNext for interval callback
  const goNextRef = useRef(goNext);
  useEffect(() => {
    goNextRef.current = goNext;
  }, [goNext]);

  const startCountdown = useCallback(
    (delayMs: number) => {
      stopCountdown();
      setCountdownMs(delayMs);
      setCountdownPaused(false);
      const step = 50;
      timerRef.current = window.setInterval(() => {
        setCountdownMs((prev) => {
          if (prev === null) return null;
          const next = prev - step;
          if (next <= 0) {
            if (timerRef.current !== null) {
              window.clearInterval(timerRef.current);
              timerRef.current = null;
            }
            window.setTimeout(() => goNextRef.current(), 0);
            return null;
          }
          return next;
        });
      }, step);
    },
    [stopCountdown]
  );

  const togglePauseCountdown = useCallback(() => {
    if (countdownMs === null) return;
    if (countdownPaused) {
      startCountdown(countdownMs);
    } else {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setCountdownPaused(true);
    }
  }, [countdownMs, countdownPaused, startCountdown]);

  const handleSelectOption = useCallback(
    (optionIndex: number) => {
      if (!currentQuestion) return;
      const alreadyAnswered = progress.answers[currentQuestion.id] !== undefined;
      if (alreadyAnswered) return;

      const isCorrect = optionIndex === currentQuestion.answer;
      setPinnedId(currentQuestion.id);
      if (settings.soundEffects) {
        studySound.playAnswerFeedback(isCorrect);
      }
      onQuestionAnswered?.(isCorrect);

      const nextProgress: QuizProgress = {
        ...progress,
        answers: {
          ...progress.answers,
          [currentQuestion.id]: optionIndex,
        },
        correctMap: {
          ...progress.correctMap,
          [currentQuestion.id]: isCorrect,
        },
        currentQuestionId: currentQuestion.id,
      };
      onUpdateProgress(nextProgress);

      // Start auto-advance if enabled and there is another question to advance to
      const hasMore =
        currentIndex < filteredQuestions.length - 1 ||
        (filter === 'unanswered' && filterCounts.unanswered > 1);
      if (settings.autoAdvance && hasMore) {
        startCountdown(settings.autoAdvanceDelay);
      }
    },
    [
      currentIndex,
      currentQuestion,
      filter,
      filterCounts.unanswered,
      filteredQuestions.length,
      onQuestionAnswered,
      onUpdateProgress,
      progress,
      settings.autoAdvance,
      settings.autoAdvanceDelay,
      settings.soundEffects,
      startCountdown,
    ]
  );

  const handleToggleStar = useCallback(() => {
    if (!currentQuestion) return;
    const exists = progress.starred.includes(currentQuestion.id);
    const starred = exists
      ? progress.starred.filter((id) => id !== currentQuestion.id)
      : [...progress.starred, currentQuestion.id];
    if (filter === 'starred' && exists) {
      setPinnedId(currentQuestion.id);
    }
    onUpdateProgress({ ...progress, starred });
  }, [currentQuestion, filter, onUpdateProgress, progress]);

  const handleToggleHard = useCallback(() => {
    if (!currentQuestion) return;
    const exists = progress.hard.includes(currentQuestion.id);
    const hard = exists
      ? progress.hard.filter((id) => id !== currentQuestion.id)
      : [...progress.hard, currentQuestion.id];
    if (filter === 'hard' && exists) {
      setPinnedId(currentQuestion.id);
    }
    onUpdateProgress({ ...progress, hard });
  }, [currentQuestion, filter, onUpdateProgress, progress]);

  const handleToggleShuffle = () => {
    stopCountdown();
    setPinnedId(null);
    if (shuffledOrder) {
      setShuffledOrder(null);
    } else {
      const shuffledIds = shuffleArray(questions.map((q) => q.id));
      setShuffledOrder(shuffledIds);
      setCurrentId(shuffledIds[0] ?? null);
    }
  };

  const handleResetFiltered = () => {
    const idsToReset = filteredQuestions.map((q) => q.id);
    if (idsToReset.length === 0) return;
    if (
      !window.confirm(
        `Làm lại ${idsToReset.length} câu hỏi đang hiển thị trong bộ lọc hiện tại? (Các đánh dấu ⭐ và 🔥 vẫn được giữ nguyên)`
      )
    ) {
      return;
    }
    stopCountdown();
    setPinnedId(null);
    const nextAnswers = { ...progress.answers };
    const nextCorrect = { ...progress.correctMap };
    for (const id of idsToReset) {
      delete nextAnswers[id];
      delete nextCorrect[id];
    }
    onUpdateProgress({
      ...progress,
      answers: nextAnswers,
      correctMap: nextCorrect,
      currentQuestionId: idsToReset[0] ?? null,
    });
    setCurrentId(idsToReset[0] ?? null);
  };

  // Keyboard shortcuts
  useEffect(() => {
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
        const origIdx = optionOrder[0];
        if (origIdx !== undefined) handleSelectOption(origIdx);
      } else if (key === 'b' || key === '2') {
        e.preventDefault();
        const origIdx = optionOrder[1];
        if (origIdx !== undefined) handleSelectOption(origIdx);
      } else if (key === 'c' || key === '3') {
        e.preventDefault();
        const origIdx = optionOrder[2];
        if (origIdx !== undefined) handleSelectOption(origIdx);
      } else if (key === 'd' || key === '4') {
        e.preventDefault();
        const origIdx = optionOrder[3];
        if (origIdx !== undefined) handleSelectOption(origIdx);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (key === 's') {
        e.preventDefault();
        handleToggleStar();
      } else if (key === 'h') {
        e.preventDefault();
        handleToggleHard();
      } else if (key === 'n') {
        e.preventDefault();
        setNoteOpen((v) => !v);
      } else if (key === 'z') {
        e.preventDefault();
        setZenMode((v) => !v);
      } else if (e.key === ' ') {
        if (countdownMs !== null) {
          e.preventDefault();
          togglePauseCountdown();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    countdownMs,
    goNext,
    goPrev,
    handleSelectOption,
    handleToggleHard,
    handleToggleStar,
    optionOrder,
    togglePauseCountdown,
  ]);

  const selectedAnswer =
    currentQuestion !== null ? progress.answers[currentQuestion.id] : undefined;
  const isAnswered = selectedAnswer !== undefined;
  const isStarred = currentQuestion !== null && progress.starred.includes(currentQuestion.id);
  const isHard = currentQuestion !== null && progress.hard.includes(currentQuestion.id);
  const accuracy =
    filterCounts.answered > 0
      ? Math.round((filterCounts.correct / filterCounts.answered) * 100)
      : 0;

  const filterButtons: { id: FilterType; label: string; count: number; accent: string }[] = [
    { id: 'all', label: 'Tất cả', count: filterCounts.all, accent: 'indigo' },
    { id: 'starred', label: '⭐ Câu hay', count: filterCounts.starred, accent: 'amber' },
    { id: 'hard', label: '🔥 Câu khó', count: filterCounts.hard, accent: 'orange' },
    { id: 'wrong', label: '❌ Làm sai', count: filterCounts.wrong, accent: 'rose' },
    { id: 'unanswered', label: '📝 Chưa làm', count: filterCounts.unanswered, accent: 'slate' },
  ];

  const renderQuestionMap = () => {
    const totalInPool = Math.max(1, filterCounts.all);
    const correctPct = (filterCounts.correct / totalInPool) * 100;
    const wrongPct = (filterCounts.wrong / totalInPool) * 100;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Grid2x2 className="w-3.5 h-3.5" />
            </span>
            Sơ đồ câu hỏi ({filteredQuestions.length})
          </h3>
          <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums">
            {filterCounts.correct}/{filterCounts.answered} ({accuracy}%)
          </span>
        </div>

        {/* 3-segment live accuracy bar */}
        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${correctPct}%` }}
          />
          <div
            className="h-full bg-rose-500 transition-all duration-300"
            style={{ width: `${wrongPct}%` }}
          />
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Đúng
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Sai
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 dark:bg-slate-700" /> Chưa làm
          </span>
          <span className="inline-flex items-center gap-1">⭐ Hay</span>
          <span className="inline-flex items-center gap-1">🔥 Khó</span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2 max-h-[420px] overflow-y-auto pr-1">
          {filteredQuestions.map((q) => {
            const ans = progress.answers[q.id];
            const answered = ans !== undefined;
            const correct =
              answered &&
              (progress.correctMap[q.id] !== undefined
                ? progress.correctMap[q.id]
                : ans === q.answer);
            const active = currentQuestion?.id === q.id;
            const starred = progress.starred.includes(q.id);
            const hard = progress.hard.includes(q.id);

            let cellClass =
              'bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-slate-700 border border-transparent';
            if (answered && correct) {
              cellClass =
                'bg-emerald-500/14 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/50';
            } else if (answered && !correct) {
              cellClass =
                'bg-rose-500/14 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-400/50';
            }

            return (
              <button
                key={q.id}
                onClick={() => {
                  goToQuestion(q.id);
                  setMapOpenMobile(false);
                }}
                className={`relative h-10 rounded-xl text-xs font-bold tabular-nums transition-all cursor-pointer flex items-center justify-center ${cellClass} ${
                  active
                    ? 'ring-2 ring-indigo-600 dark:ring-indigo-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 scale-105 z-10 shadow-sm'
                    : ''
                }`}
                title={`Câu ${q.id}`}
              >
                {q.id}
                {(starred || hard) && (
                  <span className="absolute -top-1 -right-1 flex items-center text-[9px] leading-none">
                    {starred && <span>⭐</span>}
                    {hard && <span>🔥</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const exportScopes = useMemo<QuestionScopeOption[]>(() => {
    const allItems = questionsToExportItems(questions, progress.notes);
    const filteredItems = questionsToExportItems(filteredQuestions, progress.notes);
    if (filteredItems.length > 0 && filteredItems.length < allItems.length) {
      return [
        {
          id: 'filtered',
          label: 'Mục đang lọc',
          items: filteredItems,
          subtitle: `${filteredItems.length} câu hỏi đang lọc`,
        },
        {
          id: 'all',
          label: 'Toàn bộ bộ đề',
          items: allItems,
          subtitle: `${allItems.length} câu hỏi`,
        },
      ];
    }
    return [
      {
        id: 'all',
        label: 'Toàn bộ bộ đề',
        items: allItems,
        subtitle: `${allItems.length} câu hỏi`,
      },
    ];
  }, [questions, filteredQuestions, progress.notes]);

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Top Quiz Bar (compact Zen bar when zenMode is on) */}
      {zenMode ? (
        <div className="surface-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold bg-indigo-600 text-white">
              Chế độ Tập trung (Zen)
            </span>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
              {quiz.title} • {filterCounts.answered}/{filterCounts.all} ({accuracy}%)
            </span>
          </div>
          <button
            onClick={() => setZenMode(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
            title="Thoát chế độ Tập trung (Phím tắt: Z)"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Hiện thanh công cụ
          </button>
        </div>
      ) : (
      <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
              {quiz.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Đã làm {filterCounts.answered}/{filterCounts.all} câu • Đúng {filterCounts.correct}{' '}
              ({accuracy}%)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSwitchToExam && (
              <button
                onClick={onSwitchToExam}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-colors cursor-pointer"
                title="Chuyển sang chế độ Thi thử tính giờ, ẩn đáp án, cắm cờ"
              >
                <Clock className="w-3.5 h-3.5" />
                Thi thử
              </button>
            )}

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-600 hover:text-white dark:bg-indigo-500/15 dark:hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 transition-colors cursor-pointer"
              title="Xuất bộ câu hỏi sạch (PDF A4, Word .doc hoặc HTML) — không dính tên web/URL"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất đề
            </button>

            <button
              onClick={() => onUpdateSettings({ soundEffects: !settings.soundEffects })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                settings.soundEffects
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
              title="Bật/tắt âm thanh phản hồi khi chọn đáp án"
            >
              {settings.soundEffects ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Âm báo</span>
            </button>

            <button
              onClick={() => setZenMode(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-indigo-100 dark:bg-slate-800 dark:hover:bg-indigo-950/60 text-slate-700 hover:text-indigo-700 dark:text-slate-200 dark:hover:text-indigo-300 transition-colors cursor-pointer"
              title="Chế độ Tập trung tuyệt đối (Ẩn sidebar & thanh lọc — Phím tắt: Z)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Zen</span>
            </button>

            <button
              onClick={handleToggleShuffle}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                shuffledOrder
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
              title="Xáo trộn thứ tự câu hỏi"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {shuffledOrder ? 'Đang xáo trộn' : 'Xáo trộn'}
            </button>

            <button
              onClick={() => onUpdateSettings({ shuffleOptions: !settings.shuffleOptions })}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                settings.shuffleOptions
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
              title="Trộn vị trí đáp án A-D để tránh học vẹt hoặc lộ quy luật đáp án"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              Trộn A-D
            </button>

            <button
              onClick={handleResetFiltered}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              title="Làm lại các câu trong mục đang lọc"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Làm lại mục lọc
            </button>

            <button
              onClick={() => setMapOpenMobile(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 cursor-pointer"
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              Sơ đồ
            </button>

            <button
              onClick={onBack}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Thoát
            </button>
          </div>
        </div>

        {/* Filters + Auto-Advance Controls */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          {/* Status filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => {
              const active = filter === btn.id;
              return (
                <button
                  key={btn.id}
                  onClick={() => {
                    stopCountdown();
                    setPinnedId(null);
                    setFilter(btn.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span>{btn.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-md text-[11px] ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {btn.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Topic + Auto-advance */}
          <div className="flex flex-wrap items-center gap-2.5">
            {topics.length > 1 && (
              <div className="relative inline-flex items-center">
                <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                <select
                  value={topicFilter}
                  onChange={(e) => {
                    stopCountdown();
                    setPinnedId(null);
                    setTopicFilter(e.target.value);
                  }}
                  className="pl-8 pr-7 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-transparent focus:border-indigo-500 focus:outline-none cursor-pointer max-w-[230px] truncate"
                  aria-label="Lọc theo chuyên đề"
                >
                  <option value="all">Tất cả chuyên đề ({topics.length})</option>
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Auto-advance toggle + speed */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={settings.autoAdvance}
                  onChange={(e) => {
                    if (!e.target.checked) stopCountdown();
                    onUpdateSettings({ autoAdvance: e.target.checked });
                  }}
                  className="rounded accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
                />
                <Timer className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Tự chuyển</span>
              </label>

              {settings.autoAdvance && (
                <div className="inline-flex items-center gap-0.5 pl-1 border-l border-slate-300 dark:border-slate-700">
                  {DELAY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => onUpdateSettings({ autoAdvanceDelay: opt.value })}
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        settings.autoAdvanceDelay === opt.value
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Main Content + Sticky Question Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Question Card Column */}
        <div className={`${zenMode ? 'lg:col-span-10 lg:col-start-2 xl:col-span-8 xl:col-start-3' : 'lg:col-span-8'} space-y-4`}>
          {!currentQuestion ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4 shadow-sm">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Không có câu hỏi nào trong mục này!
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Bạn đã hoàn thành hết hoặc chưa gắn dấu câu hỏi nào phù hợp với bộ lọc hiện tại.
                </p>
              </div>
              <button
                onClick={() => {
                  setFilter('all');
                  setTopicFilter('all');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                Xem tất cả câu hỏi
              </button>
            </div>
          ) : (
            <div className="surface-card relative overflow-hidden rounded-3xl p-5 sm:p-7 space-y-6">
              {/* Sleek top progress strip */}
              <div className="absolute inset-x-0 top-0 h-1 bg-slate-100 dark:bg-slate-800/80">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(((currentIndex + 1) / Math.max(1, filteredQuestions.length)) * 100)
                    )}%`,
                  }}
                />
              </div>
              {/* Question Header & Bookmark Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-bold bg-indigo-600 text-white">
                    Câu {currentQuestion.id}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    ({currentIndex + 1}/{filteredQuestions.length})
                  </span>
                  {currentQuestion.topic && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {currentQuestion.topic}
                    </span>
                  )}
                </div>

                {/* Personal Bookmark Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleToggleStar}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      isStarred
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    title="Đánh dấu câu hay nên ôn (Phím tắt: S)"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isStarred ? 'fill-amber-400 text-amber-500' : ''
                      }`}
                    />
                    <span>Câu hay</span>
                  </button>

                  <button
                    onClick={handleToggleHard}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      isHard
                        ? 'bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-700 text-orange-700 dark:text-orange-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    title="Đánh dấu câu khó cần cày kỹ (Phím tắt: H)"
                  >
                    <Flame
                      className={`w-3.5 h-3.5 ${
                        isHard ? 'fill-orange-500 text-orange-500' : ''
                      }`}
                    />
                    <span>Câu khó</span>
                  </button>

                  <button
                    onClick={() => setNoteOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      savedNote || noteOpen
                        ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    title="Ghi chú mẹo nhớ cá nhân cho câu này (Phím tắt: N)"
                  >
                    <StickyNote className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{savedNote ? 'Đã ghi chú' : 'Ghi chú'}</span>
                  </button>
                </div>
              </div>

              {/* Personal Sticky Note Display / Editor */}
              {(noteOpen || savedNote) && (
                <div className="rounded-2xl bg-amber-50/85 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-500/30 p-3.5 space-y-2 animate-fade-up">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      <StickyNote className="w-3.5 h-3.5" />
                      Ghi chú cá nhân (tự lưu & đồng bộ Cloud)
                    </span>
                    {!noteOpen && (
                      <button
                        type="button"
                        onClick={() => setNoteOpen(true)}
                        className="text-xs font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        Sửa
                      </button>
                    )}
                  </div>
                  {noteOpen ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Ghi mẹo nhớ nhanh, bẫy hay nhầm cho câu này..."
                        className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-700/60 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 resize-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        {savedNote && (
                          <button
                            type="button"
                            onClick={() => {
                              setNoteDraft('');
                              handleSaveNote('');
                              setNoteOpen(false);
                            }}
                            className="px-3 py-1 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            Xóa ghi chú
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setNoteDraft(savedNote);
                            setNoteOpen(false);
                          }}
                          className="px-3 py-1 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Đóng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSaveNote(noteDraft);
                            setNoteOpen(false);
                          }}
                          className="px-3.5 py-1 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                        >
                          Lưu ghi chú
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-amber-950 dark:text-amber-100 whitespace-pre-wrap leading-relaxed">
                      {savedNote}
                    </p>
                  )}
                </div>
              )}

              {/* Question Text */}
              <h2 className="font-display text-[18px] sm:text-[21px] font-bold text-slate-900 dark:text-white leading-[1.58] tracking-[-0.01em]">
                {currentQuestion.question}
              </h2>

              {/* Tactile Keycap Options */}
              <div className="space-y-3">
                {optionOrder.map((origIdx, displayIdx) => {
                  const optText = currentQuestion.options[origIdx];
                  const isCorrectOpt = origIdx === currentQuestion.answer;
                  const isSelectedOpt = selectedAnswer === origIdx;

                  let containerStyle =
                    'border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/80 hover:border-indigo-400 dark:hover:border-indigo-500/80 hover:bg-indigo-50/45 dark:hover:bg-indigo-500/10 hover:-translate-y-[1px] hover:shadow-md hover:shadow-indigo-500/5';
                  let badgeStyle =
                    'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 shadow-[0_2px_0_rgba(15,23,42,0.06)]';
                  let animClass = '';

                  if (isAnswered) {
                    if (isCorrectOpt) {
                      containerStyle =
                        'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-100 shadow-md shadow-emerald-500/10';
                      badgeStyle = 'bg-emerald-600 text-white border border-emerald-500';
                      animClass = 'animate-pop-in';
                    } else if (isSelectedOpt) {
                      containerStyle =
                        'border-rose-500 bg-rose-50/90 dark:bg-rose-500/15 text-rose-950 dark:text-rose-100 shadow-sm';
                      badgeStyle = 'bg-rose-600 text-white border border-rose-500';
                      animClass = 'animate-shake-wrong';
                    } else {
                      containerStyle =
                        'border-slate-200/60 dark:border-slate-800/60 opacity-55 bg-slate-50/40 dark:bg-slate-900/40';
                      badgeStyle =
                        'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-transparent';
                    }
                  }

                  return (
                    <button
                      key={origIdx}
                      onClick={() => handleSelectOption(origIdx)}
                      disabled={isAnswered}
                      className={`group w-full text-left p-4 rounded-2xl border-2 transition-all duration-150 flex items-start gap-3.5 ${
                        isAnswered ? 'cursor-default' : 'cursor-pointer active:scale-[0.992]'
                      } ${containerStyle} ${animClass}`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl font-extrabold text-sm flex items-center justify-center shrink-0 transition-all ${badgeStyle}`}
                      >
                        {OPTION_LABELS[displayIdx] ?? displayIdx + 1}
                      </span>
                      <span className="flex-1 text-sm sm:text-[15.5px] leading-relaxed pt-0.5 font-medium">
                        {optText}
                      </span>
                      {isAnswered && isCorrectOpt && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                      )}
                      {isAnswered && isSelectedOpt && !isCorrectOpt && (
                        <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-1" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Auto-advance Countdown Banner */}
              {countdownMs !== null && (
                <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs sm:text-sm font-semibold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5">
                      <Timer className="w-4 h-4" />
                      {countdownPaused
                        ? 'Đã tạm dừng tự chuyển câu'
                        : `Tự chuyển câu sau ${(countdownMs / 1000).toFixed(1)}s...`}
                    </span>
                    <button
                      onClick={togglePauseCountdown}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
                    >
                      {countdownPaused ? (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" /> Tiếp tục
                        </>
                      ) : (
                        <>
                          <Pause className="w-3.5 h-3.5" /> Tạm dừng
                        </>
                      )}
                    </button>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-indigo-200/70 dark:bg-indigo-900 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-75"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (countdownMs / settings.autoAdvanceDelay) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Explanation Box */}
              {isAnswered && currentQuestion.explanation && (
                <div className="rounded-2xl bg-gradient-to-br from-indigo-50/70 via-slate-50/90 to-white dark:from-indigo-950/35 dark:via-slate-800/70 dark:to-slate-900/70 border border-indigo-200/70 dark:border-indigo-500/25 border-l-4 border-l-indigo-500 p-4 sm:p-5 space-y-1.5 animate-fade-up">
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Giải thích chi tiết
                  </div>
                  <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 leading-relaxed">
                    {currentQuestion.explanation}
                  </p>
                </div>
              )}

              {/* Navigation Footer */}
              <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={goPrev}
                  disabled={currentIndex <= 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Câu trước
                </button>

                <span className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {currentIndex + 1} / {filteredQuestions.length}
                </span>

                <button
                  onClick={goNext}
                  disabled={
                    currentIndex >= filteredQuestions.length - 1 &&
                    !(pinnedId !== null && !matchesBaseFilter(currentQuestion, filter))
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-sm transition-colors cursor-pointer"
                >
                  Câu tiếp
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Keyboard Shortcuts Hint (Desktop) */}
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
                S
              </kbd>{' '}
              ⭐ Hay
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                H
              </kbd>{' '}
              🔥 Khó
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                N
              </kbd>{' '}
              📝 Ghi chú
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                Z
              </kbd>{' '}
              Zen
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]">
                Space
              </kbd>{' '}
              Tạm dừng
            </span>
          </div>
        </div>

        {/* Desktop Sticky Question Map */}
        {!zenMode && (
          <aside className="hidden lg:block lg:col-span-4 sticky top-28 surface-card rounded-3xl p-5">
            {renderQuestionMap()}
          </aside>
        )}
      </div>

      {/* Mobile Question Map Drawer */}
      {mapOpenMobile && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMapOpenMobile(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 max-h-[80vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end mb-2">
              <button
                onClick={() => setMapOpenMobile(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderQuestionMap()}
          </div>
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        kind="questions"
        title={quiz.title}
        subtitle={`${questions.length} câu hỏi`}
        items={exportScopes[0]?.items ?? []}
        scopes={exportScopes}
        defaultLayout="separate-key"
      />
    </div>
  );
}
