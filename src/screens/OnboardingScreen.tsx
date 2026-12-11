import React, { useState } from 'react';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';

export const OnboardingScreen: React.FC = () => {
  const { settings, onboardingGoals, toggleGoal, completeOnboarding } = useApp();
  const [isCompleting, setIsCompleting] = useState(false);

  const selectedCount = settings.goals.length;
  const hasGoals = selectedCount > 0;

  const handleComplete = async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    try {
      await completeOnboarding();
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col justify-between px-4 sm:px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] max-w-[430px] lg:max-w-2xl mx-auto gap-6">
      {/* Onboarding Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-2"
          aria-label={hasGoals ? `Bước 2/2: Đã chọn ${selectedCount} mục tiêu` : 'Bước 1/2: Chọn mục tiêu'}
        >
          <span className="w-6 h-2 rounded-full bg-light-primary dark:bg-dark-primary transition-all" />
          <span
            className={`h-2 rounded-full transition-all ${
              hasGoals
                ? 'w-6 bg-light-primary dark:bg-dark-primary'
                : 'w-2.5 bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
            }`}
          />
          <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {hasGoals ? `Đã chọn ${selectedCount} mục tiêu` : 'Chọn mục tiêu'}
          </span>
        </div>
        <button
          type="button"
          disabled={isCompleting}
          onClick={() => void handleComplete()}
          className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary px-3 py-2 rounded-full min-h-[40px] disabled:opacity-50"
        >
          Bỏ qua
        </button>
      </header>

      {/* Main Value Proposition & Quick Preference */}
      <main className="flex-1 flex flex-col justify-center gap-6">
        <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-6 flex flex-col items-center text-center gap-4 shadow-sm">
          <SafeImage
            src={CAT_CHEF_IMAGE}
            alt="Chú mèo đầu bếp đội mũ hoa anh đào"
            fallbackIcon="pets"
            className="w-40 h-40 rounded-full object-cover border-4 border-light-surface-container-lowest dark:border-dark-surface-container-high shadow-sm"
          />
          <div className="flex flex-col gap-2 max-w-md">
            <h1 className="font-display font-extrabold text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface text-balance">
              Chào mừng đến Bếp Mèo Sakura
            </h1>
            <p className="font-body text-sm leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              Học nấu ăn đơn giản nhất từ nguyên liệu sẵn có trong tủ lạnh và lưu lại hành trình cơm nhà mỗi ngày.
            </p>
          </div>
        </div>

        {/* Quick Goal Selector */}
        <section aria-label="Mục tiêu nấu ăn của bạn" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
              Bạn muốn bắt đầu từ đâu?
            </h2>
            <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
              {selectedCount}/{onboardingGoals.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onboardingGoals.map((goal) => {
              const selected = settings.goals.includes(goal);
              return (
                <button
                  key={goal}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void toggleGoal(goal)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 min-h-[40px] font-label text-xs font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                  }`}
                >
                  {selected && (
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      check
                    </span>
                  )}
                  <span>{goal}</span>
                </button>
              );
            })}
          </div>
          <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {hasGoals
              ? 'Mèo đã ghi nhớ mục tiêu của bạn, có thể thay đổi bất kỳ lúc nào trong Cài đặt.'
              : 'Chọn một hoặc nhiều mục tiêu phù hợp với nhịp bếp của bạn nhé.'}
          </p>
        </section>
      </main>

      {/* Primary Next CTA */}
      <footer className="flex flex-col gap-2 pt-2">
        <button
          type="button"
          disabled={isCompleting}
          onClick={() => void handleComplete()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-6 py-3.5 min-h-[48px] shadow-sm hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-[0.98] transition-transform font-label text-sm font-semibold disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            skillet
          </span>
          <span>{isCompleting ? 'Đang lưu...' : 'Bắt đầu vào bếp'}</span>
        </button>
      </footer>
    </div>
  );
};
