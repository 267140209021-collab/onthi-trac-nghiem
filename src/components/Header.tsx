import { useRef, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  GraduationCap,
  Home,
  Moon,
  RefreshCw,
  Save,
  Sun,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { SyncStatus } from '../types';
import { createBackupPayload, restoreFromBackup } from '../utils/storage';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface HeaderProps {
  appTitle: string;
  breadcrumbs: BreadcrumbItem[];
  darkMode: boolean;
  syncStatus: SyncStatus;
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
      <header className="sticky top-0 z-30 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/75 dark:bg-[#0b1120]/80 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_16px_rgba(0,0,0,0.35)] print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="h-16 flex items-center justify-between gap-3">
            <button
              onClick={onGoHome}
              className="flex items-center gap-3 group text-left cursor-pointer min-w-0"
            >
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25 ring-1 ring-white/25 group-hover:scale-105 group-hover:shadow-indigo-500/40 transition-all shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="truncate">
                <span className="font-display font-extrabold text-base sm:text-lg tracking-tight bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-800 dark:from-white dark:via-indigo-100 dark:to-slate-200 bg-clip-text text-transparent">
                  {appTitle}
                </span>
                <div className="hidden sm:block text-[11px] font-medium text-slate-400 dark:text-slate-500 -mt-0.5">
                  Luyện đề thông minh • Đồng bộ Cloud
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={onOpenCloudSync}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer active:scale-[0.98] ${
                  syncStatus === 'synced' || syncStatus === 'idle'
                    ? 'bg-emerald-50/90 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25'
                    : syncStatus === 'syncing'
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30'
                    : syncStatus === 'error'
                    ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30'
                    : 'bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/60'
                }`}
                title="Đồng bộ tự động giữa máy tính và điện thoại qua GitHub Gist"
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : syncStatus === 'error' ? (
                  <CloudOff className="w-4 h-4" />
                ) : (
                  <span className="relative inline-flex items-center">
                    <Cloud className="w-4 h-4" />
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
                    : 'Đồng bộ Cloud'}
                </span>
                <span className="sm:hidden">
                  {syncStatus === 'syncing'
                    ? 'Sync...'
                    : syncStatus === 'synced' || syncStatus === 'idle'
                    ? 'Cloud'
                    : syncStatus === 'error'
                    ? 'Lỗi'
                    : 'Cloud'}
                </span>
              </button>

              <button
                onClick={() => {
                  setFeedback(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/90 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title="Sao lưu / Khôi phục file JSON thủ công"
              >
                <Save className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="hidden md:inline">Sao lưu JSON</span>
                <span className="md:hidden">JSON</span>
              </button>

              <button
                onClick={onToggleDarkMode}
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/90 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-300 transition-colors cursor-pointer"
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
              className="pb-2.5 flex items-center gap-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 overflow-x-auto whitespace-nowrap no-scrollbar"
            >
              <button
                onClick={onGoHome}
                className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Trang chủ</span>
              </button>
              {breadcrumbs.map((item, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <div key={idx} className="inline-flex items-center gap-1 min-w-0">
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    {isLast || !item.onClick ? (
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px] sm:max-w-[320px]">
                        {item.label}
                      </span>
                    ) : (
                      <button
                        onClick={item.onClick}
                        className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer truncate max-w-[160px] sm:max-w-[240px]"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xl p-6 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Save className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900 dark:text-white text-base">
                    Sao lưu & Khôi phục
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Đồng bộ tiến trình giữa máy tính và điện thoại
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 mb-5 leading-relaxed">
              Toàn bộ đáp án đã làm, danh sách <strong>⭐ Câu hay</strong>, <strong>🔥 Câu khó</strong> và cài đặt của tất cả các môn sẽ được lưu vào 1 file <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">.json</code>.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={handleExport}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Xuất file JSON
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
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
                className={`mt-4 p-3 rounded-xl text-sm flex items-start gap-2 ${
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
