import React, { useEffect, useState } from 'react';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';
import { playKitchenChime, speakVietnamese, stopSpeaking } from '../utils/audio';
import { triggerHaptic } from '../utils/iosBridge';

function formatTime(sec: number) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const CookingModeScreen: React.FC = () => {
  const {
    activeRecipe,
    activeStepIndex,
    setActiveStepIndex,
    navigate,
    settings,
    updateSettings,
    logCookedRecipe,
  } = useApp();

  const steps = activeRecipe.steps;
  const safeStepIndex = Math.min(Math.max(0, activeStepIndex), Math.max(0, steps.length - 1));
  const step = steps[safeStepIndex] ?? steps[0];
  const autoSpeak = settings.voiceEnabled;

  const [remaining, setRemaining] = useState(step.seconds);
  const [running, setRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);
  const [finishedDish, setFinishedDish] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  useEffect(() => {
    setFinishedDish(false);
  }, [activeRecipe.id]);

  useEffect(() => {
    setRunning(false);
    setTimerFinished(false);
    setRemaining(step.seconds);
  }, [activeRecipe.id, safeStepIndex, step.seconds]);

  useEffect(() => {
    if (autoSpeak) {
      speakVietnamese(`Bước ${safeStepIndex + 1}. ${step.title}. ${step.desc}`);
    }
    return () => {
      stopSpeaking();
    };
  }, [safeStepIndex, step, autoSpeak]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setTimerFinished(true);
          triggerHaptic('success');
          if (settings.timerSound) {
            playKitchenChime();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, settings.timerSound]);

  const handleToggleTimer = () => {
    triggerHaptic('light');
    if (timerFinished) {
      setRemaining(step.seconds);
      setTimerFinished(false);
      setRunning(true);
      return;
    }
    setRunning((r) => !r);
  };

  const handleToggleAutoSpeak = () => {
    triggerHaptic('light');
    const next = !autoSpeak;
    if (!next) {
      stopSpeaking();
    }
    void updateSettings({ voiceEnabled: next });
  };

  const handleNext = async () => {
    if (safeStepIndex < steps.length - 1) {
      triggerHaptic('light');
      setActiveStepIndex(safeStepIndex + 1);
    } else if (!finishedDish && !isCompleting) {
      setIsCompleting(true);
      try {
        await logCookedRecipe(activeRecipe.id);
        triggerHaptic('success');
        setFinishedDish(true);
      } finally {
        setIsCompleting(false);
      }
    } else if (finishedDish) {
      triggerHaptic('light');
      navigate('journal');
    }
  };

  const progressPct = Math.round(((safeStepIndex + 1) / steps.length) * 100);

  return (
    <div className="min-h-[100dvh] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col justify-between px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-4 max-w-[430px] mx-auto gap-5">
      {/* Focused Task Flow Header */}
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('recipe', { recipeId: activeRecipe.id })}
          aria-label="Thoát chế độ nấu"
          className="inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>

        <div className="flex flex-col items-center min-w-0">
          <span className="font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary truncate">
            {activeRecipe.title}
          </span>
          <span className="font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface tabular-nums">
            Bước {safeStepIndex + 1} / {steps.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigate('ai')}
          aria-label="Mở Trợ lý Mèo AI"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-sakura-petal flex items-center justify-center text-light-primary shadow-sm hover:opacity-90 active:scale-95 transition-transform"
        >
          <span className="material-symbols-outlined text-[20px] material-symbols-filled">
            pets
          </span>
        </button>
      </header>

      {/* Progress Bar */}
      <div className="w-full h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
        <div
          className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Step Card */}
      <main className="flex-1 flex flex-col justify-center gap-5">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-1 rounded-full">
              {step.badge}
            </span>
            <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {step.durationLabel}
            </span>
          </div>

          <h1 className="font-display font-extrabold text-[26px] sm:text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface text-balance">
            {step.title}
          </h1>

          <p className="font-body text-base leading-6 text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {step.desc}
          </p>

          {/* Voice & AI Assistant Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-light-surface-container dark:border-dark-surface-container">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  speakVietnamese(`Bước ${safeStepIndex + 1}. ${step.title}. ${step.desc}`)
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] shadow-sm hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 transition-transform font-label text-xs font-semibold whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  volume_up
                </span>
                <span>Đọc bước này</span>
              </button>

              <button
                type="button"
                aria-pressed={autoSpeak}
                onClick={handleToggleAutoSpeak}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 min-h-[40px] transition-colors font-label text-xs font-semibold whitespace-nowrap ${
                  autoSpeak
                    ? 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  record_voice_over
                </span>
                <span>Tự đọc</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('ai')}
              className="inline-flex items-center gap-1.5 rounded-full bg-sakura-petal text-light-primary px-3.5 py-2 min-h-[40px] hover:opacity-90 transition-opacity font-label text-xs font-semibold whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                smart_toy
              </span>
              <span>Hỏi Mèo AI</span>
            </button>
          </div>

          {/* Cat Chef Encouragement */}
          <div className="bg-light-surface-container-low dark:bg-dark-surface-container rounded-2xl p-3.5 flex items-center gap-3">
            <SafeImage
              src={CAT_CHEF_IMAGE}
              alt="Mèo đầu bếp Sakura"
              fallbackIcon="pets"
              className="w-10 h-10 rounded-full object-cover shrink-0"
            />
            <p className="font-body text-xs leading-[18px] text-light-on-surface dark:text-dark-on-surface text-pretty">
              {step.tip}
            </p>
          </div>
        </article>

        {/* Big Easy-to-Tap Timer */}
        <section
          aria-label="Đồng hồ hẹn giờ"
          className="bg-light-surface-container dark:bg-dark-surface-container rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4"
        >
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Hẹn giờ bước này
            </span>
            <span className="font-mono font-bold text-[26px] leading-8 text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatTime(remaining)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {(running || remaining !== step.seconds) && (
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setTimerFinished(false);
                  setRemaining(step.seconds);
                }}
                aria-label="Đặt lại đồng hồ"
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm"
              >
                <span className="material-symbols-outlined text-[20px]">replay</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleTimer}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-3 min-h-[48px] shadow-sm active:scale-95 transition-transform font-label text-sm font-semibold whitespace-nowrap ${
                timerFinished
                  ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                  : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {timerFinished ? 'check' : running ? 'pause' : 'play_arrow'}
              </span>
              <span>{timerFinished ? 'Xong rồi!' : running ? 'Tạm dừng' : 'Bắt đầu'}</span>
            </button>
          </div>
        </section>
      </main>

      {/* Bottom Step Controls */}
      <footer className="grid grid-cols-2 gap-3 pt-1 pb-[env(safe-area-inset-bottom)]">
        <button
          type="button"
          disabled={safeStepIndex === 0}
          onClick={() => {
            triggerHaptic('light');
            setActiveStepIndex(Math.max(0, safeStepIndex - 1));
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3.5 min-h-[48px] font-label text-sm font-semibold transition-transform ${
            safeStepIndex === 0
              ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-not-allowed opacity-60'
              : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant active:scale-95'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Bước trước</span>
        </button>

        <button
          type="button"
          disabled={isCompleting}
          onClick={() => void handleNext()}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3.5 min-h-[48px] shadow-sm active:scale-95 transition-all font-label text-sm font-semibold disabled:opacity-70 ${
            finishedDish
              ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
              : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
          }`}
        >
          <span>
            {isCompleting
              ? 'Đang lưu...'
              : finishedDish
                ? 'Xem nhật ký!'
                : safeStepIndex === steps.length - 1
                  ? 'Hoàn thành'
                  : 'Bước tiếp theo'}
          </span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {safeStepIndex === steps.length - 1 ? 'task_alt' : 'arrow_forward'}
          </span>
        </button>
      </footer>
    </div>
  );
};
