import { type FormEvent, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { CloudSyncConfig, SyncStatus } from '../types';
import { connectWithToken, GITHUB_TOKEN_CREATE_URL, type SyncResult } from '../utils/cloudSync';

interface CloudSyncModalProps {
  open: boolean;
  config: CloudSyncConfig | null;
  status: SyncStatus;
  errorMessage: string | null;
  onClose: () => void;
  onConnected: (result: SyncResult) => void;
  onSyncNow: () => Promise<void>;
  onToggleAutoSync: (enabled: boolean) => void;
  onDisconnect: () => void;
}

function formatSyncTime(ts?: number): string {
  if (!ts) return 'Chưa đồng bộ';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 15) return 'Vừa xong';
  if (diffSec < 60) return `${diffSec} giây trước`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const d = new Date(ts);
  return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} (${d.toLocaleDateString('vi-VN')})`;
}

export function CloudSyncModal({
  open,
  config,
  status,
  errorMessage,
  onClose,
  onConnected,
  onSyncNow,
  onToggleAutoSync,
  onDisconnect,
}: CloudSyncModalProps) {
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!open) return null;

  const handleConnect = async (e: FormEvent) => {
    e.preventDefault();
    setLocalFeedback(null);
    setConnecting(true);
    try {
      const res = await connectWithToken(tokenInput);
      setTokenInput('');
      onConnected(res);
      setLocalFeedback({
        type: 'success',
        text:
          res.mode === 'connected-existing'
            ? `Đã kết nối kho đồng bộ sẵn có (${res.quizCount} bộ đề) và gộp tiến trình thành công!`
            : 'Đã tạo kho Gist riêng tư trên GitHub và bật tự động đồng bộ!',
      });
    } catch (err) {
      setLocalFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Kết nối thất bại. Vui lòng thử lại.',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleCopyToken = async () => {
    if (!config?.token) return;
    try {
      await navigator.clipboard.writeText(config.token);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2200);
    } catch {
      setLocalFeedback({
        type: 'error',
        text: 'Trình duyệt không cho phép sao chép tự động.',
      });
    }
  };

  const handleManualSync = async () => {
    setLocalFeedback(null);
    await onSyncNow();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xl p-5 sm:p-6 my-auto animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                config
                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400'
                  : 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400'
              }`}
            >
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 dark:text-white text-base">
                Đồng bộ Cloud (GitHub Gist)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tự động đồng bộ tiến trình giữa máy tính và điện thoại
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!config ? (
          <div className="space-y-4">
            {/* Step-by-step instructions */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4 space-y-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div className="space-y-1.5 flex-1">
                  <p>
                    Tạo 1 mã <strong>GitHub Token</strong> (chỉ cấp duy nhất quyền{' '}
                    <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[11px]">
                      gist
                    </code>
                    ), chọn <em>No expiration</em> rồi bấm <strong>Generate token</strong> và copy:
                  </p>
                  <a
                    href={GITHUB_TOKEN_CREATE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white transition-colors"
                  >
                    Mở trang tạo Token GitHub
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p>Dán mã Token vừa tạo vào ô bên dưới và bấm <strong>Kết nối & Đồng bộ</strong>.</p>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <p>
                  Trên <strong>điện thoại</strong>, mở web và dán <strong>cùng mã Token đó</strong> — hệ thống tự nhận diện kho Gist riêng tư của bạn và đồng bộ 2 chiều tức thì!
                </p>
              </div>
            </div>

            <form onSubmit={handleConnect} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  GitHub Personal Access Token (ghp_... hoặc github_pat_...)
                </label>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Dán mã Token GitHub vào đây..."
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showToken ? 'Ẩn token' : 'Hiện token'}
                  >
                    {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={connecting || !tokenInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-sm transition-colors cursor-pointer"
              >
                {connecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang kết nối & đồng bộ...
                  </>
                ) : (
                  <>
                    <Cloud className="w-4 h-4" />
                    Kết nối & Đồng bộ ngay
                  </>
                )}
              </button>
            </form>

            <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Dữ liệu được lưu vào <strong>Secret Gist riêng tư</strong> trên tài khoản GitHub của chính bạn. Token chỉ lưu cục bộ trên trình duyệt, không gửi qua máy chủ trung gian nào.
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Connected Status Card */}
            <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Đã kết nối{config.username ? ` (@${config.username})` : ''}
                  </span>
                </div>
                <a
                  href={`https://gist.github.com/${config.gistId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Xem Gist
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="text-xs text-emerald-700/90 dark:text-emerald-300/90">
                Lần đồng bộ gần nhất: <strong>{formatSyncTime(config.lastSyncedAt)}</strong>
              </div>
            </div>

            {/* Auto-sync Toggle */}
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 cursor-pointer select-none">
              <div>
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Tự động đồng bộ 2 chiều
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Tự gom & đẩy lên Cloud định kỳ (~30s hoặc khi thoát bài) & kéo về khi mở lại tab
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.autoSync}
                onChange={(e) => onToggleAutoSync(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            {/* Pair Phone Helper */}
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div className="text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
                  <strong>Ghép đôi điện thoại:</strong> Sao chép Token này, gửi sang điện thoại và dán vào mục <em>Đồng bộ Cloud</em>.
                </div>
              </div>
              <button
                onClick={handleCopyToken}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer shrink-0"
              >
                {copiedToken ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Chép Token
                  </>
                )}
              </button>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={handleManualSync}
                disabled={status === 'syncing'}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-sm transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${status === 'syncing' ? 'animate-spin' : ''}`} />
                {status === 'syncing' ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
              </button>

              <button
                onClick={() => {
                  if (
                    window.confirm(
                      'Ngắt kết nối đồng bộ trên thiết bị này? (Dữ liệu đã làm trên máy và trên GitHub Gist vẫn được giữ nguyên)'
                    )
                  ) {
                    setLocalFeedback(null);
                    onDisconnect();
                  }
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/50 text-slate-700 hover:text-rose-600 dark:text-slate-200 dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Ngắt kết nối
              </button>
            </div>
          </div>
        )}

        {/* Feedback / Error Banner */}
        {(localFeedback || (status === 'error' && errorMessage)) && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs sm:text-sm flex items-start gap-2 ${
              localFeedback?.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
            }`}
          >
            {localFeedback?.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <span>{localFeedback?.text ?? errorMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
