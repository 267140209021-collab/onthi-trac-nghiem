import { useRef, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  GraduationCap,
  Headphones,
  Home,
  Moon,
  RefreshCw,
  Save,
  Sun,
  Timer,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { SyncStatus } from '../types';
import { createBackupPayload, restoreFromBackup } from '../utils/storage';
import { formatClock, type PomodoroController } from '../hooks/usePomodoro';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface HeaderProps {
  appTitle: string;
  breadcrumbs: BreadcrumbItem[];
  darkMode: boolean;
  syncStatus: SyncStatus;
  pomodoro: PomodoroController;
  onOpenPomodoro: () => void;
  onOpenCloudSync: () => void;
  onToggleDarkMode: () => void;
  onGoHome: () => void;
  onBackupRestored: () => void;
}

export function Header({
  appTitle,
  breadcrumbs,
  darkMode,
  syncStatus,
  pomodoro,
  onOpenPomodoro,
  onOpenCloudSync,
  onToggleDarkMode,
  onGoHome,
  onBackupRestored,
}: HeaderProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const payload = createBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateTag = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `onthi-backup-${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setFeedback({
      type: 'success',
      text: `Đã xuất sao lưu (${Object.keys(payload.progress).length} bộ đề).`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = restoreFromBackup(text);
      if (res.ok) {
        setFeedback({
          type: 'success',
          text: `Khôi phục thành công dữ liệu của ${res.quizCount} bộ đề!`,
        });
        onBackupRestored();
      } else {
        setFeedback({ type: 'error', text: res.error ?? 'Khôi phục thất bại.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Không thể đọc tệp đã chọn.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <>
      <header className="sticky top-2.5 sm:top-3.5 z-30 px-3 sm:px-6 print:hidden">
        <div className="max-w-6xl mx-auto glass-nav rounded-2xl px-3.5 sm:px-5">
          <div className="h-14 sm:h-[60px] flex items-center justify-between gap-3">
            <button
              onClick={onGoHome}
              className="flex items-center gap-2.5 sm:gap-3 group text-left cursor-pointer min-w-0"
            >
              <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30 ring-1 ring-white/30 group-hover:scale-105 group-hover:-rotate-3 transition-all shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="truncate">
                <span className="font-display font-extrabold text-[15px] sm:text-[17px] tracking-tight text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
                  {appTitle}
                </span>
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 -mt-0.5">
                  <span>Study Studio</span>
                  <span className="w-1 h-1 rounded-full bg-indigo-400/70" />
                  <span>Đồng bộ Cloud</span>
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Live Pomodoro & Focus Sound Pill */}
              <button
                onClick={onOpenPomodoro}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-[0.97] ${
                  pomodoro.running
                    ? pomodoro.phase === 'focus'
                      ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25 border border-rose-400'
                      : 'bg-emerald-600 text-white shadow-md shadow-emerald-500/25 border border-emerald-500'
                    : pomodoro.ambient !== 'off'
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30'
                    : 'bg-rose-50/85 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/25'
                }`}
                title="Mở Pomodoro (25/5, 50/10) & Âm thanh tập trung"
              >
                <span className="relative inline-flex items-center">
                  <Timer className="w-3.5 h-3.5" />
                  {pomodoro.running && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-white animate-pulse" />
                  )}
                </span>
                <span className="tabular-nums">
                  {pomodoro.running || pomodoro.secondsLeft < pomodoro.totalPhaseSeconds
                    ? formatClock(pomodoro.secondsLeft)
                    : 'Pomodoro'}
                </span>
                {pomodoro.ambient !== 'off' && <Headphones className="w-3 h-3 opacity-85" />}
              </button>

              <button
                onClick={onOpenCloudSync}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer active:scale-[0.97] ${
                  syncStatus === 'synced' || syncStatus === 'idle'
                    ? 'bg-emerald-50/90 hover:bg-emerald-100 dark:bg-emerald-500/12 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25'
                    : syncStatus === 'syncing'
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30'
                    : syncStatus === 'error'
                    ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30'
                    : 'bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/60'
                }`}
                title="Đồng bộ tự động giữa máy tính và điện thoại qua GitHub Gist"
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : syncStatus === 'error' ? (
                  <CloudOff className="w-3.5 h-3.5" />
                ) : (
                  <span className="relative inline-flex items-center">
                    <Cloud className="w-3.5 h-3.5" />
                    {(syncStatus === 'synced' || syncStatus === 'idle') && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                    )}
                  </span>
                )}
                <span className="hidden sm:inline">
                  {syncStatus === 'syncing'
                    ? 'Đang đồng bộ...'
                    : syncStatus === 'synced' || syncStatus === 'idle'
                    ? 'Đã đồng bộ'
                    : syncStatus === 'error'
                    ? 'Lỗi đồng bộ'
                    : 'Cloud'}
                </span>
              </button>

              <button
                onClick={() => {
                  setFeedback(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/60 transition-all cursor-pointer active:scale-[0.97]"
                title="Sao lưu / Khôi phục file JSON thủ công"
              >
                <Save className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span className="hidden md:inline">Sao lưu</span>
              </button>

              <button
                onClick={onToggleDarkMode}
                className="p-2 rounded-xl bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-amber-300 border border-slate-200/70 dark:border-slate-700/60 transition-all cursor-pointer active:scale-[0.95]"
                title={darkMode ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
                aria-label="Chuyển đổi giao diện Sáng/Tối"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {breadcrumbs.length > 0 && (
            <nav
              aria-label="Breadcrumb"
              className="py-2 border-t border-slate-200/60 dark:border-slate-800/70 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 overflow-x-auto whitespace-nowrap no-scrollbar"
            >
              <button
                onClick={onGoHome}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer shrink-0 font-medium"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Trang chủ</span>
              </button>
              {breadcrumbs.map((item, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <div key={idx} className="inline-flex items-center gap-1 min-w-0">
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
                    {isLast || !item.onClick ? (
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-50/80 dark:bg-indigo-500/15 font-semibold text-indigo-700 dark:text-indigo-300 truncate max-w-[200px] sm:max-w-[340px]">
                        {item.label}
                      </span>
                    ) : (
                      <button
                        onClick={item.onClick}
                        className="px-2 py-0.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer truncate max-w-[160px] sm:max-w-[240px] font-medium"
                      >
                        {item.label}
                      </button>
                    )}
                  </div>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xl p-6 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Save className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900 dark:text-white text-base">
                    Sao lưu & Khôi phục
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Xuất hoặc nhập tiến trình bằng file JSON
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 mb-5 leading-relaxed">
              Toàn bộ đáp án đã làm, danh sách <strong>⭐ Câu hay</strong>, <strong>🔥 Câu khó</strong> và cài đặt của tất cả các môn sẽ được lưu vào 1 file{' '}
              <code className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-mono">
                .json
              </code>
              .
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={handleExport}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-semibold text-sm bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-md shadow-indigo-500/25 transition-all cursor-pointer active:scale-[0.98]"
              >
                <Download className="w-4 h-4" />
                Xuất file JSON
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-semibold text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer active:scale-[0.98]"
              >
                <Upload className="w-4 h-4" />
                Nhập file JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {feedback && (
              <div
                className={`mt-4 p-3 rounded-2xl text-sm flex items-start gap-2 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
