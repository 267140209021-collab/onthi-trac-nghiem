import type { AppSettings, BackupPayload, QuizProgress } from '../types';
import { loadActivityLog, saveActivityLog } from './studyStats';

const SETTINGS_KEY = 'onthi_v1_settings';
const PROGRESS_PREFIX = 'onthi_v1_quiz_';

export const DEFAULT_SETTINGS: AppSettings = {
  darkMode: false,
  autoAdvance: true,
  autoAdvanceDelay: 1800,
  shuffleOptions: true,
  soundEffects: false,
  dailyGoal: 30,
  examCountdowns: [],
};

export function createEmptyProgress(): QuizProgress {
  return {
    answers: {},
    correctMap: {},
    starred: [],
    hard: [],
    notes: {},
    reviewMastered: [],
    repeatWrong: {},
    currentQuestionId: null,
    updatedAt: 0,
  };
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      return { ...DEFAULT_SETTINGS, darkMode: Boolean(prefersDark) };
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      darkMode: typeof parsed.darkMode === 'boolean' ? parsed.darkMode : DEFAULT_SETTINGS.darkMode,
      autoAdvance:
        typeof parsed.autoAdvance === 'boolean' ? parsed.autoAdvance : DEFAULT_SETTINGS.autoAdvance,
      autoAdvanceDelay:
        parsed.autoAdvanceDelay === 1200 ||
        parsed.autoAdvanceDelay === 1800 ||
        parsed.autoAdvanceDelay === 2500
          ? parsed.autoAdvanceDelay
          : DEFAULT_SETTINGS.autoAdvanceDelay,
      shuffleOptions:
        typeof parsed.shuffleOptions === 'boolean'
          ? parsed.shuffleOptions
          : DEFAULT_SETTINGS.shuffleOptions,
      soundEffects:
        typeof parsed.soundEffects === 'boolean'
          ? parsed.soundEffects
          : DEFAULT_SETTINGS.soundEffects,
      dailyGoal:
        typeof parsed.dailyGoal === 'number' && parsed.dailyGoal >= 5 && parsed.dailyGoal <= 500
          ? parsed.dailyGoal
          : DEFAULT_SETTINGS.dailyGoal,
      examCountdowns: Array.isArray(parsed.examCountdowns) ? parsed.examCountdowns : [],
      lastQuiz: parsed.lastQuiz,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadQuizProgress(quizId: string): QuizProgress {
  try {
    const raw = localStorage.getItem(`${PROGRESS_PREFIX}${quizId}`);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<QuizProgress>;
    return {
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      correctMap:
        parsed.correctMap && typeof parsed.correctMap === 'object' ? parsed.correctMap : {},
      starred: Array.isArray(parsed.starred) ? parsed.starred : [],
      hard: Array.isArray(parsed.hard) ? parsed.hard : [],
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      reviewMastered: Array.isArray(parsed.reviewMastered) ? parsed.reviewMastered : [],
      repeatWrong:
        parsed.repeatWrong && typeof parsed.repeatWrong === 'object' ? parsed.repeatWrong : {},
      currentQuestionId:
        typeof parsed.currentQuestionId === 'number' ? parsed.currentQuestionId : null,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveQuizProgress(
  quizId: string,
  progress: QuizProgress,
  options?: { preserveTimestamp?: boolean }
): QuizProgress {
  const stamped: QuizProgress = {
    ...progress,
    updatedAt:
      options?.preserveTimestamp && typeof progress.updatedAt === 'number'
        ? progress.updatedAt
        : Date.now(),
  };
  try {
    localStorage.setItem(`${PROGRESS_PREFIX}${quizId}`, JSON.stringify(stamped));
  } catch {
    // Ignore storage quota errors
  }
  return stamped;
}

export function saveAllQuizProgress(
  progressMap: Record<string, QuizProgress>,
  options?: { preserveTimestamp?: boolean }
): void {
  for (const [quizId, prog] of Object.entries(progressMap)) {
    saveQuizProgress(quizId, prog, options);
  }
}

export function loadAllQuizProgress(): Record<string, QuizProgress> {
  const result: Record<string, QuizProgress> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PROGRESS_PREFIX)) {
        const quizId = key.slice(PROGRESS_PREFIX.length);
        result[quizId] = loadQuizProgress(quizId);
      }
    }
  } catch {
    // Ignore errors
  }
  return result;
}

export function createBackupPayload(): BackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: loadSettings(),
    progress: loadAllQuizProgress(),
    activity: loadActivityLog(),
  };
}

export function restoreFromBackup(rawJson: string): {
  ok: boolean;
  quizCount: number;
  error?: string;
} {
  try {
    const data = JSON.parse(rawJson) as Partial<BackupPayload>;
    if (!data || typeof data !== 'object' || !data.progress || typeof data.progress !== 'object') {
      return { ok: false, quizCount: 0, error: 'File sao lưu không đúng định dạng.' };
    }

    if (data.settings && typeof data.settings === 'object') {
      saveSettings({
        ...DEFAULT_SETTINGS,
        ...data.settings,
      });
    }

    const entries = Object.entries(data.progress);
    for (const [quizId, prog] of entries) {
      if (prog && typeof prog === 'object') {
        saveQuizProgress(
          quizId,
          {
            answers: prog.answers ?? {},
            correctMap: prog.correctMap ?? {},
            starred: Array.isArray(prog.starred) ? prog.starred : [],
            hard: Array.isArray(prog.hard) ? prog.hard : [],
            notes: prog.notes && typeof prog.notes === 'object' ? prog.notes : {},
            reviewMastered: Array.isArray(prog.reviewMastered) ? prog.reviewMastered : [],
            repeatWrong:
              prog.repeatWrong && typeof prog.repeatWrong === 'object' ? prog.repeatWrong : {},
            currentQuestionId:
              typeof prog.currentQuestionId === 'number' ? prog.currentQuestionId : null,
            updatedAt: typeof prog.updatedAt === 'number' ? prog.updatedAt : Date.now(),
          },
          { preserveTimestamp: true }
        );
      }
    }

    if (data.activity && typeof data.activity === 'object' && data.activity.days) {
      saveActivityLog(data.activity);
    }

    return { ok: true, quizCount: entries.length };
  } catch {
    return { ok: false, quizCount: 0, error: 'Không thể đọc file JSON. Vui lòng kiểm tra lại.' };
  }
}

export function summarizeProgress(progress: QuizProgress | undefined, totalQuestions: number) {
  const answeredIds = progress ? Object.keys(progress.answers) : [];
  const answered = answeredIds.length;
  let correct = 0;
  let wrong = 0;
  if (progress) {
    for (const idStr of answeredIds) {
      const id = Number(idStr);
      if (progress.correctMap[id]) {
        correct++;
      } else {
        wrong++;
      }
    }
  }
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
  const percent = totalQuestions > 0 ? Math.min(100, Math.round((answered / totalQuestions) * 100)) : 0;
  return {
    answered,
    correct,
    wrong,
    total: totalQuestions,
    accuracy,
    percent,
    starredCount: progress?.starred.length ?? 0,
    hardCount: progress?.hard.length ?? 0,
  };
}
