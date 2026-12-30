import type { DailyActivityEntry, StudyActivityLog } from '../types';

const ACTIVITY_KEY = 'onthi_v1_activity';

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createEmptyDay(): DailyActivityEntry {
  return {
    questionsAnswered: 0,
    questionsCorrect: 0,
    focusMinutes: 0,
    pomodoroSessions: 0,
  };
}

export function loadActivityLog(): StudyActivityLog {
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    if (!raw) return { days: {} };
    const parsed = JSON.parse(raw) as Partial<StudyActivityLog>;
    if (!parsed || typeof parsed.days !== 'object' || !parsed.days) {
      return { days: {} };
    }
    return { days: parsed.days };
  } catch {
    return { days: {} };
  }
}

export function saveActivityLog(log: StudyActivityLog): void {
  try {
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(log));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordQuestionActivity(isCorrect: boolean): StudyActivityLog {
  const log = loadActivityLog();
  const key = getLocalDateKey();
  const prev = log.days[key] ?? createEmptyDay();
  const next: StudyActivityLog = {
    days: {
      ...log.days,
      [key]: {
        ...prev,
        questionsAnswered: prev.questionsAnswered + 1,
        questionsCorrect: prev.questionsCorrect + (isCorrect ? 1 : 0),
      },
    },
  };
  saveActivityLog(next);
  return next;
}

export function recordPomodoroActivity(focusMinutes: number): StudyActivityLog {
  const log = loadActivityLog();
  const key = getLocalDateKey();
  const prev = log.days[key] ?? createEmptyDay();
  const next: StudyActivityLog = {
    days: {
      ...log.days,
      [key]: {
        ...prev,
        focusMinutes: prev.focusMinutes + Math.max(1, Math.round(focusMinutes)),
        pomodoroSessions: prev.pomodoroSessions + 1,
      },
    },
  };
  saveActivityLog(next);
  return next;
}

export function computeStreak(log: StudyActivityLog): number {
  const isActive = (key: string) => {
    const entry = log.days[key];
    return Boolean(entry && (entry.questionsAnswered > 0 || entry.focusMinutes > 0));
  };

  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  // If user hasn't studied yet today, check if yesterday keeps an active streak alive
  if (!isActive(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!isActive(getLocalDateKey(cursor))) return 0;
  }

  let streak = 0;
  while (isActive(getLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getLast7DaysSummary(log: StudyActivityLog): {
  dateKey: string;
  weekdayLabel: string;
  isToday: boolean;
  questionsAnswered: number;
  focusMinutes: number;
  pomodoroSessions: number;
}[] {
  const weekdayLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const items = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = getLocalDateKey(d);
    const entry = log.days[key] ?? createEmptyDay();
    items.push({
      dateKey: key,
      weekdayLabel: weekdayLabels[d.getDay()],
      isToday: key === todayKey,
      questionsAnswered: entry.questionsAnswered,
      focusMinutes: entry.focusMinutes,
      pomodoroSessions: entry.pomodoroSessions,
    });
  }
  return items;
}
