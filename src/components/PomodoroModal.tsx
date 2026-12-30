import { useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  CloudRain,
  Coffee,
  Flame,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import {
  formatClock,
  POMODORO_PRESETS,
  type PomodoroController,
} from '../hooks/usePomodoro';
import type { AmbientSoundType } from '../utils/soundEngine';

interface PomodoroModalProps {
  open: boolean;
  onClose: () => void;
  controller: PomodoroController;
  todaySessions: number;
  todayFocusMinutes: number;
}

const AMBIENT_OPTIONS: { id: AmbientSoundType; label: string; icon: typeof CloudRain }[] = [
  { id: 'off', label: 'Tắt', icon: VolumeX },
  { id: 'rain', label: 'Mưa rơi', icon: CloudRain },
  { id: 'waves', label: 'Sóng êm', icon: Waves },
  { id: 'brown', label: 'Nhiễu nâu', icon: Coffee },
];

export function PomodoroModal({
  open,
  onClose,
  controller,
  todaySessions,
  todayFocusMinutes,
}: PomodoroModalProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customFocus, setCustomFocus] = useState(String(controller.focusMin));
  const [customBreak, setCustomBreak] = useState(String(controller.breakMin));

  if (!open) return null;

  const isFocus = controller.phase === 'focus';
  const ringR = 74;
  const ringC = 2 * Math.PI * ringR;
  const ringOff = ringC - (controller.progressPercent / 100) * ringC;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[30px] bg-white dark:bg-[#0d1424] border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden my-auto animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                isFocus
                  ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Pomodoro & Focus Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hôm nay: <strong className="text-slate-700 dark:text-slate-200">{todaySessions} phiên</strong> •{' '}
                <strong className="text-slate-700 dark:text-slate-200">{todayFocusMinutes} phút</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Đóng Pomodoro"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Phase Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={() => controller.switchPhase('focus')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isFocus
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Tập trung ({controller.focusMin}p)
            </button>
            <button
              type="button"
              onClick={() => controller.switchPhase('break')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                !isFocus
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" />
              Nghỉ ngắn ({controller.breakMin}p)
            </button>
          </div>

          {/* Preset Selector */}
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1.5">
              {POMODORO_PRESETS.map((preset) => {
                const active = controller.presetId === preset.id && !customOpen;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCustomOpen(false);
                      controller.selectPreset(preset);
                    }}
                    className={`px-2 py-2 rounded-xl text-center transition-all cursor-pointer border ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500/60 text-indigo-700 dark:text-indigo-300'
                        : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-extrabold tabular-nums">{preset.label}</div>
                    <div className="text-[10px] opacity-75">{preset.desc}</div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setCustomFocus(String(controller.focusMin));
                  setCustomBreak(String(controller.breakMin));
                  setCustomOpen((v) => !v);
                }}
                className={`px-2 py-2 rounded-xl text-center transition-all cursor-pointer border flex flex-col items-center justify-center ${
                  customOpen || controller.presetId === 'custom'
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500/60 text-indigo-700 dark:text-indigo-300'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 mb-0.5" />
                <div className="text-[10px] font-bold">Tùy chỉnh</div>
              </button>
            </div>

            {customOpen && (
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 flex items-end gap-2 animate-scale-in">
                <label className="flex-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Học (phút)
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={customFocus}
                    onChange={(e) => setCustomFocus(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white"
                  />
                </label>
                <label className="flex-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Nghỉ (phút)
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={customBreak}
                    onChange={(e) => setCustomBreak(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    controller.applyCustomDurations(Number(customFocus), Number(customBreak));
                    setCustomOpen(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Áp dụng
                </button>
              </div>
            )}
          </div>

          {/* Circular Countdown Clock */}
          <div className="flex flex-col items-center justify-center py-1">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg className="w-44 h-44 -rotate-90" viewBox="0 0 176 176">
                <circle
                  cx="88"
                  cy="88"
                  r={ringR}
                  fill="none"
                  className="stroke-slate-100 dark:stroke-slate-800"
                  strokeWidth="10"
                />
                <circle
                  cx="88"
                  cy="88"
                  r={ringR}
                  fill="none"
                  stroke={isFocus ? '#f43f5e' : '#10b981'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOff}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  className={`text-[11px] font-extrabold uppercase tracking-widest ${
                    isFocus
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {isFocus ? 'Tập trung' : 'Nghỉ ngơi'}
                </span>
                <span className="font-display text-4xl font-extrabold tabular-nums text-slate-900 dark:text-white tracking-tight mt-0.5">
                  {formatClock(controller.secondsLeft)}
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  {controller.running ? 'Đang chạy ngầm...' : 'Đang tạm dừng'}
                </span>
              </div>
            </div>

            {controller.completedBanner && (
              <div className="mt-3 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{controller.completedBanner}</span>
              </div>
            )}
          </div>

          {/* Primary Controls */}
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={controller.toggleRunning}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl font-bold text-sm text-white shadow-lg transition-all cursor-pointer active:scale-[0.98] ${
                isFocus
                  ? 'bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-700 hover:to-orange-700 shadow-rose-500/25'
                  : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-500/25'
              }`}
            >
              {controller.running ? (
                <>
                  <Pause className="w-4 h-4" />
                  Tạm dừng
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  {controller.secondsLeft < controller.totalPhaseSeconds ? 'Tiếp tục' : 'Bắt đầu ngay'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={controller.resetTimer}
              className="p-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              title="Đặt lại đồng hồ"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => controller.setBellEnabled(!controller.bellEnabled)}
              className={`p-3 rounded-2xl transition-colors cursor-pointer ${
                controller.bellEnabled
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/25'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
              }`}
              title={controller.bellEnabled ? 'Chuông báo hết giờ: Bật' : 'Chuông báo hết giờ: Tắt'}
            >
              {controller.bellEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </button>
          </div>

          {/* Ambient Focus Soundscapes */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Headphones className="w-3.5 h-3.5 text-indigo-500" />
                Âm thanh nền tập trung (Offline)
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={controller.autoSwitch}
                  onChange={(e) => controller.setAutoSwitch(e.target.checked)}
                  className="rounded accent-indigo-600 cursor-pointer"
                />
                Tự chuyển phiên
              </label>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {AMBIENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = controller.ambient === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => controller.setAmbient(opt.id)}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer border ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {controller.ambient !== 'off' && (
              <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <Volume2 className="w-4 h-4 text-indigo-500 shrink-0" />
                <input
                  type="range"
                  min={0.08}
                  max={1}
                  step={0.04}
                  value={controller.ambientVolume}
                  onChange={(e) => controller.setAmbientVolume(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                  aria-label="Âm lượng nền"
                />
                <span className="text-[11px] font-bold tabular-nums text-slate-500 w-8 text-right">
                  {Math.round(controller.ambientVolume * 100)}%
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
