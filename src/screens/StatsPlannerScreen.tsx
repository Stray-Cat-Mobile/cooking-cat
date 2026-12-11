import React, { useEffect, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { useApp } from '../context/AppContext';
import type { MealPlanEntry } from '../types';

type PeriodKey = 'week' | 'month' | 'all';

export const StatsPlannerScreen: React.FC = () => {
  const {
    navigate,
    recipes,
    stats,
    mealPlans,
    addMealPlan,
    updateMealPlan,
    deleteMealPlan,
    toggleMealPlanStatus,
    shoppingItems,
  } = useApp();

  const [period, setPeriod] = useState<PeriodKey>('week');
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState(recipes[0]?.id ?? '');
  const [whenInput, setWhenInput] = useState('Chủ nhật • Bữa tối');
  const [metaInput, setMetaInput] = useState('');
  const [submittingPlan, setSubmittingPlan] = useState(false);

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editWhen, setEditWhen] = useState('');
  const [editMeta, setEditMeta] = useState('');
  const [editDuration, setEditDuration] = useState<number>(15);

  useEffect(() => {
    if (!selectedRecipeId && recipes.length > 0) {
      setSelectedRecipeId(recipes[0].id);
    }
  }, [recipes, selectedRecipeId]);

  const currentPeriod = stats.periods[period];
  const maxBar = Math.max(1, ...currentPeriod.bars);
  const remainingShopCount = shoppingItems.filter((i) => !i.checked).length;

  const periodSubtitle = `${currentPeriod.dishes} món đã nấu · ${currentPeriod.minutes} phút đứng bếp`;
  const fastShareText =
    currentPeriod.dishes > 0
      ? `Chiếm ${currentPeriod.fastSharePercent}% tổng số`
      : 'Chưa có món nào';

  const completedMenusCount = Math.max(0, stats.savedMenusCount - stats.plannedMenusCount);

  const renderTrendBadge = () => {
    if (
      period === 'week' &&
      currentPeriod.prevPeriodDiffPercent !== undefined &&
      currentPeriod.prevPeriodDiffPercent !== null
    ) {
      const diff = currentPeriod.prevPeriodDiffPercent;
      const prefix = diff > 0 ? '+' : '';
      return (
        <span className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary tabular-nums">
          {prefix}
          {diff}% so tuần trước
        </span>
      );
    }

    if (period === 'month') {
      return (
        <span className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary tabular-nums">
          Chuỗi {stats.streakDays} ngày
        </span>
      );
    }

    return (
      <span className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary tabular-nums">
        Tổng {stats.totalCookedAll} món
      </span>
    );
  };

  const handleAddPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const rec = recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0];
    if (!rec || submittingPlan) return;
    setSubmittingPlan(true);
    try {
      const created = await addMealPlan(
        rec.title,
        whenInput.trim() || 'Cuối tuần • Dự kiến',
        rec.id,
        rec.durationMinutes,
        metaInput.trim() || `${rec.durationMinutes} phút • Dự kiến`
      );
      if (created) {
        setShowAddForm(false);
        setMetaInput('');
      }
    } finally {
      setSubmittingPlan(false);
    }
  };

  const startEditPlan = (entry: MealPlanEntry) => {
    setEditingPlanId(entry.id);
    setEditTitle(entry.title);
    setEditWhen(entry.whenLabel);
    setEditMeta(entry.metaLabel);
    setEditDuration(entry.durationMinutes);
  };

  const cancelEditPlan = () => {
    setEditingPlanId(null);
  };

  const handleSaveEditPlan = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    const updated = await updateMealPlan(id, {
      title: editTitle.trim(),
      whenLabel: editWhen.trim() || 'Dự kiến',
      metaLabel: editMeta.trim() || `${editDuration} phút`,
      durationMinutes: Number(editDuration) > 0 ? Number(editDuration) : 15,
    });
    if (updated) {
      setEditingPlanId(null);
    }
  };

  return (
    <LayoutShell headerVariant="main" title="Bếp Mèo Sakura" subtitle="Thực đơn & thống kê">
      <main className="px-4 py-2 flex flex-col gap-6">
        {/* Page Title & Period Filter Chips */}
        <section aria-label="Bộ lọc thời gian" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h1 className="font-display font-extrabold text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface">
              Thống kê bếp núc
            </h1>

            {/* Quick Hub Navigation Links */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('shopping')}
                className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 min-h-[38px] font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                  shopping_basket
                </span>
                <span className="tabular-nums">Đi chợ ({remainingShopCount})</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('journal')}
                className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 min-h-[38px] font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                  auto_stories
                </span>
                <span>Nhật ký</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="inline-flex items-center gap-1.5 rounded-full bg-sakura-petal px-3.5 py-2 min-h-[38px] font-label text-xs font-semibold text-light-primary whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">workspace_premium</span>
                <span>Huy hiệu</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'week', label: 'Tuần này' },
                { id: 'month', label: stats.currentMonthLabel },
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

        <div className="flex flex-col gap-5">
          {/* Chart & Breakdown */}
          <div className="flex flex-col gap-4">
            <section
              aria-label="Biểu đồ nhịp vào bếp"
              className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-3xl p-5 shadow-sm flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                    Nhịp vào bếp
                  </h2>
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {periodSubtitle}
                  </p>
                </div>
                {renderTrendBadge()}
              </div>

              {/* Dynamic Bar Chart */}
              <div
                className="grid items-end gap-1.5 pt-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, currentPeriod.bars.length)}, minmax(0, 1fr))`,
                }}
              >
                {currentPeriod.bars.map((val, idx) => {
                  const heightPx = val === 0 ? 12 : Math.max(24, Math.round((val / maxBar) * 92));
                  const isToday = period === 'week' && idx === stats.todayBarIndex;
                  const label = currentPeriod.barLabels[idx] ?? `${idx + 1}`;
                  return (
                    <div
                      key={`${period}-${label}-${idx}`}
                      className="flex flex-col items-center gap-1.5 min-w-0"
                    >
                      <span className="font-label text-[11px] leading-none font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {val}
                      </span>
                      <div className="w-full h-24 flex items-end justify-center">
                        <div
                          className={`w-full max-w-[26px] rounded-lg transition-all ${
                            val > 0
                              ? 'bg-light-primary dark:bg-dark-primary'
                              : 'bg-light-surface-container dark:bg-dark-surface-container'
                          }`}
                          style={{ height: `${heightPx}px` }}
                        />
                      </div>
                      <span
                        className={`font-label text-[11px] leading-tight whitespace-nowrap font-semibold ${
                          isToday
                            ? 'text-light-primary dark:text-dark-primary font-bold'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {label}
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
                  Món nhanh ≤ 15p
                </span>
                <span className="font-headline font-bold text-[22px] leading-7 text-light-primary dark:text-dark-primary tabular-nums">
                  {currentPeriod.fastDishes} món
                </span>
                <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {fastShareText}
                </span>
              </article>

              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Thực đơn tuần
                </span>
                <span className="font-headline font-bold text-[22px] leading-7 text-light-secondary dark:text-dark-secondary tabular-nums">
                  {stats.savedMenusCount} thực đơn
                </span>
                <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {stats.plannedMenusCount} dự kiến · {completedMenusCount} đã xong
                </span>
              </article>
            </section>
          </div>

          {/* Weekly Menu Log */}
          <section
            aria-label="Thực đơn đã nấu và dự kiến"
            className="flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 className="font-headline font-bold text-lg leading-snug text-light-on-surface dark:text-dark-on-surface">
                  Lịch thực đơn tuần này
                </h2>
                <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                  ({Math.min(stats.periods.week.dishes, stats.weeklyGoalTarget)}/{stats.weeklyGoalTarget} mục tiêu)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center justify-center whitespace-nowrap shrink-0 min-h-[38px] font-label text-xs font-semibold text-light-primary dark:text-dark-primary px-3.5 py-2 rounded-full hover:bg-light-surface-container-low transition-colors"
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
                    {recipes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.durationMinutes} phút)
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

                  <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Ghi chú thêm (tùy chọn)
                    <input
                      type="text"
                      value={metaInput}
                      onChange={(e) => setMetaInput(e.target.value)}
                      placeholder="Vd: Ăn kèm salad"
                      className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submittingPlan || recipes.length === 0}
                  className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary py-2.5 px-4 min-h-[44px] font-label text-xs font-semibold shadow-sm disabled:opacity-50"
                >
                  {submittingPlan ? 'Đang lưu...' : 'Lưu vào lịch tuần'}
                </button>
              </form>
            )}

            <div className="flex flex-col gap-3">
              {mealPlans.length === 0 ? (
                <div className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 text-center shadow-sm">
                  <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Chưa có thực đơn nào trong tuần. Nhấn &ldquo;+ Thêm món&rdquo; để lên lịch nấu nhé!
                  </p>
                </div>
              ) : (
                mealPlans.map((entry) => {
                  const isEditing = editingPlanId === entry.id;
                  const isCompleted = entry.status === 'completed';

                  if (isEditing) {
                    return (
                      <form
                        key={entry.id}
                        onSubmit={(e) => handleSaveEditPlan(e, entry.id)}
                        className="rounded-2xl p-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-sm border border-light-primary/30 flex flex-col gap-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="flex flex-col gap-1 text-xs font-label font-semibold">
                            Tên món
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                              required
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-xs font-label font-semibold">
                            Thời điểm
                            <input
                              type="text"
                              value={editWhen}
                              onChange={(e) => setEditWhen(e.target.value)}
                              className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="flex flex-col gap-1 text-xs font-label font-semibold">
                            Mô tả ngắn
                            <input
                              type="text"
                              value={editMeta}
                              onChange={(e) => setEditMeta(e.target.value)}
                              className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-xs font-label font-semibold">
                            Thời gian (phút)
                            <input
                              type="number"
                              min={1}
                              max={240}
                              value={editDuration}
                              onChange={(e) => setEditDuration(Number(e.target.value) || 15)}
                              className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm tabular-nums"
                            />
                          </label>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEditPlan}
                            className="rounded-full px-4 py-2 min-h-[40px] font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] font-label text-xs font-semibold shadow-sm"
                          >
                            Lưu thay đổi
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={entry.id}
                      className={`rounded-2xl p-4 flex flex-col gap-3 ${
                        isCompleted
                          ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-sm'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => void toggleMealPlanStatus(entry.id)}
                          aria-label={
                            isCompleted
                              ? `Đánh dấu ${entry.title} là dự kiến`
                              : `Đánh dấu ${entry.title} đã nấu xong`
                          }
                          title={isCompleted ? 'Chuyển về dự kiến' : 'Đánh dấu đã nấu xong'}
                          className="inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high shrink-0 transition-colors"
                        >
                          <span
                            className={`material-symbols-outlined text-[22px] ${
                              isCompleted
                                ? 'text-light-tertiary dark:text-dark-tertiary material-symbols-filled'
                                : 'text-light-outline dark:text-dark-outline'
                            }`}
                          >
                            check_circle
                          </span>
                        </button>

                        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                          <span
                            className={`font-label text-[11px] font-semibold ${
                              isCompleted
                                ? 'text-light-primary dark:text-dark-primary'
                                : 'text-light-secondary dark:text-dark-secondary'
                            }`}
                          >
                            {entry.whenLabel}
                          </span>
                          <h3
                            className={`font-title font-bold text-base leading-snug text-pretty ${
                              isCompleted
                                ? 'line-through text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {entry.title}
                          </h3>
                          <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums text-pretty">
                            {entry.metaLabel}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-surface-container/80 dark:border-dark-surface-container-high/60">
                        <div>
                          {isCompleted ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high px-3 py-1.5 font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary whitespace-nowrap">
                              <span className="material-symbols-outlined text-[15px] material-symbols-filled">
                                check_circle
                              </span>
                              <span>Đã nấu xong</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigate('recipe', { recipeId: entry.recipeId })}
                              className="inline-flex items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] shadow-sm hover:bg-light-primary-container transition-colors font-label text-xs font-semibold whitespace-nowrap"
                            >
                              Nấu ngay
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditPlan(entry)}
                            aria-label={`Chỉnh sửa ${entry.title}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteMealPlan(entry.id)}
                            aria-label={`Xóa ${entry.title}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/40 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </main>
    </LayoutShell>
  );
};
