import { useCallback, useEffect, useRef, useState } from 'react';
import { studySound, type AmbientSoundType } from '../utils/soundEngine';

export type PomodoroPhase = 'focus' | 'break';

export interface PomodoroPreset {
  id: '25-5' | '50-10' | '15-3' | 'custom';
  label: string;
  desc: string;
  focusMin: number;
  breakMin: number;
}

export const POMODORO_PRESETS: PomodoroPreset[] = [
  { id: '25-5', label: '25 / 5', desc: 'Kinh điển', focusMin: 25, breakMin: 5 },
  { id: '50-10', label: '50 / 10', desc: 'Chuyên sâu', focusMin: 50, breakMin: 10 },
  { id: '15-3', label: '15 / 3', desc: 'Nước rút', focusMin: 15, breakMin: 3 },
];

export interface PomodoroState {
  presetId: PomodoroPreset['id'];
  focusMin: number;
  breakMin: number;
  phase: PomodoroPhase;
  secondsLeft: number;
  running: boolean;
  autoSwitch: boolean;
  bellEnabled: boolean;
  ambient: AmbientSoundType;
  ambientVolume: number;
  completedBanner: string | null;
}

interface UsePomodoroOptions {
  baseTitle: string;
  onFocusCompleted: (minutes: number) => void;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function usePomodoro({ baseTitle, onFocusCompleted }: UsePomodoroOptions) {
  const [presetId, setPresetId] = useState<PomodoroPreset['id']>('25-5');
  const [focusMin, setFocusMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [autoSwitch, setAutoSwitch] = useState(true);
  const [bellEnabled, setBellEnabled] = useState(true);
  const [ambient, setAmbientState] = useState<AmbientSoundType>('off');
  const [ambientVolume, setAmbientVolumeState] = useState(0.4);
  const [completedBanner, setCompletedBanner] = useState<string | null>(null);

  const onFocusCompletedRef = useRef(onFocusCompleted);
  useEffect(() => {
    onFocusCompletedRef.current = onFocusCompleted;
  }, [onFocusCompleted]);

  // Countdown tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        // Phase finished
        if (phase === 'focus') {
          onFocusCompletedRef.current(focusMin);
          if (bellEnabled) studySound.playPomodoroBell(true);
          setPhase('break');
          setCompletedBanner(`Hoàn thành phiên tập trung ${focusMin} phút! Nghỉ giải lao ${breakMin} phút nhé.`);
          if (!autoSwitch) setRunning(false);
          return breakMin * 60;
        } else {
          if (bellEnabled) studySound.playPomodoroBell(false);
          setPhase('focus');
          setCompletedBanner(`Hết giờ nghỉ! Sẵn sàng cho phiên tập trung ${focusMin} phút mới.`);
          if (!autoSwitch) setRunning(false);
          return focusMin * 60;
        }
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase, focusMin, breakMin, autoSwitch, bellEnabled]);

  // Update browser tab title while timer is running
  useEffect(() => {
    if (running) {
      const tag = phase === 'focus' ? '🍅' : '☕';
      document.title = `${tag} ${formatClock(secondsLeft)} • ${baseTitle}`;
    } else {
      document.title = baseTitle;
    }
    return () => {
      document.title = baseTitle;
    };
  }, [running, secondsLeft, phase, baseTitle]);

  // Cleanup ambient audio on unmount
  useEffect(() => {
    return () => {
      studySound.stopAmbient();
    };
  }, []);

  const selectPreset = useCallback((preset: PomodoroPreset) => {
    setRunning(false);
    setPresetId(preset.id);
    setFocusMin(preset.focusMin);
    setBreakMin(preset.breakMin);
    setPhase('focus');
    setSecondsLeft(preset.focusMin * 60);
    setCompletedBanner(null);
  }, []);

  const applyCustomDurations = useCallback((nextFocus: number, nextBreak: number) => {
    const f = Math.max(5, Math.min(120, Math.round(nextFocus) || 25));
    const b = Math.max(1, Math.min(30, Math.round(nextBreak) || 5));
    setRunning(false);
    setPresetId('custom');
    setFocusMin(f);
    setBreakMin(b);
    setPhase('focus');
    setSecondsLeft(f * 60);
    setCompletedBanner(null);
  }, []);

  const toggleRunning = useCallback(() => {
    setCompletedBanner(null);
    setRunning((r) => !r);
  }, []);

  const resetTimer = useCallback(() => {
    setRunning(false);
    setCompletedBanner(null);
    setSecondsLeft((phase === 'focus' ? focusMin : breakMin) * 60);
  }, [phase, focusMin, breakMin]);

  const switchPhase = useCallback(
    (nextPhase: PomodoroPhase) => {
      setRunning(false);
      setCompletedBanner(null);
      setPhase(nextPhase);
      setSecondsLeft((nextPhase === 'focus' ? focusMin : breakMin) * 60);
    },
    [focusMin, breakMin]
  );

  const setAmbient = useCallback(
    (type: AmbientSoundType) => {
      setAmbientState(type);
      studySound.setAmbient(type, ambientVolume);
    },
    [ambientVolume]
  );

  const setAmbientVolume = useCallback((vol: number) => {
    setAmbientVolumeState(vol);
    studySound.setAmbientVolume(vol);
  }, []);

  const totalPhaseSeconds = (phase === 'focus' ? focusMin : breakMin) * 60;
  const progressPercent =
    totalPhaseSeconds > 0
      ? Math.min(100, Math.max(0, ((totalPhaseSeconds - secondsLeft) / totalPhaseSeconds) * 100))
      : 0;

  return {
    presetId,
    focusMin,
    breakMin,
    phase,
    secondsLeft,
    totalPhaseSeconds,
    progressPercent,
    running,
    autoSwitch,
    bellEnabled,
    ambient,
    ambientVolume,
    completedBanner,
    clearBanner: () => setCompletedBanner(null),
    selectPreset,
    applyCustomDurations,
    toggleRunning,
    resetTimer,
    switchPhase,
    setAutoSwitch,
    setBellEnabled,
    setAmbient,
    setAmbientVolume,
  };
}

export type PomodoroController = ReturnType<typeof usePomodoro>;
