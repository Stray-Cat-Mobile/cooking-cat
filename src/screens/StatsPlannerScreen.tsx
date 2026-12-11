import React, { useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { useApp } from '../context/AppContext';
import { RECIPES } from '../data/kitchenData';

type PeriodKey = 'week' | 'month' | 'all';

const DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const StatsPlannerScreen: React.FC = () => {
  const {
    navigate,
    weeklyBarCounts,
    totalCookedMonth,
    savedMenusCount,
    mealPlans,
    addMealPlan,
    shoppingItems,
  } = useApp();

  const [period, setPeriod] = useState<PeriodKey>('week');
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState(RECIPES[0].id);
  const [whenInput, setWhenInput] = useState('Chủ nhật • Bữa tối');

  const weekCount = weeklyBarCounts.reduce((s, n) => s + n, 0);
  const weekMinutes = weekCount * 12;

  const periodStats = {
    week: {
      subtitle: `${weekCount} món đã nấu · ${weekMinutes} phút đứng bếp`,
      fastDishes: `${Math.max(0, weekCount - 1)} món`,
      fastShare: 'Chiếm 80% tuần này',
      menus: `${Math.max(1, Math.min(savedMenusCount, 2))} thực đơn`,
      bars: weeklyBarCounts,
    },
    month: {
      subtitle: `${totalCookedMonth} món đã nấu · ${totalCookedMonth * 12} phút đứng bếp`,
      fastDishes: `${Math.round(totalCookedMonth * 0.6)} món`,
      fastShare: 'Chiếm 58% tổng số',
      menus: `${savedMenusCount} thực đơn`,
      bars: weeklyBarCounts.map((v, i) => v + (i % 2 === 0 ? 1 : 0)),
    },
    all: {
      subtitle: `${totalCookedMonth + 16} món đã nấu · ${(totalCookedMonth + 16) * 12} phút đứng bếp`,
      fastDishes: `${totalCookedMonth + 6} món`,
      fastShare: 'Chiếm 64% tổng số',
      menus: `${savedMenusCount + 5} thực đơn`,
      bars: weeklyBarCounts.map((v) => v + 2),
    },
  }[period];

  const maxBar = Math.max(1, ...periodStats.bars);
  const remainingShopCount = shoppingItems.filter((i) => !i.checked).length;

  const handleAddPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const rec = RECIPES.find((r) => r.id === selectedRecipeId) ?? RECIPES[0];
    addMealPlan(rec.title, whenInput.trim() || 'Cuối tuần • Dự kiến', rec.id, rec.durationMinutes);
    setShowAddForm(false);
  };

  return (
    <LayoutShell headerVariant="main" title="Bếp Mèo Sakura" subtitle="Thực đơn & thống kê">
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6">
        {/* Page Title & Period Filter Chips */}
        <section aria-label="Bộ lọc thời gian" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h1 className="font-display font-extrabold text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface">
              Thống kê bếp núc
            </h1>

            {/* Quick Hub Navigation Links */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('shopping')}
                className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 min-h-[38px] font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                  shopping_basket
                </span>
                <span className="tabular-nums">Đi chợ ({remainingShopCount})</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('journal')}
                className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 min-h-[38px] font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                  auto_stories
                </span>
                <span>Nhật ký</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-full bg-sakura-petal px-3.5 py-2 min-h-[38px] font-label text-xs font-semibold text-light-primary"
              >
                <span className="material-symbols-outlined text-[16px]">workspace_premium</span>
                <span>Huy hiệu</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(
              [
                { id: 'week', label: 'Tuần này' },
                { id: 'month', label: 'Tháng 12' },
                { id: 'all', label: 'Tất cả' },
              ] as const
            ).map((tab) => {
              const active = period === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPeriod(tab.id)}
                  className={`inline-flex items-center rounded-full px-4 py-2 min-h-[40px] font-label text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Chart & Breakdown */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <section
              aria-label="Biểu đồ nhịp vào bếp"
              className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-3xl p-5 shadow-sm flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                    Nhịp vào bếp
                  </h2>
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {periodStats.subtitle}
                  </p>
                </div>
                <span className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary tabular-nums">
                  +25%
                </span>
              </div>

              {/* 7-Day Bar Chart */}
              <div className="grid grid-cols-7 items-end gap-2 h-36 pt-4">
                {periodStats.bars.map((val, idx) => {
                  const heightPx = val === 0 ? 12 : Math.max(24, Math.round((val / maxBar) * 92));
                  const isToday = idx === 4;
                  return (
                    <div
                      key={DAY_LABELS[idx]}
                      className="flex flex-col items-center justify-end gap-1.5 h-full"
                    >
                      <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {val}
                      </span>
                      <div
                        className={`w-full max-w-[26px] rounded-lg transition-all ${
                          val > 0
                            ? 'bg-light-primary dark:bg-dark-primary'
                            : 'bg-light-surface-container dark:bg-dark-surface-container'
                        }`}
                        style={{ height: `${heightPx}px` }}
                      />
                      <span
                        className={`font-label text-[11px] font-semibold ${
                          isToday
                            ? 'text-light-primary dark:text-dark-primary font-bold'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {DAY_LABELS[idx]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Category Breakdown */}
            <section
              aria-label="Phân loại món đã nấu"
              className="grid grid-cols-2 items-stretch gap-3"
            >
              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Món nhanh &lt; 15p
                </span>
                <span className="font-headline font-bold text-[22px] leading-7 text-light-primary dark:text-dark-primary tabular-nums">
                  {periodStats.fastDishes}
                </span>
                <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {periodStats.fastShare}
                </span>
              </article>

              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Thực đơn trọn bữa
                </span>
                <span className="font-headline font-bold text-[22px] leading-7 text-light-secondary dark:text-dark-secondary tabular-nums">
                  {periodStats.menus}
                </span>
                <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tiết kiệm 35 phút
                </span>
              </article>
            </section>
          </div>

          {/* Right Column: Weekly Menu Log */}
          <section
            aria-label="Thực đơn đã nấu và dự kiến"
            className="lg:col-span-6 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                Lịch thực đơn tuần này
              </h2>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary px-3 py-1.5 rounded-full hover:bg-light-surface-container-low"
              >
                {showAddForm ? 'Đóng' : '+ Thêm món'}
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleAddPlan}
                className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-2xl p-4 flex flex-col gap-3 shadow-sm"
              >
                <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Chọn món dự kiến nấu
                  <select
                    value={selectedRecipeId}
                    onChange={(e) => setSelectedRecipeId(e.target.value)}
                    className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                  >
                    {RECIPES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.durationMinutes} phút)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Thời điểm dự kiến
                  <input
                    type="text"
                    value={whenInput}
                    onChange={(e) => setWhenInput(e.target.value)}
                    placeholder="Vd: Thứ 7 • Bữa tối"
                    className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>

                <button
                  type="submit"
                  className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary py-2.5 px-4 font-label text-xs font-semibold shadow-sm"
                >
                  Lưu vào lịch tuần
                </button>
              </form>
            )}

            <div className="flex flex-col gap-3">
              {mealPlans.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-2xl p-4 flex items-center justify-between gap-3 ${
                    entry.status === 'completed'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-sm'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container'
                  }`}
                >
                  <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                    <span
                      className={`font-label text-[11px] font-semibold ${
                        entry.status === 'completed'
                          ? 'text-light-primary dark:text-dark-primary'
                          : 'text-light-secondary dark:text-dark-secondary'
                      }`}
                    >
                      {entry.whenLabel}
                    </span>
                    <h3 className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface truncate">
                      {entry.title}
                    </h3>
                    <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {entry.metaLabel}
                    </span>
                  </div>

                  {entry.status === 'completed' ? (
                    <span className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary shrink-0">
                      Đã nấu xong
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('recipe', { recipeId: entry.recipeId })}
                      className="inline-flex items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] shadow-sm hover:bg-light-primary-container transition-colors font-label text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Nấu ngay
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </LayoutShell>
  );
};
