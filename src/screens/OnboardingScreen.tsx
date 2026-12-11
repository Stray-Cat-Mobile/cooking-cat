import React from 'react';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE, ONBOARDING_GOALS } from '../data/kitchenData';

export const OnboardingScreen: React.FC = () => {
  const { settings, toggleGoal, completeOnboarding } = useApp();

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col justify-between p-4 sm:p-6 max-w-[430px] lg:max-w-2xl mx-auto gap-6">
      {/* Onboarding Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="w-6 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
          <span className="w-2 h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
        </div>
        <button
          type="button"
          onClick={completeOnboarding}
          className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary px-3 py-2 rounded-full min-h-[40px]"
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
          <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
            Bạn muốn bắt đầu từ đâu?
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {ONBOARDING_GOALS.map((goal) => {
              const selected = settings.goals.includes(goal);
              return (
                <button
                  key={goal}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleGoal(goal)}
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
        </section>
      </main>

      {/* Primary Next CTA */}
      <footer className="flex flex-col gap-2 pt-2">
        <button
          type="button"
          onClick={completeOnboarding}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-6 py-3.5 min-h-[48px] shadow-sm hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-[0.98] transition-transform font-label text-sm font-semibold"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            skillet
          </span>
          <span>Bắt đầu vào bếp</span>
        </button>
      </footer>
    </div>
  );
};
