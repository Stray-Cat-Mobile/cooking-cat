import React, { useEffect, useMemo, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';

export const ProfileBadgesScreen: React.FC = () => {
  const {
    settings,
    updateSettings,
    recipes,
    stats,
    showToast,
    navigate,
  } = useApp();

  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(settings.userName);
  const [draftTitle, setDraftTitle] = useState(settings.userTitle);
  const [draftBio, setDraftBio] = useState(settings.userBio);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!editingProfile) {
      setDraftName(settings.userName);
      setDraftTitle(settings.userTitle);
      setDraftBio(settings.userBio);
    }
  }, [settings.userName, settings.userTitle, settings.userBio, editingProfile]);

  const weekMealsCount = stats.periods.week.dishes;
  const weeklyGoalTarget = Math.max(1, stats.weeklyGoalTarget);
  const weeklyGoalPct = Math.min(100, Math.round((weekMealsCount / weeklyGoalTarget) * 100));

  const badges = useMemo(() => {
    const eggDishesCount = recipes
      .filter((r) => r.categories.includes('trung') || r.requiredIngredients.includes('trung'))
      .reduce((sum, r) => sum + (stats.cookCounts[r.id] ?? 0), 0);

    const hasFastDishCooked =
      stats.periods.all.fastDishes >= 1 ||
      recipes.some((r) => r.durationMinutes <= 15 && (stats.cookCounts[r.id] ?? 0) >= 1);

    return [
      {
        id: 'b-1',
        title: 'Mèo Chăm Chỉ',
        desc: 'Vào bếp 3 ngày liên tiếp',
        icon: 'pets',
        unlocked: stats.streakDays >= 3,
        bg: 'bg-sakura-petal',
        fg: 'text-light-primary',
      },
      {
        id: 'b-2',
        title: 'Vua Món Trứng',
        desc: 'Hoàn thành 5 món trứng',
        icon: 'egg_alt',
        unlocked: eggDishesCount >= 5,
        bg: 'bg-light-surface-container dark:bg-dark-surface-container',
        fg: 'text-warm-honey',
      },
      {
        id: 'b-3',
        title: 'Nấu Siêu Tốc',
        desc: 'Xong món dưới 15 phút',
        icon: 'bolt',
        unlocked: hasFastDishCooked,
        bg: 'bg-light-surface-container-low dark:bg-dark-surface-container-high',
        fg: 'text-light-tertiary dark:text-dark-tertiary',
      },
      {
        id: 'b-4',
        title: 'Mèo Thực Đơn',
        desc: 'Lưu 5 thực đơn trọn bữa',
        icon: 'restaurant_menu',
        unlocked: stats.savedMenusCount >= 5,
        bg: 'bg-sakura-petal',
        fg: 'text-light-primary',
      },
    ];
  }, [recipes, stats]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const topDishes = useMemo(() => {
    return [...recipes]
      .map((r) => ({
        recipe: r,
        count: stats.cookCounts[r.id] ?? 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [recipes, stats.cookCounts]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = draftName.trim();
    if (!trimmedName || savingProfile) return;
    setSavingProfile(true);
    try {
      const updated = await updateSettings({
        userName: trimmedName,
        userTitle: draftTitle.trim() || settings.userTitle,
        userBio: draftBio.trim() || settings.userBio,
      });
      if (updated) {
        setEditingProfile(false);
        showToast('Đã cập nhật hồ sơ đầu bếp!');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <LayoutShell
      headerVariant="main"
      title="Bếp Mèo Sakura"
      subtitle="Hồ sơ & thành tích"
    >
      <main className="px-4 py-2 flex flex-col gap-6">
        <div className="flex flex-col gap-6">
          {/* Profile Summary Card */}
          <section
            aria-label="Thông tin cá nhân"
            className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 sm:p-5 flex flex-col gap-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <SafeImage
                  src={CAT_CHEF_IMAGE}
                  alt="Ảnh đại diện Mèo Đầu Bếp"
                  fallbackIcon="pets"
                  className="w-16 h-16 rounded-full object-cover shrink-0 border-2 border-light-surface-container-lowest dark:border-dark-surface-container-high shadow-sm"
                />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display font-bold text-[22px] leading-7 text-light-on-surface dark:text-dark-on-surface">
                      {settings.userName}
                    </h1>
                    <span className="font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary">
                      · {settings.userTitle}
                    </span>
                  </div>
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                    {settings.userBio}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingProfile((v) => !v)}
                  aria-label="Chỉnh sửa hồ sơ"
                  aria-expanded={editingProfile}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm hover:bg-light-surface-container"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {editingProfile ? 'close' : 'edit'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  aria-label="Mở cài đặt bếp"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container"
                >
                  <span className="material-symbols-outlined text-[20px]">settings</span>
                </button>
              </div>
            </div>

            {editingProfile && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3.5 flex flex-col gap-3 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
              >
                <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Tên đầu bếp
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Nhập tên của bạn"
                    required
                    className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Danh hiệu
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Vd: Mèo Tập Sự"
                    className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Giới thiệu ngắn
                  <textarea
                    rows={2}
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    placeholder="Sở thích hoặc mục tiêu nấu ăn..."
                    className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="rounded-full px-3.5 py-2 min-h-[40px] font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] font-label text-xs font-semibold shadow-sm disabled:opacity-50"
                  >
                    {savingProfile ? 'Đang lưu...' : 'Lưu hồ sơ'}
                  </button>
                </div>
              </form>
            )}

            {/* 3 Glanceable Cooking Metrics */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col items-center text-center gap-0.5">
                <span className="font-headline font-bold text-lg text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                  {stats.totalCookedMonth}
                </span>
                <span className="font-label text-[11px] leading-tight font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Món đã nấu
                </span>
              </div>
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col items-center text-center gap-0.5">
                <span className="font-headline font-bold text-lg text-light-secondary dark:text-dark-secondary tabular-nums whitespace-nowrap">
                  {stats.savedMenusCount}
                </span>
                <span className="font-label text-[11px] leading-tight font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Thực đơn
                </span>
              </div>
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col items-center text-center gap-0.5">
                <span className="font-headline font-bold text-lg text-light-tertiary dark:text-dark-tertiary tabular-nums whitespace-nowrap">
                  {stats.streakDays} ngày
                </span>
                <span className="font-label text-[11px] leading-tight font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Chuỗi bếp
                </span>
              </div>
            </div>

            {/* Weekly Goal Progress */}
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Mục tiêu tuần này
                </span>
                <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                  {weekMealsCount}/{weeklyGoalTarget} bữa
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden">
                <div
                  className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                  style={{ width: `${weeklyGoalPct}%` }}
                />
              </div>
            </div>

            {/* Quick Navigation Rows */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('journal')}
                className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container p-3 min-h-[44px] flex items-center gap-2 text-left hover:bg-light-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                  auto_stories
                </span>
                <span className="font-label text-xs font-semibold">Nhật ký ăn</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('shopping')}
                className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container p-3 min-h-[44px] flex items-center gap-2 text-left hover:bg-light-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                  shopping_basket
                </span>
                <span className="font-label text-xs font-semibold">Đi chợ</span>
              </button>
            </div>
          </section>

          {/* Badges + Most Cooked */}
          <div className="flex flex-col gap-6">
            {/* Cat Badges Collection */}
            <section aria-label="Bộ sưu tập huy hiệu mèo" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                  Huy hiệu mèo đã mở
                </h2>
                <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap shrink-0">
                  {unlockedCount}/{badges.length} huy hiệu
                </span>
              </div>

              <div className="grid grid-cols-2 items-stretch gap-3">
                {badges.map((badge) => (
                  <article
                    key={badge.id}
                    className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col items-center text-center gap-2.5"
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center ${
                        badge.unlocked
                          ? `${badge.bg} ${badge.fg}`
                          : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[24px] ${
                          badge.unlocked ? 'material-symbols-filled' : ''
                        }`}
                      >
                        {badge.unlocked ? badge.icon : 'lock'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <h3
                        className={`font-title font-bold text-base ${
                          badge.unlocked
                            ? 'text-light-on-surface dark:text-dark-on-surface'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {badge.title}
                      </h3>
                      <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                        {badge.desc}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Recently Cooked Dishes */}
            <section aria-label="Món đã nấu gần đây" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                  Món nấu nhiều nhất
                </h2>
                <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0">
                  {stats.currentMonthLabel}
                </span>
              </div>

              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col">
                {topDishes.map(({ recipe, count }, idx) => (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => navigate('recipe', { recipeId: recipe.id })}
                    className={`flex items-center gap-3.5 py-2.5 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container rounded-xl px-2 transition-colors ${
                      idx > 0
                        ? 'border-t border-light-surface-container dark:border-dark-surface-container'
                        : ''
                    }`}
                  >
                    <SafeImage
                      src={recipe.image}
                      alt={recipe.title}
                      className="w-12 h-12 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex flex-col flex-1 min-w-0">
                      <span className="font-title font-bold text-base leading-snug text-pretty text-light-on-surface dark:text-dark-on-surface">
                        {recipe.title}
                      </span>
                      <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {recipe.durationMinutes} phút · {recipe.difficulty}
                      </span>
                    </div>
                    <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums shrink-0">
                      {count} lần
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
    </LayoutShell>
  );
};
