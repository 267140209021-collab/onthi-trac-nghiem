import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type {
  AppSettings,
  Catalog,
  CloudSyncConfig,
  FilterType,
  GuideTab,
  LastQuizRef,
  Question,
  QuizMode,
  QuizProgress,
  StudyActivityLog,
  SyncStatus,
} from './types';
import {
  createEmptyProgress,
  loadAllQuizProgress,
  loadQuizProgress,
  loadSettings,
  saveQuizProgress,
  saveSettings,
} from './utils/storage';
import {
  getLocalDateKey,
  loadActivityLog,
  recordPomodoroActivity,
  recordQuestionActivity,
} from './utils/studyStats';
import {
  clearCloudSyncConfig,
  loadCloudSyncConfig,
  RateLimitError,
  saveCloudSyncConfig,
  syncWithGist,
  type SyncResult,
} from './utils/cloudSync';
import { usePomodoro } from './hooks/usePomodoro';
import { Header, type BreadcrumbItem } from './components/Header';
import { CloudSyncModal } from './components/CloudSyncModal';
import { PomodoroModal } from './components/PomodoroModal';
import { HomeView } from './components/HomeView';
import { SubjectView } from './components/SubjectView';
import { SectionView } from './components/SectionView';
import { QuizView } from './components/QuizView';
import { ExamView } from './components/ExamView';
import { GuideView } from './components/GuideView';
import { ReviewHubView } from './components/ReviewHubView';

type ViewState =
  | { view: 'home' }
  | { view: 'subject'; subjectId: string }
  | { view: 'review'; subjectId: string }
  | { view: 'guide'; subjectId: string; guideId: string; tab?: GuideTab }
  | { view: 'section'; subjectId: string; sectionId: string }
  | {
      view: 'quiz';
      subjectId: string;
      sectionId: string;
      quizId: string;
      mode?: QuizMode;
      initialFilter?: FilterType;
    };

const AUTO_SYNC_DEBOUNCE_MS = 8_000;
const MIN_AUTO_SYNC_INTERVAL_MS = 30_000;
const MIN_AUTO_PULL_INTERVAL_MS = 30_000;

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [allProgress, setAllProgress] = useState<Record<string, QuizProgress>>(() =>
    loadAllQuizProgress()
  );
  const [activity, setActivity] = useState<StudyActivityLog>(() => loadActivityLog());
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const [route, setRoute] = useState<ViewState>({ view: 'home' });

  // Cloud Sync (GitHub Gist) state
  const [syncConfig, setSyncConfig] = useState<CloudSyncConfig | null>(() => loadCloudSyncConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    loadCloudSyncConfig() ? 'idle' : 'disconnected'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const syncInFlightRef = useRef(false);
  const dirtyRef = useRef(false);
  const syncDebounceRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const lastSyncAttemptRef = useRef<number>(0);
  const lastAutoPullRef = useRef<number>(0);
  const rateLimitUntilRef = useRef<number>(0);
  const syncConfigRef = useRef<CloudSyncConfig | null>(syncConfig);
  useEffect(() => {
    syncConfigRef.current = syncConfig;
  }, [syncConfig]);

  // Active quiz questions cache
  const [quizQuestions, setQuizQuestions] = useState<Question[]>([]);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSettings(settings);
  }, [settings]);

  // Fetch catalog.json
  useEffect(() => {
    let active = true;
    fetch('./data/catalog.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Catalog>;
      })
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch((err) => {
        if (active) setCatalogError(`Không thể tải danh mục môn học (${String(err)})`);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const currentSubject = useMemo(() => {
    if (!catalog || route.view === 'home') return null;
    return catalog.subjects.find((s) => s.id === route.subjectId) ?? null;
  }, [catalog, route]);

  const currentSection = useMemo(() => {
    if (!currentSubject || (route.view !== 'section' && route.view !== 'quiz')) return null;
    return currentSubject.sections.find((sec) => sec.id === route.sectionId) ?? null;
  }, [currentSubject, route]);

  const currentQuiz = useMemo(() => {
    if (!currentSection || route.view !== 'quiz') return null;
    return currentSection.quizzes.find((q) => q.id === route.quizId) ?? null;
  }, [currentSection, route]);

  // Fetch quiz JSON when entering quiz view
  useEffect(() => {
    if (route.view !== 'quiz' || !currentQuiz) return;
    let active = true;
    setLoadingQuiz(true);
    setQuizError(null);
    const fileUrl = currentQuiz.file.startsWith('./') ? currentQuiz.file : `./${currentQuiz.file}`;
    fetch(fileUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Question[]>;
      })
      .then((data) => {
        if (active) {
          setQuizQuestions(data);
          setLoadingQuiz(false);
        }
      })
      .catch((err) => {
        if (active) {
          setQuizError(`Không thể tải bộ đề (${String(err)})`);
          setLoadingQuiz(false);
        }
      });
    return () => {
      active = false;
    };
  }, [route, currentQuiz]);

  const scheduleAutoSyncRef = useRef<() => void>(() => {});

  const runCloudSync = useCallback(async (options?: { manual?: boolean }) => {
    const cfg = syncConfigRef.current;
    if (!cfg) return;

    const now = Date.now();
    if (rateLimitUntilRef.current > now) {
      if (options?.manual) {
        const remainSec = Math.ceil((rateLimitUntilRef.current - now) / 1000);
        setSyncStatus('error');
        setSyncError(
          `GitHub đang tạm nghỉ giới hạn tốc độ, vui lòng thử lại sau ${remainSec} giây. Bài làm vẫn lưu an toàn trên máy.`
        );
      }
      return;
    }

    if (syncInFlightRef.current) {
      dirtyRef.current = true;
      return;
    }

    if (syncDebounceRef.current !== null) {
      window.clearTimeout(syncDebounceRef.current);
      syncDebounceRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    syncInFlightRef.current = true;
    const wasDirty = dirtyRef.current;
    dirtyRef.current = false;
    setSyncStatus('syncing');
    setSyncError(null);

    try {
      const res = await syncWithGist(cfg);
      const finishedAt = Date.now();
      setSyncConfig(res.config);
      lastSyncAttemptRef.current = finishedAt;
      lastAutoPullRef.current = finishedAt;
      rateLimitUntilRef.current = 0;
      if (res.localChanged) {
        setSettings(loadSettings());
        setAllProgress(loadAllQuizProgress());
      }
      setSyncStatus('synced');
    } catch (err) {
      if (wasDirty) {
        dirtyRef.current = true;
      }
      setSyncStatus('error');
      if (err instanceof RateLimitError) {
        rateLimitUntilRef.current = Date.now() + err.retryAfterMs;
        setSyncError(err.message);
        if (syncConfigRef.current?.autoSync) {
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            void runCloudSync();
          }, err.retryAfterMs + 1500);
        }
      } else {
        setSyncError(err instanceof Error ? err.message : 'Đồng bộ thất bại.');
      }
    } finally {
      syncInFlightRef.current = false;
      if (
        dirtyRef.current &&
        syncConfigRef.current?.autoSync &&
        Date.now() >= rateLimitUntilRef.current
      ) {
        scheduleAutoSyncRef.current();
      }
    }
  }, []);

  const scheduleAutoSync = useCallback(() => {
    dirtyRef.current = true;
    const cfg = syncConfigRef.current;
    if (!cfg || !cfg.autoSync) return;

    const now = Date.now();
    const waitRateLimit = Math.max(0, rateLimitUntilRef.current - now + 1500);
    const waitThrottle = Math.max(0, MIN_AUTO_SYNC_INTERVAL_MS - (now - lastSyncAttemptRef.current));
    const delay = Math.max(AUTO_SYNC_DEBOUNCE_MS, waitThrottle, waitRateLimit);

    if (syncDebounceRef.current !== null) {
      window.clearTimeout(syncDebounceRef.current);
    }
    syncDebounceRef.current = window.setTimeout(() => {
      syncDebounceRef.current = null;
      void runCloudSync();
    }, delay);
  }, [runCloudSync]);

  useEffect(() => {
    scheduleAutoSyncRef.current = scheduleAutoSync;
  }, [scheduleAutoSync]);

  const flushPendingSync = useCallback(() => {
    const cfg = syncConfigRef.current;
    if (!cfg || !cfg.autoSync) return;
    if (!dirtyRef.current) return;
    if (Date.now() < rateLimitUntilRef.current) return;
    void runCloudSync();
  }, [runCloudSync]);

  // Initial pull on app open + auto-flush on hide + auto-pull when switching back to tab or reconnecting online
  useEffect(() => {
    if (syncConfigRef.current?.autoSync) {
      void runCloudSync();
    }

    const handleVisibilityChange = () => {
      const cfg = syncConfigRef.current;
      if (!cfg || !cfg.autoSync) return;
      if (document.visibilityState === 'hidden') {
        flushPendingSync();
        return;
      }
      if (Date.now() < rateLimitUntilRef.current) return;
      if (Date.now() - lastAutoPullRef.current < MIN_AUTO_PULL_INTERVAL_MS) return;
      void runCloudSync();
    };

    const handleOnline = () => {
      const cfg = syncConfigRef.current;
      if (!cfg || !cfg.autoSync) return;
      if (Date.now() < rateLimitUntilRef.current) return;
      if (!dirtyRef.current && Date.now() - lastAutoPullRef.current < MIN_AUTO_PULL_INTERVAL_MS) {
        return;
      }
      void runCloudSync();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      if (syncDebounceRef.current !== null) {
        window.clearTimeout(syncDebounceRef.current);
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, [flushPendingSync, runCloudSync]);

  const handleCloudConnected = useCallback((result: SyncResult) => {
    const now = Date.now();
    setSyncConfig(result.config);
    setSyncStatus('synced');
    setSyncError(null);
    lastSyncAttemptRef.current = now;
    lastAutoPullRef.current = now;
    rateLimitUntilRef.current = 0;
    dirtyRef.current = false;
    if (result.localChanged) {
      setSettings(loadSettings());
      setAllProgress(loadAllQuizProgress());
    }
  }, []);

  const handleToggleAutoSync = useCallback((enabled: boolean) => {
    setSyncConfig((prev) => {
      if (!prev) return null;
      const next = { ...prev, autoSync: enabled };
      saveCloudSyncConfig(next);
      return next;
    });
  }, []);

  const handleDisconnectCloud = useCallback(() => {
    if (syncDebounceRef.current !== null) {
      window.clearTimeout(syncDebounceRef.current);
      syncDebounceRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    dirtyRef.current = false;
    rateLimitUntilRef.current = 0;
    clearCloudSyncConfig();
    setSyncConfig(null);
    setSyncStatus('disconnected');
    setSyncError(null);
  }, []);

  const openQuiz = useCallback(
    (
      subjectId: string,
      sectionId: string,
      quizId: string,
      options?: { reset?: boolean; initialFilter?: FilterType; mode?: QuizMode }
    ) => {
      if (options?.reset) {
        const existing = loadQuizProgress(quizId);
        const resetProg = saveQuizProgress(quizId, {
          ...createEmptyProgress(),
          starred: existing.starred,
          hard: existing.hard,
        });
        setAllProgress((prev) => ({ ...prev, [quizId]: resetProg }));
        scheduleAutoSync();
      }
      updateSettings({ lastQuiz: { subjectId, sectionId, quizId } });
      setRoute({
        view: 'quiz',
        subjectId,
        sectionId,
        quizId,
        mode: options?.mode ?? 'practice',
        initialFilter: options?.initialFilter ?? 'all',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [scheduleAutoSync, updateSettings]
  );

  const handleResumeQuiz = useCallback(
    (ref: LastQuizRef) => {
      openQuiz(ref.subjectId, ref.sectionId, ref.quizId);
    },
    [openQuiz]
  );

  const handleUpdateQuizProgress = useCallback(
    (quizId: string, next: QuizProgress) => {
      const saved = saveQuizProgress(quizId, next);
      setAllProgress((prev) => ({ ...prev, [quizId]: saved }));
      scheduleAutoSync();
    },
    [scheduleAutoSync]
  );

  const handleBackupRestored = useCallback(() => {
    setSettings(loadSettings());
    setAllProgress(loadAllQuizProgress());
    setActivity(loadActivityLog());
    scheduleAutoSync();
  }, [scheduleAutoSync]);

  const handleQuestionAnswered = useCallback((isCorrect: boolean) => {
    setActivity(recordQuestionActivity(isCorrect));
  }, []);

  const handlePomodoroFocusCompleted = useCallback((focusMinutes: number) => {
    setActivity(recordPomodoroActivity(focusMinutes));
  }, []);

  const pomodoro = usePomodoro({
    baseTitle: catalog?.appTitle ?? 'Ôn Thi Trắc Nghiệm Cá Nhân Hóa',
    onFocusCompleted: handlePomodoroFocusCompleted,
  });

  const todayActivity = activity.days[getLocalDateKey()] ?? {
    questionsAnswered: 0,
    questionsCorrect: 0,
    focusMinutes: 0,
    pomodoroSessions: 0,
  };

  const breadcrumbs: BreadcrumbItem[] = useMemo(() => {
    const items: BreadcrumbItem[] = [];
    if (currentSubject) {
      items.push({
        label: currentSubject.shortName ?? currentSubject.name,
        onClick: () => {
          flushPendingSync();
          setRoute({ view: 'subject', subjectId: currentSubject.id });
        },
      });
    }
    if (currentSubject && route.view === 'review') {
      items.push({ label: 'Sổ tay Tổng ôn trước giờ thi' });
    }
    if (currentSubject && route.view === 'guide') {
      const g = currentSubject.guides?.find((item) => item.id === route.guideId);
      const prefix = route.tab === 'mindmap' ? 'Mindmap' : 'Lý thuyết';
      items.push({ label: g ? `${prefix}: ${g.title}` : prefix });
    }
    if (currentSubject && currentSection) {
      items.push({
        label: currentSection.name,
        onClick: () => {
          flushPendingSync();
          setRoute({
            view: 'section',
            subjectId: currentSubject.id,
            sectionId: currentSection.id,
          });
        },
      });
    }
    if (currentQuiz) {
      const modeTag = route.view === 'quiz' && route.mode === 'exam' ? 'Thi thử: ' : '';
      items.push({ label: `${modeTag}${currentQuiz.title}` });
    }
    return items;
  }, [currentQuiz, currentSection, currentSubject, flushPendingSync, route]);

  return (
    <div className="relative min-h-screen flex flex-col bg-[#f3f6fb] dark:bg-[#060913] text-slate-900 dark:text-slate-100 transition-colors overflow-x-clip">
      {/* Architectural Dot Grid + Atmospheric Aurora Background */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none print:hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-canvas-grid opacity-75 dark:opacity-80" />
        <div className="absolute -top-44 -left-36 w-[560px] h-[560px] rounded-full bg-indigo-400/18 dark:bg-indigo-600/14 blur-[120px] animate-float-slow" />
        <div className="absolute top-1/4 -right-44 w-[500px] h-[500px] rounded-full bg-sky-400/16 dark:bg-violet-600/12 blur-[130px]" />
        <div className="absolute -bottom-36 left-1/3 w-[480px] h-[480px] rounded-full bg-amber-300/14 dark:bg-teal-500/10 blur-[130px]" />
      </div>

      <Header
        appTitle={catalog?.appTitle ?? 'Ôn Thi Trắc Nghiệm'}
        breadcrumbs={breadcrumbs}
        darkMode={settings.darkMode}
        syncStatus={syncStatus}
        pomodoro={pomodoro}
        onOpenPomodoro={() => setPomodoroOpen(true)}
        onOpenCloudSync={() => setSyncModalOpen(true)}
        onToggleDarkMode={() => updateSettings({ darkMode: !settings.darkMode })}
        onGoHome={() => {
          flushPendingSync();
          setRoute({ view: 'home' });
        }}
        onBackupRestored={handleBackupRestored}
      />

      <PomodoroModal
        open={pomodoroOpen}
        onClose={() => setPomodoroOpen(false)}
        controller={pomodoro}
        todaySessions={todayActivity.pomodoroSessions}
        todayFocusMinutes={todayActivity.focusMinutes}
      />

      {/* Non-intrusive Pomodoro phase completion toast */}
      {pomodoro.completedBanner && !pomodoroOpen && (
        <div className="fixed bottom-4 right-4 z-40 max-w-sm rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 shadow-2xl border border-white/15 dark:border-slate-200 flex items-center gap-3 animate-scale-in print:hidden">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <div className="text-xs font-semibold leading-snug flex-1">
            {pomodoro.completedBanner}
          </div>
          <button
            type="button"
            onClick={pomodoro.clearBanner}
            className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <CloudSyncModal
        open={syncModalOpen}
        config={syncConfig}
        status={syncStatus}
        errorMessage={syncError}
        onClose={() => setSyncModalOpen(false)}
        onConnected={handleCloudConnected}
        onSyncNow={() => runCloudSync({ manual: true })}
        onToggleAutoSync={handleToggleAutoSync}
        onDisconnect={handleDisconnectCloud}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-fade-up">
        {catalogError ? (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-6 flex items-center gap-3 text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span className="text-sm font-medium">{catalogError}</span>
          </div>
        ) : !catalog ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            <span className="text-sm font-medium">Đang tải dữ liệu môn học...</span>
          </div>
        ) : route.view === 'home' ? (
          <HomeView
            catalog={catalog}
            allProgress={allProgress}
            activity={activity}
            settings={settings}
            lastQuiz={settings.lastQuiz}
            onUpdateSettings={updateSettings}
            onOpenPomodoro={() => setPomodoroOpen(true)}
            onSelectSubject={(subjectId) => {
              setRoute({ view: 'subject', subjectId });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenReview={(subjectId) => {
              setRoute({ view: 'review', subjectId });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenGuide={(subjectId, guideId, tab) => {
              setRoute({ view: 'guide', subjectId, guideId, tab });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onJumpToQuiz={(subjectId, sectionId, quizId, mode) =>
              openQuiz(subjectId, sectionId, quizId, { mode })
            }
            onResumeQuiz={handleResumeQuiz}
          />
        ) : route.view === 'subject' && currentSubject ? (
          <SubjectView
            subject={currentSubject}
            allProgress={allProgress}
            onBack={() => setRoute({ view: 'home' })}
            onSelectSection={(sectionId) => {
              setRoute({ view: 'section', subjectId: currentSubject.id, sectionId });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectGuide={(guideId, tab) => {
              setRoute({ view: 'guide', subjectId: currentSubject.id, guideId, tab });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenReview={() => {
              setRoute({ view: 'review', subjectId: currentSubject.id });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : route.view === 'review' && currentSubject ? (
          <ReviewHubView
            subject={currentSubject}
            allProgress={allProgress}
            onUpdateQuizProgress={handleUpdateQuizProgress}
            onBack={() => {
              flushPendingSync();
              setRoute({ view: 'subject', subjectId: currentSubject.id });
            }}
          />
        ) : route.view === 'guide' && currentSubject && currentSubject.guides ? (
          <GuideView
            subject={currentSubject}
            guides={currentSubject.guides}
            activeGuideId={route.guideId}
            activeTab={route.tab ?? 'theory'}
            onSelectGuide={(guideId, tab) =>
              setRoute({ view: 'guide', subjectId: currentSubject.id, guideId, tab })
            }
            onSelectTab={(tab) =>
              setRoute({ view: 'guide', subjectId: currentSubject.id, guideId: route.guideId, tab })
            }
            onBack={() => setRoute({ view: 'subject', subjectId: currentSubject.id })}
          />
        ) : route.view === 'section' && currentSubject && currentSection ? (
          <SectionView
            subject={currentSubject}
            section={currentSection}
            allProgress={allProgress}
            onBack={() => setRoute({ view: 'subject', subjectId: currentSubject.id })}
            onStartQuiz={(quizId, options) =>
              openQuiz(currentSubject.id, currentSection.id, quizId, options)
            }
            onOpenGuide={(guideId, tab) => {
              setRoute({ view: 'guide', subjectId: currentSubject.id, guideId, tab });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : route.view === 'quiz' && currentSubject && currentSection && currentQuiz ? (
          loadingQuiz ? (
            <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
              <span className="text-sm font-medium">Đang tải bộ câu hỏi...</span>
            </div>
          ) : quizError ? (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-6 flex items-center gap-3 text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span className="text-sm font-medium">{quizError}</span>
            </div>
          ) : route.mode === 'exam' ? (
            <ExamView
              key={`exam-${currentQuiz.id}`}
              quiz={currentQuiz}
              questions={quizQuestions}
              progress={allProgress[currentQuiz.id] ?? createEmptyProgress()}
              settings={settings}
              onUpdateProgress={(next) => handleUpdateQuizProgress(currentQuiz.id, next)}
              onSwitchToPractice={() =>
                setRoute({
                  view: 'quiz',
                  subjectId: currentSubject.id,
                  sectionId: currentSection.id,
                  quizId: currentQuiz.id,
                  mode: 'practice',
                  initialFilter: 'all',
                })
              }
              onBack={() => {
                flushPendingSync();
                setRoute({
                  view: 'section',
                  subjectId: currentSubject.id,
                  sectionId: currentSection.id,
                });
              }}
            />
          ) : (
            <QuizView
              key={`${currentQuiz.id}-${route.initialFilter ?? 'all'}`}
              quiz={currentQuiz}
              questions={quizQuestions}
              progress={allProgress[currentQuiz.id] ?? createEmptyProgress()}
              settings={settings}
              initialFilter={route.initialFilter}
              onUpdateProgress={(next) => handleUpdateQuizProgress(currentQuiz.id, next)}
              onUpdateSettings={updateSettings}
              onQuestionAnswered={handleQuestionAnswered}
              onSwitchToExam={() =>
                setRoute({
                  view: 'quiz',
                  subjectId: currentSubject.id,
                  sectionId: currentSection.id,
                  quizId: currentQuiz.id,
                  mode: 'exam',
                })
              }
              onBack={() => {
                flushPendingSync();
                setRoute({
                  view: 'section',
                  subjectId: currentSubject.id,
                  sectionId: currentSection.id,
                });
              }}
            />
          )
        ) : (
          <HomeView
            catalog={catalog}
            allProgress={allProgress}
            activity={activity}
            settings={settings}
            lastQuiz={settings.lastQuiz}
            onUpdateSettings={updateSettings}
            onOpenPomodoro={() => setPomodoroOpen(true)}
            onSelectSubject={(subjectId) => setRoute({ view: 'subject', subjectId })}
            onOpenReview={(subjectId) => setRoute({ view: 'review', subjectId })}
            onOpenGuide={(subjectId, guideId, tab) => {
              setRoute({ view: 'guide', subjectId, guideId, tab });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onJumpToQuiz={(subjectId, sectionId, quizId, mode) =>
              openQuiz(subjectId, sectionId, quizId, { mode })
            }
            onResumeQuiz={handleResumeQuiz}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/60 dark:border-slate-800/60 bg-white/40 dark:bg-slate-950/40 backdrop-blur-sm py-5 text-center text-xs text-slate-400 dark:text-slate-500 print:hidden">
        Ôn Thi Trắc Nghiệm Cá Nhân Hóa • Tự động lưu trình duyệt & đồng bộ GitHub Gist
      </footer>
    </div>
  );
}

export default App;
