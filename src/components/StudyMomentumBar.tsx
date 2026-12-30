import { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Flame,
  Plus,
  Target,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ExamCountdownItem, StudyActivityLog } from '../types';
import { computeStreak, getLast7DaysSummary, getLocalDateKey } from '../utils/studyStats';

interface StudyMomentumBarProps {
  activity: StudyActivityLog;
  dailyGoal: number;
  examCountdowns: ExamCountdownItem[];
  onUpdateDailyGoal: (goal: number) => void;
  onUpdateExamCountdowns: (items: ExamCountdownItem[]) => void;
  onOpenPomodoro: () => void;
}

const GOAL_OPTIONS = [20, 30, 50, 80, 100];

function getDaysUntil(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMidnight = new Date(y, m - 1, d).getTime();
  return Math.round((targetMidnight - todayMidnight) / 86_400_000);
}

export function StudyMomentumBar({
  activity,
  dailyGoal,
  examCountdowns,
  onUpdateDailyGoal,
  onUpdateExamCountdowns,
  onOpenPomodoro,
}: StudyMomentumBarProps) {
  const [editingGoal, setEditingGoal] = useState(false);
  const [addingExam, setAddingExam] = useState(false);
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState(() => {
    const nextWeek = new Date(Date.now() + 7 * 86_400_000);
    return getLocalDateKey(nextWeek);
  });

  const todayKey = getLocalDateKey();
  const today = activity.days[todayKey] ?? {
    questionsAnswered: 0,
    questionsCorrect: 0,
    focusMinutes: 0,
    pomodoroSessions: 0,
  };
  const streak = computeStreak(activity);
  const last7 = getLast7DaysSummary(activity);
  const maxDayQ = Math.max(dailyGoal, ...last7.map((d) => d.questionsAnswered), 10);
  const goalPct = Math.min(100, Math.round((today.questionsAnswered / Math.max(1, dailyGoal)) * 100));
  const goalReached = today.questionsAnswered >= dailyGoal;

  const sortedExams = [...examCountdowns].sort((a, b) => a.date.localeCompare(b.date));

  const handleAddExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || !examDate) return;
    const nextItem: ExamCountdownItem = {
      id: `exam-${Date.now()}`,
      title: examTitle.trim(),
      date: examDate,
    };
    onUpdateExamCountdowns([...examCountdowns, nextItem].slice(0, 4));
    setExamTitle('');
    setAddingExam(false);
  };

  const handleDeleteExam = (id: string) => {
    onUpdateExamCountdowns(examCountdowns.filter((item) => item.id !== id));
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left (7 cols): Daily Goal + Streak + 7-Day Activity Bars */}
      <div className="lg:col-span-7 surface-card rounded-[26px] p-5 flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display font-extrabold text-sm sm:text-[15px] text-slate-900 dark:text-white">
                  Nhịp độ học hôm nay
                </h2>
                {streak > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-300 border border-orange-200/70 dark:border-orange-500/25">
                    <Flame className="w-3 h-3 fill-orange-500 text-orange-500" />
                    {streak} ngày liên tiếp
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {goalReached
                  ? 'Tuyệt vời! Bạn đã đạt mục tiêu hôm nay 🎉'
                  : `Còn ${Math.max(0, dailyGoal - today.questionsAnswered)} câu nữa để hoàn thành mục tiêu`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditingGoal((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <Target className="w-3.5 h-3.5 text-indigo-500" />
              Mục tiêu: {dailyGoal} câu
            </button>
            <button
              type="button"
              onClick={onOpenPomodoro}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-600 hover:text-white dark:bg-rose-500/15 dark:hover:bg-rose-600 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/25 transition-all cursor-pointer"
            >
              <Timer className="w-3.5 h-3.5" />
              {today.focusMinutes > 0 ? `${today.focusMinutes}p tập trung` : 'Pomodoro'}
            </button>
          </div>
        </div>

        {editingGoal && (
          <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 animate-scale-in">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
              Chọn mục tiêu/ngày:
            </span>
            {GOAL_OPTIONS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  onUpdateDailyGoal(g);
                  setEditingGoal(false);
                }}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  dailyGoal === g
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {g} câu
              </button>
            ))}
          </div>
        )}

        {/* Today Progress + 7-Day Mini Bar Chart */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end pt-1">
          <div className="sm:col-span-5 space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1">
                <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {today.questionsAnswered}
                </span>
                <span className="text-xs font-semibold text-slate-400">/ {dailyGoal} câu</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold ${
                  goalReached
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-indigo-600 dark:text-indigo-400'
                }`}
              >
                {goalReached && <CheckCircle2 className="w-3.5 h-3.5" />}
                {goalPct}%
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full progress-shimmer transition-all duration-500 ${
                  goalReached
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                    : 'bg-gradient-to-r from-indigo-500 via-blue-500 to-sky-400'
                }`}
                style={{ width: `${goalPct}%` }}
              />
            </div>
          </div>

          <div className="sm:col-span-7 flex items-end justify-between gap-2 h-16 px-2 pt-2 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80">
            {last7.map((day) => {
              const barPct = Math.max(
                day.questionsAnswered > 0 ? 18 : 6,
                Math.min(100, Math.round((day.questionsAnswered / maxDayQ) * 100))
              );
              const met = day.questionsAnswered >= dailyGoal;
              return (
                <div
                  key={day.dateKey}
                  className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                  title={`${day.dateKey}: ${day.questionsAnswered} câu • ${day.focusMinutes} phút Pomodoro`}
                >
                  <div className="w-full max-w-[22px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-all duration-500 ${
                        day.questionsAnswered === 0
                          ? 'bg-slate-200/80 dark:bg-slate-800'
                          : met
                          ? 'bg-gradient-to-t from-emerald-500 to-teal-400'
                          : day.isToday
                          ? 'bg-gradient-to-t from-indigo-600 to-sky-400'
                          : 'bg-indigo-400/75 dark:bg-indigo-500/60'
                      }`}
                      style={{ height: `${barPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-bold pb-1 ${
                      day.isToday
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {day.weekdayLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right (5 cols): Exam Countdown Widget */}
      <div className="lg:col-span-5 surface-card rounded-[26px] p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-extrabold text-sm sm:text-[15px] text-slate-900 dark:text-white">
                Đếm ngược ngày thi
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ghim lịch thi để phân bổ thời gian ôn
              </p>
            </div>
          </div>

          {examCountdowns.length < 4 && (
            <button
              type="button"
              onClick={() => setAddingExam((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-500 hover:text-white dark:bg-amber-500/15 dark:hover:bg-amber-500 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/25 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm
            </button>
          )}
        </div>

        {addingExam && (
          <form
            onSubmit={handleAddExam}
            className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 space-y-2 animate-scale-in"
          >
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder="Tên môn thi (VD: Pháp luật đại cương)..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              required
            />
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                required
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </form>
        )}

        {sortedExams.length === 0 ? (
          <button
            type="button"
            onClick={() => setAddingExam(true)}
            className="flex-1 min-h-[76px] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-500/60 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer p-3"
          >
            <span className="font-bold">+ Thêm ngày thi sắp tới</span>
            <span className="text-[11px] opacity-80">VD: Pháp luật đại cương, Triết học...</span>
          </button>
        ) : (
          <div className="space-y-2">
            {sortedExams.map((exam) => {
              const days = getDaysUntil(exam.date);
              const badgeClass =
                days < 0
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  : days <= 2
                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/30'
                  : days <= 7
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30'
                  : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/30';

              return (
                <div
                  key={exam.id}
                  className="group flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {exam.title}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {exam.date.split('-').reverse().join('/')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold tabular-nums ${badgeClass}`}>
                      {days < 0 ? 'Đã qua' : days === 0 ? 'Hôm nay!' : `Còn ${days} ngày`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteExam(exam.id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 opacity-60 group-hover:opacity-100 transition-all cursor-pointer"
                      aria-label="Xóa lịch thi"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
