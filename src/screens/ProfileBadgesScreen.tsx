import React, { useMemo } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE, RECIPES } from '../data/kitchenData';

export const ProfileBadgesScreen: React.FC = () => {
  const {
    settings,
    totalCookedMonth,
    savedMenusCount,
    streakDays,
    cookCounts,
    weeklyBarCounts,
    navigate,
  } = useApp();

  const weekMealsCount = weeklyBarCounts.reduce((a, b) => a + b, 0);
  const weeklyGoalPct = Math.min(100, Math.round((weekMealsCount / 5) * 100));

  const badges = useMemo(
    () => [
      {
        id: 'b-1',
        title: 'Mèo Chăm Chỉ',
        desc: 'Vào bếp 3 ngày liên tiếp',
        icon: 'pets',
        unlocked: streakDays >= 3,
        bg: 'bg-sakura-petal',
        fg: 'text-light-primary',
      },
      {
        id: 'b-2',
        title: 'Vua Món Trứng',
        desc: 'Hoàn thành 5 món trứng',
        icon: 'egg_alt',
        unlocked:
          (cookCounts.tamagoyaki ?? 0) +
            (cookCounts['tomato-egg'] ?? 0) +
            (cookCounts['fried-rice'] ?? 0) >=
          5,
        bg: 'bg-light-surface-container dark:bg-dark-surface-container',
        fg: 'text-warm-honey',
      },
      {
        id: 'b-3',
        title: 'Nấu Siêu Tốc',
        desc: 'Xong món dưới 15 phút',
        icon: 'bolt',
        unlocked: totalCookedMonth >= 1,
        bg: 'bg-light-surface-container-low dark:bg-dark-surface-container-high',
        fg: 'text-light-tertiary dark:text-dark-tertiary',
      },
      {
        id: 'b-4',
        title: 'Mèo Thực Đơn',
        desc: 'Lưu 5 thực đơn trọn bữa',
        icon: 'restaurant_menu',
        unlocked: savedMenusCount >= 5,
        bg: 'bg-sakura-petal',
        fg: 'text-light-primary',
      },
    ],
    [streakDays, cookCounts, totalCookedMonth, savedMenusCount]
  );

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const topDishes = useMemo(() => {
    return [...RECIPES]
      .map((r) => ({
        recipe: r,
        count: cookCounts[r.id] ?? r.defaultCookCount,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [cookCounts]);

  return (
    <LayoutShell
      headerVariant="main"
      title="Bếp Mèo Sakura"
      subtitle="Hồ sơ & thành tích"
    >
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Profile Summary Card */}
          <section
            aria-label="Thông tin cá nhân"
            className="lg:col-span-5 bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 sm:p-5 flex flex-col gap-4 shadow-sm"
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

              <button
                type="button"
                onClick={() => navigate('settings')}
                aria-label="Mở cài đặt bếp"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]">settings</span>
              </button>
            </div>

            {/* 3 Glanceable Cooking Metrics */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col items-center text-center gap-0.5">
                <span className="font-headline font-bold text-lg text-light-primary dark:text-dark-primary tabular-nums">
                  {totalCookedMonth}
                </span>
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Món đã nấu
                </span>
              </div>
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col items-center text-center gap-0.5">
                <span className="font-headline font-bold text-lg text-light-secondary dark:text-dark-secondary tabular-nums">
                  {savedMenusCount}
                </span>
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Thực đơn
                </span>
              </div>
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col items-center text-center gap-0.5">
                <span className="font-headline font-bold text-lg text-light-tertiary dark:text-dark-tertiary tabular-nums">
                  {streakDays} ngày
                </span>
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
                  {Math.min(weekMealsCount, 5)}/5 bữa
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
                className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container p-3 flex items-center gap-2 text-left hover:bg-light-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                  auto_stories
                </span>
                <span className="font-label text-xs font-semibold">Nhật ký ăn</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('shopping')}
                className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container p-3 flex items-center gap-2 text-left hover:bg-light-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                  shopping_basket
                </span>
                <span className="font-label text-xs font-semibold">Đi chợ</span>
              </button>
            </div>
          </section>

          {/* Right Column: Badges + Most Cooked */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Cat Badges Collection */}
            <section aria-label="Bộ sưu tập huy hiệu mèo" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                  Huy hiệu mèo đã mở
                </h2>
                <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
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
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                  Món nấu nhiều nhất
                </h2>
                <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tháng 12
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
                      <span className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface truncate">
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
