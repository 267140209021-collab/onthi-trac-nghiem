import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Filter,
  Flame,
  Layers,
  ListChecks,
  Loader2,
  RotateCcw,
  Search,
  Shuffle,
  Skull,
  Sparkles,
  Star,
  Tag,
  Trophy,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { Question, QuizMeta, QuizProgress, Section, Subject } from '../types';
import type { ExportQuestionItem } from '../utils/exportDocument';
import { ExportModal, type QuestionScopeOption } from './ExportModal';

interface ReviewHubViewProps {
  subject: Subject;
  allProgress: Record<string, QuizProgress>;
  onUpdateQuizProgress: (quizId: string, next: QuizProgress) => void;
  onBack: () => void;
}

interface ReviewItem {
  key: string; // `${quizId}#${question.id}`
  sectionId: string;
  sectionName: string;
  quiz: QuizMeta;
  question: Question;
  selectedAnswer: number | undefined;
  isWrong: boolean;
  isStarred: boolean;
  isHard: boolean;
  isMastered: boolean;
  repeatWrongCount: number; // number of times missed again during review drills
  priority: number; // higher = more urgent
}

type CategoryFilter = 'all' | 'repeatWrong' | 'urgent' | 'wrong' | 'hard' | 'starred';
type DisplayMode = 'compact' | 'full' | 'flashcard';
type SortMode = 'priority' | 'section';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const LEGACY_MASTERED_PREFIX = 'onthi_v1_review_mastered_';

function loadLegacyMasteredSet(subjectId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${LEGACY_MASTERED_PREFIX}${subjectId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function clearLegacyMastered(subjectId: string): void {
  try {
    localStorage.removeItem(`${LEGACY_MASTERED_PREFIX}${subjectId}`);
  } catch {
    // Ignore storage errors
  }
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isProgressItemWrong(prog: QuizProgress, q: Question): boolean {
  const sel = prog.answers[q.id];
  if (sel === undefined) return false;
  if (prog.correctMap[q.id] !== undefined) {
    return prog.correctMap[q.id] === false;
  }
  return sel !== q.answer;
}

export function ReviewHubView({
  subject,
  allProgress,
  onUpdateQuizProgress,
  onBack,
}: ReviewHubViewProps) {
  const [loadedMap, setLoadedMap] = useState<Record<string, Question[]>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & reading preferences
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [quizFilter, setQuizFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('compact');
  const [sortMode, setSortMode] = useState<SortMode>('priority');
  // Default ON so answered-correctly questions are NOT repeated in future review sessions
  const [hideMastered, setHideMastered] = useState<boolean>(true);

  // Per-card reveal state for flashcard mode
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [exportOpen, setExportOpen] = useState(false);

  // Interactive A-B-C-D Re-practice Drill state
  const [drillItems, setDrillItems] = useState<ReviewItem[] | null>(null);
  const [drillLabel, setDrillLabel] = useState<string>('');
  const [drillOptionOrders, setDrillOptionOrders] = useState<Record<string, number[]>>({});
  const [drillIndex, setDrillIndex] = useState<number>(0);
  const [drillAnswers, setDrillAnswers] = useState<Record<string, number>>({});
  const [drillAutoNext, setDrillAutoNext] = useState<boolean>(true);
  const [drillFinished, setDrillFinished] = useState<boolean>(false);
  const autoNextTimerRef = useRef<number | null>(null);

  // Keep a ref to latest allProgress for safe updates inside callbacks
  const progressRef = useRef(allProgress);
  useEffect(() => {
    progressRef.current = allProgress;
  }, [allProgress]);

  // Clear auto-next timer on unmount
  useEffect(() => {
    return () => {
      if (autoNextTimerRef.current !== null) {
        window.clearTimeout(autoNextTimerRef.current);
      }
    };
  }, []);

  // Legacy mastered fallback (for items marked before moving mastered into QuizProgress)
  const legacyMasteredSet = useMemo(() => loadLegacyMasteredSet(subject.id), [subject.id]);

  // Identify quizzes that have at least one wrong / starred / hard / repeatWrong item
  const relevantQuizzes = useMemo(() => {
    const list: { section: Section; quiz: QuizMeta }[] = [];
    for (const section of subject.sections) {
      for (const quiz of section.quizzes) {
        const prog = allProgress[quiz.id];
        if (!prog) continue;
        const hasWrong = Object.keys(prog.answers).some(
          (idStr) => prog.correctMap[Number(idStr)] === false
        );
        const hasRepeatWrong = Object.values(prog.repeatWrong ?? {}).some((c) => c > 0);
        if (hasWrong || prog.starred.length > 0 || prog.hard.length > 0 || hasRepeatWrong) {
          list.push({ section, quiz });
        }
      }
    }
    return list;
  }, [subject.sections, allProgress]);

  // Fetch JSON only for quizzes with review items
  useEffect(() => {
    let active = true;
    const missing = relevantQuizzes.filter(({ quiz }) => !loadedMap[quiz.id]);
    if (missing.length === 0) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    Promise.all(
      missing.map(async ({ quiz }) => {
        const url = quiz.file.startsWith('./') ? quiz.file : `./${quiz.file}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} (${quiz.title})`);
        const data = (await res.json()) as Question[];
        return [quiz.id, data] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        setLoadedMap((prev) => {
          const next = { ...prev };
          for (const [id, data] of entries) {
            next[id] = data;
          }
          return next;
        });
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(`Không thể tải một số bộ đề (${String(err)})`);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [relevantQuizzes, loadedMap]);

  // Build master list of review items using accurate correctMap (consistent with SectionView!)
  const allItems = useMemo<ReviewItem[]>(() => {
    const items: ReviewItem[] = [];
    for (const { section, quiz } of relevantQuizzes) {
      const qs = loadedMap[quiz.id];
      const prog = allProgress[quiz.id];
      if (!qs || !prog) continue;

      const starSet = new Set(prog.starred);
      const hardSet = new Set(prog.hard);
      const masteredIds = new Set(prog.reviewMastered ?? []);
      const repeatWrongMap = prog.repeatWrong ?? {};

      for (const q of qs) {
        const sel = prog.answers[q.id];
        const isWrong = isProgressItemWrong(prog, q);
        const isStarred = starSet.has(q.id);
        const isHard = hardSet.has(q.id);
        const repeatWrongCount = repeatWrongMap[q.id] ?? 0;

        if (!isWrong && !isStarred && !isHard && repeatWrongCount === 0) continue;

        const key = `${quiz.id}#${q.id}`;
        const isMastered = masteredIds.has(q.id) || legacyMasteredSet.has(key);

        let priority = 1;
        if (repeatWrongCount > 0) priority = 5 + Math.min(repeatWrongCount, 5);
        else if (isWrong && (isHard || isStarred)) priority = 4;
        else if (isWrong) priority = 3;
        else if (isHard) priority = 2;

        items.push({
          key,
          sectionId: section.id,
          sectionName: section.name,
          quiz,
          question: q,
          selectedAnswer: sel,
          isWrong,
          isStarred,
          isHard,
          isMastered,
          repeatWrongCount,
          priority,
        });
      }
    }
    return items;
  }, [relevantQuizzes, loadedMap, allProgress, legacyMasteredSet]);

  // Scope items by Section + Quiz + Topic for accurate contextual counts
  const scopeFilteredByLocation = useMemo(() => {
    return allItems.filter((item) => {
      if (sectionFilter !== 'all' && item.sectionId !== sectionFilter) return false;
      if (quizFilter !== 'all' && item.quiz.id !== quizFilter) return false;
      if (topicFilter !== 'all' && (item.question.topic || 'Chưa phân chủ đề') !== topicFilter) {
        return false;
      }
      return true;
    });
  }, [allItems, sectionFilter, quizFilter, topicFilter]);

  const counts = useMemo(() => {
    let repeatWrong = 0;
    let urgent = 0;
    let wrong = 0;
    let hard = 0;
    let starred = 0;
    let mastered = 0;
    let remaining = 0;
    for (const item of scopeFilteredByLocation) {
      if (item.repeatWrongCount > 0) repeatWrong++;
      if (item.isWrong && (item.isHard || item.isStarred)) urgent++;
      if (item.isWrong) wrong++;
      if (item.isHard) hard++;
      if (item.isStarred) starred++;
      if (item.isMastered) mastered++;
      else remaining++;
    }
    return {
      all: scopeFilteredByLocation.length,
      repeatWrong,
      urgent,
      wrong,
      hard,
      starred,
      mastered,
      remaining,
    };
  }, [scopeFilteredByLocation]);

  const availableSections = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; count: number }>();
    for (const item of allItems) {
      const existing = seen.get(item.sectionId);
      if (existing) existing.count++;
      else seen.set(item.sectionId, { id: item.sectionId, name: item.sectionName, count: 1 });
    }
    return Array.from(seen.values());
  }, [allItems]);

  const availableQuizzes = useMemo(() => {
    const seen = new Map<string, { id: string; title: string; count: number }>();
    for (const item of allItems) {
      if (sectionFilter !== 'all' && item.sectionId !== sectionFilter) continue;
      const existing = seen.get(item.quiz.id);
      if (existing) existing.count++;
      else seen.set(item.quiz.id, { id: item.quiz.id, title: item.quiz.title, count: 1 });
    }
    return Array.from(seen.values());
  }, [allItems, sectionFilter]);

  const availableTopics = useMemo(() => {
    const seen = new Map<string, { topic: string; count: number; remaining: number }>();
    for (const item of allItems) {
      if (sectionFilter !== 'all' && item.sectionId !== sectionFilter) continue;
      if (quizFilter !== 'all' && item.quiz.id !== quizFilter) continue;
      const topic = item.question.topic || 'Chưa phân chủ đề';
      const existing = seen.get(topic);
      if (existing) {
        existing.count++;
        if (!item.isMastered) existing.remaining++;
      } else {
        seen.set(topic, { topic, count: 1, remaining: item.isMastered ? 0 : 1 });
      }
    }
    return Array.from(seen.values());
  }, [allItems, sectionFilter, quizFilter]);

  const filteredItems = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const list = scopeFilteredByLocation.filter((item) => {
      if (category === 'repeatWrong' && item.repeatWrongCount <= 0) return false;
      if (category === 'urgent' && !(item.isWrong && (item.isHard || item.isStarred))) return false;
      if (category === 'wrong' && !item.isWrong) return false;
      if (category === 'hard' && !item.isHard) return false;
      if (category === 'starred' && !item.isStarred) return false;
      if (hideMastered && item.isMastered) return false;
      if (qLower) {
        const hay =
          `${item.question.question} ${item.question.options[item.question.answer] ?? ''} ${item.question.explanation ?? ''} ${item.question.topic ?? ''}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    if (sortMode === 'priority') {
      return [...list].sort(
        (a, b) =>
          b.priority - a.priority ||
          b.repeatWrongCount - a.repeatWrongCount ||
          a.question.id - b.question.id
      );
    }
    return list;
  }, [scopeFilteredByLocation, category, hideMastered, searchQuery, sortMode]);

  // Group by section when sortMode === 'section'
  const groupedBySection = useMemo(() => {
    if (sortMode !== 'section') return null;
    const groups: { sectionId: string; sectionName: string; items: ReviewItem[] }[] = [];
    const idxMap = new Map<string, number>();
    for (const item of filteredItems) {
      const existingIdx = idxMap.get(item.sectionId);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(item);
      } else {
        idxMap.set(item.sectionId, groups.length);
        groups.push({
          sectionId: item.sectionId,
          sectionName: item.sectionName,
          items: [item],
        });
      }
    }
    return groups;
  }, [filteredItems, sortMode]);

  // Persist mastered / repeatWrong directly inside QuizProgress (syncs 2-way with Cloud Gist!)
  const setItemMastered = useCallback(
    (item: ReviewItem, mastered: boolean) => {
      const prog = progressRef.current[item.quiz.id];
      if (!prog) return;
      const cur = new Set(prog.reviewMastered ?? []);
      if (mastered) cur.add(item.question.id);
      else cur.delete(item.question.id);
      onUpdateQuizProgress(item.quiz.id, {
        ...prog,
        reviewMastered: Array.from(cur),
      });
    },
    [onUpdateQuizProgress]
  );

  const toggleMastered = useCallback(
    (item: ReviewItem) => {
      setItemMastered(item, !item.isMastered);
    },
    [setItemMastered]
  );

  const recordRepeatWrong = useCallback(
    (item: ReviewItem): number => {
      const prog = progressRef.current[item.quiz.id];
      if (!prog) return 1;
      const nextCount = (prog.repeatWrong?.[item.question.id] ?? 0) + 1;
      const nextMastered = (prog.reviewMastered ?? []).filter((id) => id !== item.question.id);
      onUpdateQuizProgress(item.quiz.id, {
        ...prog,
        reviewMastered: nextMastered,
        repeatWrong: {
          ...(prog.repeatWrong ?? {}),
          [item.question.id]: nextCount,
        },
      });
      return nextCount;
    },
    [onUpdateQuizProgress]
  );

  const clearRepeatWrongItem = useCallback(
    (item: ReviewItem) => {
      const prog = progressRef.current[item.quiz.id];
      if (!prog || !prog.repeatWrong?.[item.question.id]) return;
      const nextMap = { ...prog.repeatWrong };
      delete nextMap[item.question.id];
      onUpdateQuizProgress(item.quiz.id, {
        ...prog,
        repeatWrong: nextMap,
      });
    },
    [onUpdateQuizProgress]
  );

  const resetAllMasteredInScope = useCallback(() => {
    const byQuiz = new Map<string, Set<number>>();
    for (const it of scopeFilteredByLocation) {
      if (!it.isMastered) continue;
      if (!byQuiz.has(it.quiz.id)) byQuiz.set(it.quiz.id, new Set());
      byQuiz.get(it.quiz.id)!.add(it.question.id);
    }
    for (const [quizId, idsToClear] of byQuiz.entries()) {
      const prog = progressRef.current[quizId];
      if (!prog) continue;
      const remaining = (prog.reviewMastered ?? []).filter((id) => !idsToClear.has(id));
      onUpdateQuizProgress(quizId, {
        ...prog,
        reviewMastered: remaining,
      });
    }
    clearLegacyMastered(subject.id);
  }, [scopeFilteredByLocation, onUpdateQuizProgress, subject.id]);

  const handleToggleStar = useCallback(
    (item: ReviewItem) => {
      const prog = progressRef.current[item.quiz.id];
      if (!prog) return;
      const exists = prog.starred.includes(item.question.id);
      const starred = exists
        ? prog.starred.filter((id) => id !== item.question.id)
        : [...prog.starred, item.question.id];
      onUpdateQuizProgress(item.quiz.id, { ...prog, starred });
    },
    [onUpdateQuizProgress]
  );

  const handleToggleHard = useCallback(
    (item: ReviewItem) => {
      const prog = progressRef.current[item.quiz.id];
      if (!prog) return;
      const exists = prog.hard.includes(item.question.id);
      const hard = exists
        ? prog.hard.filter((id) => id !== item.question.id)
        : [...prog.hard, item.question.id];
      onUpdateQuizProgress(item.quiz.id, { ...prog, hard });
    },
    [onUpdateQuizProgress]
  );

  const startDrillWithPool = useCallback((poolSource: ReviewItem[], label: string, shuffled = true) => {
    if (poolSource.length === 0) return;
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    const pool = shuffled ? shuffleArray(poolSource) : [...poolSource];
    const orders: Record<string, number[]> = {};
    for (const item of pool) {
      orders[item.key] = shuffleArray(
        Array.from({ length: item.question.options.length }, (_, i) => i)
      );
    }
    setDrillItems(pool);
    setDrillLabel(label);
    setDrillOptionOrders(orders);
    setDrillIndex(0);
    setDrillAnswers({});
    setDrillFinished(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleDrillSelect = useCallback(
    (activeItem: ReviewItem, origIdx: number) => {
      if (drillAnswers[activeItem.key] !== undefined) return;
      setDrillAnswers((prev) => ({ ...prev, [activeItem.key]: origIdx }));

      const isCorrect = origIdx === activeItem.question.answer;
      if (isCorrect) {
        // Automatically mark mastered so this question is NOT repeated in future review sessions
        setItemMastered(activeItem, true);

        if (drillAutoNext && drillItems) {
          if (autoNextTimerRef.current !== null) {
            window.clearTimeout(autoNextTimerRef.current);
          }
          autoNextTimerRef.current = window.setTimeout(() => {
            autoNextTimerRef.current = null;
            setDrillIndex((curIdx) => {
              if (curIdx < drillItems.length - 1) return curIdx + 1;
              setDrillFinished(true);
              return curIdx;
            });
          }, 1350);
        }
      } else {
        // Missed again during review -> record as Sai lần 2+ and unmark mastered!
        recordRepeatWrong(activeItem);
      }
    },
    [drillAnswers, drillAutoNext, drillItems, recordRepeatWrong, setItemMastered]
  );

  // Keyboard shortcuts during A-B-C-D Drill Mode
  useEffect(() => {
    if (!drillItems || drillFinished) return;
    const activeItem = drillItems[drillIndex];
    if (!activeItem) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const key = e.key.toLowerCase();
      const order =
        drillOptionOrders[activeItem.key] ??
        Array.from({ length: activeItem.question.options.length }, (_, i) => i);

      const letterMap: Record<string, number> = {
        a: 0,
        b: 1,
        c: 2,
        d: 3,
        '1': 0,
        '2': 1,
        '3': 2,
        '4': 3,
      };
      if (key in letterMap) {
        const dispIdx = letterMap[key];
        const origIdx = order[dispIdx];
        if (origIdx !== undefined && drillAnswers[activeItem.key] === undefined) {
          e.preventDefault();
          handleDrillSelect(activeItem, origIdx);
        }
        return;
      }

      if (e.key === 'ArrowRight' || (e.key === 'Enter' && drillAnswers[activeItem.key] !== undefined)) {
        e.preventDefault();
        if (autoNextTimerRef.current !== null) {
          window.clearTimeout(autoNextTimerRef.current);
          autoNextTimerRef.current = null;
        }
        if (drillIndex < drillItems.length - 1) {
          setDrillIndex((i) => i + 1);
        } else if (drillAnswers[activeItem.key] !== undefined) {
          setDrillFinished(true);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (autoNextTimerRef.current !== null) {
          window.clearTimeout(autoNextTimerRef.current);
          autoNextTimerRef.current = null;
        }
        setDrillIndex((i) => Math.max(0, i - 1));
      } else if (key === 's') {
        e.preventDefault();
        handleToggleStar(activeItem);
      } else if (key === 'h') {
        e.preventDefault();
        handleToggleHard(activeItem);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    drillItems,
    drillFinished,
    drillIndex,
    drillOptionOrders,
    drillAnswers,
    handleDrillSelect,
    handleToggleStar,
    handleToggleHard,
  ]);

  const masteredPct =
    counts.all > 0 ? Math.min(100, Math.round((counts.mastered / counts.all) * 100)) : 0;

  const toExportList = useCallback(
    (list: ReviewItem[]): ExportQuestionItem[] =>
      list.map((it) => ({
        id: it.question.id,
        question: it.question.question,
        options: it.question.options,
        answer: it.question.answer,
        explanation: it.question.explanation,
        topic: it.question.topic,
        note: allProgress[it.quiz.id]?.notes?.[it.question.id],
      })),
    [allProgress]
  );

  const exportScopes = useMemo<QuestionScopeOption[]>(() => {
    const filteredList = toExportList(filteredItems);
    const allList = toExportList(scopeFilteredByLocation);
    if (filteredItems.length < scopeFilteredByLocation.length && filteredItems.length > 0) {
      return [
        {
          id: 'filtered',
          label: 'Danh sách đang lọc',
          items: filteredList,
          subtitle: `${filteredList.length} câu hỏi cần ôn (${subject.name})`,
        },
        {
          id: 'all',
          label: 'Tất cả trong mục đang chọn',
          items: allList,
          subtitle: `${allList.length} câu hỏi cần ôn (${subject.name})`,
        },
      ];
    }
    return [
      {
        id: 'all',
        label: 'Danh sách đang chọn',
        items: filteredList.length > 0 ? filteredList : allList,
        subtitle: `${(filteredList.length > 0 ? filteredList : allList).length} câu hỏi cần ôn (${subject.name})`,
      },
    ];
  }, [filteredItems, scopeFilteredByLocation, subject.name, toExportList]);

  // ==================== INTERACTIVE A-B-C-D DRILL VIEW ====================
  if (drillItems) {
    const drillDoneCount = Object.keys(drillAnswers).length;
    const drillCorrectCount = drillItems.reduce((acc, it) => {
      const a = drillAnswers[it.key];
      return acc + (a !== undefined && a === it.question.answer ? 1 : 0);
    }, 0);
    const sessionMissedItems = drillItems.filter((it) => {
      const a = drillAnswers[it.key];
      return a !== undefined && a !== it.question.answer;
    });
    const drillWrongCount = sessionMissedItems.length;

    if (drillFinished) {
      const scorePct =
        drillDoneCount > 0 ? Math.round((drillCorrectCount / drillDoneCount) * 100) : 0;

      return (
        <div className="max-w-2xl mx-auto space-y-5 animate-fade-up">
          <div className="surface-card rounded-3xl p-6 sm:p-8 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <Trophy className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Hoàn thành phiên luyện lại
              </div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Đúng {drillCorrectCount}/{drillDoneCount} câu ({scorePct}%)
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {drillCorrectCount > 0 && (
                  <>
                    <strong>{drillCorrectCount} câu làm đúng</strong> đã tự động đánh dấu{' '}
                    <strong>Đã ôn qua</strong> (sẽ không lặp lại ở lượt sau).
                  </>
                )}
                {drillWrongCount > 0 && (
                  <>
                    {' '}
                    <strong>{drillWrongCount} câu làm sai</strong> đã được ghi vào nhóm{' '}
                    <strong className="text-rose-600 dark:text-rose-400">💀 Sai lần 2+</strong> để
                    ưu tiên cày lại!
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 p-3.5">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  ✅ Đã qua (ẩn lượt sau)
                </div>
                <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                  {drillCorrectCount}
                </div>
              </div>
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/60 p-3.5">
                <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  💀 Bị sai lần 2+
                </div>
                <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-0.5 tabular-nums">
                  {drillWrongCount}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {sessionMissedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startDrillWithPool(
                      sessionMissedItems,
                      `Cày lại ${sessionMissedItems.length} câu vừa sai lần 2+`,
                      true
                    )
                  }
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-bold bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-700 hover:to-orange-700 text-white shadow-lg shadow-rose-500/25 cursor-pointer"
                >
                  <Skull className="w-4 h-4" />
                  Làm lại ngay {sessionMissedItems.length} câu vừa sai
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDrillItems(null);
                  setDrillFinished(false);
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Về Sổ tay Tổng ôn
              </button>
            </div>
          </div>
        </div>
      );
    }

    const activeItem = drillItems[drillIndex];
    const liveProg = allProgress[activeItem.quiz.id];
    const liveStarred = liveProg ? liveProg.starred.includes(activeItem.question.id) : activeItem.isStarred;
    const liveHard = liveProg ? liveProg.hard.includes(activeItem.question.id) : activeItem.isHard;
    const liveRepeatCount =
      liveProg?.repeatWrong?.[activeItem.question.id] ?? activeItem.repeatWrongCount;

    const order =
      drillOptionOrders[activeItem.key] ??
      Array.from({ length: activeItem.question.options.length }, (_, i) => i);
    const selected = drillAnswers[activeItem.key];
    const answered = selected !== undefined;
    const answeredCorrect = answered && selected === activeItem.question.answer;
    const pct = Math.round(((drillIndex + 1) / drillItems.length) * 100);

    return (
      <div className="max-w-3xl mx-auto space-y-4 animate-fade-up">
        {/* Drill Top Bar */}
        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span className="truncate">{drillLabel || 'Luyện lại trắc nghiệm A–D'}</span>
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                Câu {drillIndex + 1}/{drillItems.length} • Đúng{' '}
                <span className="text-emerald-600 dark:text-emerald-400">{drillCorrectCount}</span> •
                Sai lần 2+{' '}
                <span className="text-rose-600 dark:text-rose-400">{drillWrongCount}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={drillAutoNext}
                  onChange={(e) => setDrillAutoNext(e.target.checked)}
                  className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer"
                />
                Tự chuyển khi đúng
              </label>

              <button
                type="button"
                onClick={() => {
                  if (autoNextTimerRef.current !== null) {
                    window.clearTimeout(autoNextTimerRef.current);
                    autoNextTimerRef.current = null;
                  }
                  setDrillItems(null);
                  setDrillFinished(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Thoát luyện
              </button>
            </div>
          </div>

          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Question Card */}
        <div className="surface-card rounded-3xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg text-xs font-extrabold bg-indigo-600 text-white tabular-nums">
                {drillIndex + 1} / {drillItems.length}
              </span>
              {liveRepeatCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold bg-rose-600 text-white">
                  <Skull className="w-3 h-3" />
                  Sai lần {liveRepeatCount + 1}
                </span>
              )}
              {activeItem.isWrong && (
                <span className="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                  ❌ Từng sai
                </span>
              )}
              {liveHard && (
                <span className="px-2 py-1 rounded-lg text-[11px] font-bold bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
                  🔥 Khó
                </span>
              )}
              {liveStarred && (
                <span className="px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  ⭐ Hay
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleToggleStar(activeItem)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  liveStarred
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-600'
                }`}
                title="Gắn / bỏ Câu hay (S)"
              >
                <Star className={`w-3.5 h-3.5 ${liveStarred ? 'fill-amber-400' : ''}`} />
                Hay
              </button>
              <button
                type="button"
                onClick={() => handleToggleHard(activeItem)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  liveHard
                    ? 'bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-700 text-orange-700 dark:text-orange-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-orange-600'
                }`}
                title="Gắn / bỏ Câu khó (H)"
              >
                <Flame className={`w-3.5 h-3.5 ${liveHard ? 'fill-orange-500' : ''}`} />
                Khó
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              <strong>{activeItem.quiz.title}</strong> • Câu {activeItem.question.id}
            </span>
            {activeItem.question.topic && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                <Tag className="w-3 h-3 text-indigo-500" />
                {activeItem.question.topic}
              </span>
            )}
          </div>

          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-relaxed">
            {activeItem.question.question}
          </h2>

          <div className="space-y-2.5">
            {order.map((origIdx, dispIdx) => {
              const isCorrectOpt = origIdx === activeItem.question.answer;
              const isSelectedOpt = selected === origIdx;

              let style =
                'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20';
              let badge = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';

              if (answered) {
                if (isCorrectOpt) {
                  style =
                    'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100';
                  badge = 'bg-emerald-600 text-white';
                } else if (isSelectedOpt) {
                  style =
                    'border-rose-500 bg-rose-50/90 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100';
                  badge = 'bg-rose-600 text-white';
                } else {
                  style = 'border-slate-200/60 dark:border-slate-800/60 opacity-55';
                }
              }

              return (
                <button
                  key={origIdx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleDrillSelect(activeItem, origIdx)}
                  className={`w-full text-left p-4 rounded-2xl border-2 flex items-start gap-3 transition-all ${
                    answered ? 'cursor-default' : 'cursor-pointer active:scale-[0.99]'
                  } ${style}`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5 ${badge}`}
                  >
                    {OPTION_LABELS[dispIdx] ?? dispIdx + 1}
                  </span>
                  <span className="flex-1 text-sm sm:text-base leading-relaxed">
                    {activeItem.question.options[origIdx]}
                  </span>
                  {answered && isCorrectOpt && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  {answered && isSelectedOpt && !isCorrectOpt && (
                    <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Instant Result Feedback Banner */}
          {answered && (
            <div
              className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 border ${
                answeredCorrect
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              }`}
            >
              <span>
                {answeredCorrect
                  ? '✅ Chính xác! Câu này đã được đánh dấu Đã ôn qua — sẽ không bị ôn lặp lại ở lượt sau.'
                  : `💀 Chưa đúng! Đã tự động thêm vào mục Sai lần ${liveRepeatCount + 1} để cày lại kỹ hơn.`}
              </span>
            </div>
          )}

          {answered && activeItem.question.explanation && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 p-4 space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Giải thích
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeItem.question.explanation}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                if (autoNextTimerRef.current !== null) {
                  window.clearTimeout(autoNextTimerRef.current);
                  autoNextTimerRef.current = null;
                }
                setDrillIndex((i) => Math.max(0, i - 1));
              }}
              disabled={drillIndex <= 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Câu trước
            </button>

            <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
              Phím tắt: A–D / 1–4 chọn • ← → chuyển • S sao • H khó
            </span>

            {drillIndex < drillItems.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (autoNextTimerRef.current !== null) {
                    window.clearTimeout(autoNextTimerRef.current);
                    autoNextTimerRef.current = null;
                  }
                  setDrillIndex((i) => Math.min(drillItems.length - 1, i + 1));
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                Câu tiếp
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (autoNextTimerRef.current !== null) {
                    window.clearTimeout(autoNextTimerRef.current);
                    autoNextTimerRef.current = null;
                  }
                  setDrillFinished(true);
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                Xem tổng kết
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const renderCard = (item: ReviewItem, displayNum: number) => {
    const isRevealed = displayMode !== 'flashcard' || Boolean(revealedKeys[item.key]);
    const correctText = item.question.options[item.question.answer];
    const wrongText =
      item.isWrong &&
      item.selectedAnswer !== undefined &&
      item.selectedAnswer !== item.question.answer
        ? item.question.options[item.selectedAnswer]
        : null;

    return (
      <article
        key={item.key}
        className={`print-avoid-break rounded-2xl bg-white dark:bg-slate-900 border p-4 sm:p-5 shadow-sm transition-all space-y-3 ${
          item.isMastered
            ? 'border-emerald-300/70 dark:border-emerald-800/60 opacity-75'
            : item.repeatWrongCount > 0
              ? 'border-rose-400/90 dark:border-rose-700/90 ring-1 ring-rose-500/20'
              : item.isWrong
                ? 'border-rose-200/90 dark:border-rose-900/70'
                : item.isHard
                  ? 'border-orange-200/90 dark:border-orange-900/70'
                  : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        {/* Top Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-extrabold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 tabular-nums">
              #{displayNum}
            </span>
            {item.repeatWrongCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-rose-600 text-white">
                <Skull className="w-3 h-3" />
                Sai lần {item.repeatWrongCount + 1}
              </span>
            )}
            {item.isWrong && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60">
                ❌ Từng làm sai
              </span>
            )}
            {item.isHard && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60">
                🔥 Câu khó
              </span>
            )}
            {item.isStarred && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                ⭐ Câu hay
              </span>
            )}
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {item.quiz.title} • Câu {item.question.id}
            </span>
            {item.question.topic && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {item.question.topic}
              </span>
            )}
          </div>

          {/* Quick Actions (hidden on print) */}
          <div className="flex items-center gap-1.5 print:hidden">
            {item.repeatWrongCount > 0 && (
              <button
                type="button"
                onClick={() => clearRepeatWrongItem(item)}
                className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                title="Xóa nhãn Sai lần 2+"
              >
                Xóa sai lần 2
              </button>
            )}
            <button
              type="button"
              onClick={() => handleToggleStar(item)}
              className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                item.isStarred
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
              }`}
              title={item.isStarred ? 'Bỏ đánh dấu Câu hay' : 'Gắn dấu Câu hay'}
            >
              <Star className={`w-3.5 h-3.5 ${item.isStarred ? 'fill-amber-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => handleToggleHard(item)}
              className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                item.isHard
                  ? 'bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-700 text-orange-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-orange-500'
              }`}
              title={item.isHard ? 'Bỏ đánh dấu Câu khó' : 'Gắn dấu Câu khó'}
            >
              <Flame className={`w-3.5 h-3.5 ${item.isHard ? 'fill-orange-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => toggleMastered(item)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                item.isMastered
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600'
              }`}
              title={
                item.isMastered
                  ? 'Đã ôn qua (không lặp lại). Bấm để đưa lại vào hàng đợi ôn.'
                  : 'Đánh dấu đã nắm vững để không lặp lại câu này'
              }
            >
              <Check className="w-3 h-3" />
              {item.isMastered ? 'Đã qua' : 'Đánh dấu qua'}
            </button>
          </div>
        </div>

        {/* Question Stem */}
        <h3 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
          {item.question.question}
        </h3>

        {/* Answer Area */}
        {!isRevealed ? (
          <button
            type="button"
            onClick={() => setRevealedKeys((prev) => ({ ...prev, [item.key]: true }))}
            className="w-full py-2.5 px-4 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/30 hover:bg-indigo-100/70 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            Tự nhẩm xong? Bấm để hiện đáp án & giải thích
          </button>
        ) : displayMode === 'full' ? (
          <div className="space-y-1.5">
            {item.question.options.map((opt, idx) => {
              const isCorrectOpt = idx === item.question.answer;
              const isWrongSelected =
                item.isWrong && item.selectedAnswer === idx && idx !== item.question.answer;
              return (
                <div
                  key={idx}
                  className={`px-3 py-2 rounded-xl text-xs sm:text-sm flex items-start gap-2.5 border ${
                    isCorrectOpt
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100 font-semibold'
                      : isWrongSelected
                        ? 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 line-through decoration-rose-400/70'
                        : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                      isCorrectOpt
                        ? 'bg-emerald-600 text-white'
                        : isWrongSelected
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {OPTION_LABELS[idx] ?? idx + 1}
                  </span>
                  <span className="flex-1 leading-relaxed">{opt}</span>
                  {isCorrectOpt && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  {isWrongSelected && (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/90 dark:border-emerald-800/70 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-100 leading-relaxed">
                {correctText}
              </div>
            </div>
            {wrongText && (
              <div className="px-3.5 py-2 rounded-xl bg-rose-50/75 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
                <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Từng chọn nhầm:</strong> {wrongText}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Explanation */}
        {isRevealed && item.question.explanation && (
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <span className="font-bold text-indigo-600 dark:text-indigo-400">Giải thích: </span>
            {item.question.explanation}
          </div>
        )}

        {displayMode === 'flashcard' && isRevealed && (
          <div className="flex justify-end print:hidden">
            <button
              type="button"
              onClick={() => setRevealedKeys((prev) => ({ ...prev, [item.key]: false }))}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <EyeOff className="w-3 h-3" />
              Ẩn lại đáp án
            </button>
          </div>
        )}
      </article>
    );
  };

  const repeatWrongPool = useMemo(
    () =>
      scopeFilteredByLocation.filter(
        (it) => it.repeatWrongCount > 0 && (!hideMastered || !it.isMastered)
      ),
    [scopeFilteredByLocation, hideMastered]
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-rose-600 via-orange-600 to-amber-600 text-white p-6 sm:p-7 shadow-2xl shadow-orange-600/20 ring-1 ring-white/20 print:bg-none print:text-slate-900 print:shadow-none print:border print:border-slate-300 print:p-4">
        <div className="absolute inset-0 hero-dot-grid opacity-25 pointer-events-none print:hidden" />
        <div className="absolute -right-10 -top-10 w-52 h-52 rounded-full bg-white/10 blur-2xl pointer-events-none print:hidden" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold backdrop-blur-sm print:hidden">
              <BookOpenCheck className="w-3.5 h-3.5" />
              <span>TRUNG TÂM ÔN LẠI THÔNG MINH • KHÔNG LẶP CÂU ĐÃ QUA</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Tổng hợp câu cần ôn — {subject.name}
            </h1>
            <p className="text-amber-50 text-xs sm:text-sm max-w-2xl leading-relaxed print:hidden">
              Gom chính xác các câu <strong>❌ Làm sai</strong>, <strong>💀 Sai lần 2+</strong>,{' '}
              <strong>🔥 Câu khó</strong> và <strong>⭐ Câu hay</strong>. Làm lại trực tiếp theo
              dạng trắc nghiệm A–D, lọc theo bộ đề & chủ đề — câu nào làm đúng tự động đánh dấu đã
              qua để không bị ôn lặp lại!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
            {counts.all > 0 && (
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                title="Xuất sổ tay ôn tập sạch (PDF A4, Word .doc hoặc HTML) — không dính tên web/URL"
              >
                <Download className="w-4 h-4" />
                Xuất file
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black/15 hover:bg-black/25 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay lại
            </button>
          </div>
        </div>

        {/* Progress Overview (contextual to current Section/Quiz/Topic filter) */}
        <div className="relative grid grid-cols-2 sm:grid-cols-6 gap-2.5 mt-5 pt-5 border-t border-white/20 print:hidden">
          <div className="rounded-2xl bg-white/12 px-3.5 py-2.5 backdrop-blur-sm">
            <div className="text-[11px] text-amber-100">Chưa ôn qua</div>
            <div className="text-xl font-black tabular-nums">{counts.remaining}</div>
          </div>
          <div className="rounded-2xl bg-rose-950/35 border border-white/20 px-3.5 py-2.5 backdrop-blur-sm">
            <div className="text-[11px] text-rose-100">💀 Sai lần 2+</div>
            <div className="text-xl font-black tabular-nums">{counts.repeatWrong}</div>
          </div>
          <div className="rounded-2xl bg-white/12 px-3.5 py-2.5 backdrop-blur-sm">
            <div className="text-[11px] text-amber-100">❌ Từng sai</div>
            <div className="text-xl font-black tabular-nums">{counts.wrong}</div>
          </div>
          <div className="rounded-2xl bg-white/12 px-3.5 py-2.5 backdrop-blur-sm">
            <div className="text-[11px] text-amber-100">🔥 Câu khó</div>
            <div className="text-xl font-black tabular-nums">{counts.hard}</div>
          </div>
          <div className="rounded-2xl bg-white/12 px-3.5 py-2.5 backdrop-blur-sm">
            <div className="text-[11px] text-amber-100">⭐ Câu hay</div>
            <div className="text-xl font-black tabular-nums">{counts.starred}</div>
          </div>
          <div className="rounded-2xl bg-white/15 px-3.5 py-2.5 backdrop-blur-sm">
            <div className="text-[11px] text-amber-100">✅ Đã ôn qua</div>
            <div className="text-xl font-black tabular-nums">
              {counts.mastered}/{counts.all}{' '}
              <span className="text-xs font-semibold">({masteredPct}%)</span>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Action + Filter Controls Bar */}
      <section className="surface-card rounded-3xl p-4 sm:p-5 space-y-4 print:hidden">
        {/* Prominent A-B-C-D Re-Practice Action Strip */}
        {counts.all > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50 via-blue-50 to-violet-50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-violet-950/40 border border-indigo-200/80 dark:border-indigo-500/30">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 fill-current shrink-0" />
                <span>Chế độ Làm lại Trắc nghiệm A–B–C–D (không lặp câu đã qua)</span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                Chọn đúng → tự động ẩn khỏi lượt ôn sau • Chọn sai → tự đưa vào mục{' '}
                <strong className="text-rose-600 dark:text-rose-400">💀 Sai lần 2+</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={filteredItems.length === 0}
                onClick={() =>
                  startDrillWithPool(
                    filteredItems,
                    `Làm lại ${filteredItems.length} câu đang lọc`,
                    true
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-45 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-500/25 transition-all cursor-pointer active:scale-[0.98]"
              >
                <Zap className="w-4 h-4 fill-current" />
                Làm lại {filteredItems.length} câu này (A–D)
              </button>

              {repeatWrongPool.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startDrillWithPool(
                      repeatWrongPool,
                      `Cày riêng ${repeatWrongPool.length} câu Sai lần 2+`,
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-rose-500/25 transition-all cursor-pointer active:scale-[0.98]"
                >
                  <Skull className="w-4 h-4" />
                  Cày {repeatWrongPool.length} câu Sai lần 2+
                </button>
              )}
            </div>
          </div>
        )}

        {/* Location Filters: Section + Quiz + TOPIC */}
        <div className="flex flex-wrap items-center gap-2">
          {availableSections.length > 1 && (
            <div className="relative inline-flex items-center">
              <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <select
                value={sectionFilter}
                onChange={(e) => {
                  setSectionFilter(e.target.value);
                  setQuizFilter('all');
                  setTopicFilter('all');
                }}
                className="pl-8 pr-6 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none max-w-[230px] truncate cursor-pointer border border-slate-200/70 dark:border-slate-700/60"
              >
                <option value="all">Tất cả chương / mục ({allItems.length})</option>
                {availableSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.count})
                  </option>
                ))}
              </select>
            </div>
          )}

          {availableQuizzes.length > 1 && (
            <select
              value={quizFilter}
              onChange={(e) => {
                setQuizFilter(e.target.value);
                setTopicFilter('all');
              }}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none max-w-[240px] truncate cursor-pointer border border-slate-200/70 dark:border-slate-700/60"
            >
              <option value="all">Tất cả bộ đề ({availableQuizzes.length})</option>
              {availableQuizzes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title} ({q.count})
                </option>
              ))}
            </select>
          )}

          {availableTopics.length > 0 && (
            <div className="relative inline-flex items-center">
              <Tag className="w-3.5 h-3.5 text-indigo-500 absolute left-2.5 pointer-events-none" />
              <select
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="pl-8 pr-6 py-2 rounded-xl text-xs font-semibold bg-indigo-50/80 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 focus:outline-none max-w-[280px] truncate cursor-pointer border border-indigo-200/80 dark:border-indigo-500/30"
              >
                <option value="all">Tất cả chủ đề ({availableTopics.length} chủ đề)</option>
                {availableTopics.map((t) => (
                  <option key={t.topic} value={t.topic}>
                    {t.topic} ({hideMastered ? `${t.remaining} chưa qua` : `${t.count} câu`})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Category Filter Pills (including Sai lần 2+) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(
            [
              { id: 'all', label: 'Tất cả cần ôn', count: counts.all, danger: false },
              { id: 'repeatWrong', label: '💀 Sai lần 2+', count: counts.repeatWrong, danger: true },
              { id: 'urgent', label: '🚨 Ưu tiên cao (Sai + Đánh dấu)', count: counts.urgent, danger: false },
              { id: 'wrong', label: '❌ Từng làm sai', count: counts.wrong, danger: false },
              { id: 'hard', label: '🔥 Câu khó', count: counts.hard, danger: false },
              { id: 'starred', label: '⭐ Câu hay', count: counts.starred, danger: false },
            ] as { id: CategoryFilter; label: string; count: number; danger: boolean }[]
          ).map((btn) => {
            const active = category === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCategory(btn.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? btn.danger
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'bg-indigo-600 text-white shadow-sm'
                    : btn.danger && btn.count > 0
                      ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`px-1.5 rounded-md text-[11px] tabular-nums ${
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

        {/* Display Mode + Search + Sort + Hide Mastered */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="lg:col-span-5 flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'compact', label: '⚡ Đọc siêu nhanh' },
                { id: 'full', label: '📋 Đủ 4 phương án' },
                { id: 'flashcard', label: '🧠 Che đáp án' },
              ] as { id: DisplayMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setDisplayMode(m.id);
                  if (m.id === 'flashcard') setRevealedKeys({});
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  displayMode === m.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh từ khóa (VD: thừa kế, di chúc, 2/3)..."
              className="w-full pl-9 pr-8 py-1.5 rounded-xl text-xs sm:text-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-transparent focus:border-indigo-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="lg:col-span-3 flex items-center gap-1.5 lg:justify-end">
            <button
              type="button"
              onClick={() => setSortMode(sortMode === 'priority' ? 'section' : 'priority')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Chuyển kiểu sắp xếp"
            >
              <Layers className="w-3.5 h-3.5 text-indigo-500" />
              {sortMode === 'priority' ? 'Xếp: Sai lần 2 → Sai' : 'Xếp: Gom theo Chương'}
            </button>
          </div>
        </div>

        {/* Hide Mastered Toggle + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideMastered}
              onChange={(e) => setHideMastered(e.target.checked)}
              className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer"
            />
            <span>
              Ẩn câu đã ôn qua — không lặp lại ({counts.mastered} câu đã qua)
            </span>
          </label>

          <div className="flex items-center gap-3">
            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  startDrillWithPool(
                    filteredItems,
                    `Làm lại ${filteredItems.length} câu (đúng thứ tự)`,
                    false
                  )
                }
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
              >
                <Shuffle className="w-3 h-3" />
                Làm theo thứ tự (không trộn)
              </button>
            )}
            {counts.mastered > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      'Đặt lại trạng thái "Đã ôn qua" của phạm vi đang chọn để cày lại từ đầu? (Danh sách Sai lần 2+, Câu hay, Câu khó vẫn giữ nguyên)'
                    )
                  ) {
                    resetAllMasteredInScope();
                  }
                }}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-500 font-medium cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Đặt lại lượt ôn ({counts.mastered})
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <span className="text-sm font-medium">
            Đang tổng hợp các câu sai, sai lần 2+, câu khó & câu hay của bạn...
          </span>
        </div>
      ) : loadError ? (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-5 flex items-center gap-3 text-rose-700 dark:text-rose-300 text-sm">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{loadError}</span>
        </div>
      ) : allItems.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3 shadow-sm">
          <ListChecks className="w-12 h-12 mx-auto text-emerald-500" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Chưa có câu hỏi nào cần ôn lại!
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Khi bạn làm bài có câu sai hoặc đánh dấu <strong>⭐ Câu hay</strong> /{' '}
            <strong>🔥 Câu khó</strong> (hoặc cắm cờ trong chế độ Thi thử rồi bấm lưu), tất cả sẽ tự
            động gom về đây.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3 shadow-sm">
          <Sparkles className="w-10 h-10 mx-auto text-emerald-500" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {hideMastered && counts.mastered > 0 && counts.remaining === 0
              ? '🎉 Bạn đã ôn qua hết toàn bộ câu trong mục này rồi!'
              : 'Không có câu nào khớp bộ lọc hiện tại!'}
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {hideMastered && counts.mastered > 0 && (
              <button
                type="button"
                onClick={() => setHideMastered(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                Hiện lại {counts.mastered} câu đã ôn qua
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setSectionFilter('all');
                setQuizFilter('all');
                setTopicFilter('all');
                setSearchQuery('');
                setHideMastered(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
            >
              Xem tất cả ({allItems.length} câu)
            </button>
          </div>
        </div>
      ) : groupedBySection ? (
        <div className="space-y-7">
          {groupedBySection.map((group) => (
            <div key={group.sectionId} className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="text-sm sm:text-base font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>{group.sectionName}</span>
                </h2>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                  {group.items.length} câu
                </span>
              </div>
              <div className="space-y-3">
                {group.items.map((item, idx) => renderCard(item, idx + 1))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1 print:hidden">
            <span>
              Đang hiển thị <strong>{filteredItems.length}</strong> câu{' '}
              {hideMastered ? 'chưa ôn qua' : `/ ${counts.all} câu`} (ưu tiên: 💀 Sai lần 2+ → Sai +
              Đánh dấu → Làm sai → Câu khó → Câu hay)
            </span>
          </div>
          {filteredItems.map((item, idx) => renderCard(item, idx + 1))}
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        kind="questions"
        title={`Tổng hợp câu cần ôn — ${subject.name}`}
        items={exportScopes[0]?.items ?? []}
        scopes={exportScopes}
        defaultLayout="study-inline"
      />
    </div>
  );
}
