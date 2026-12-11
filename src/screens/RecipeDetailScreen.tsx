import React, { useEffect, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';
import { playKitchenChime } from '../utils/audio';

function formatTimer(sec: number) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function formatScaledAmount(amount: number, multiplier: number) {
  const raw = amount * multiplier;
  if (Math.abs(raw - Math.round(raw)) < 0.01) return String(Math.round(raw));
  return raw.toFixed(1).replace(/\.0$/, '');
}

export const RecipeDetailScreen: React.FC = () => {
  const {
    recipes,
    activeRecipe,
    navigate,
    favorites,
    toggleFavorite,
    selectedIngredients,
    shoppingItems,
    cookCounts,
    settings,
    logCookedRecipe,
    addMissingIngredientsToShopping,
  } = useApp();

  const recipe = recipes.find((r) => r.id === activeRecipe.id) ?? activeRecipe;

  const [servings, setServings] = useState<number>(settings.defaultServings);
  const [checkedIngs, setCheckedIngs] = useState<Record<number, boolean>>({});
  const [completedDone, setCompletedDone] = useState(false);
  const [isLoggingCook, setIsLoggingCook] = useState(false);

  // Per-step inline countdown timers
  const [timers, setTimers] = useState<
    Record<number, { remaining: number; running: boolean; finished: boolean }>
  >({});

  useEffect(() => {
    setServings(settings.defaultServings);
  }, [settings.defaultServings, recipe.id]);

  useEffect(() => {
    setCheckedIngs({});
    setCompletedDone(false);
    const initial: Record<number, { remaining: number; running: boolean; finished: boolean }> = {};
    recipe.steps.forEach((step, idx) => {
      initial[idx] = { remaining: step.seconds, running: false, finished: false };
    });
    setTimers(initial);
  }, [recipe]);

  useEffect(() => {
    const anyRunning = Object.values(timers).some((t) => t.running);
    if (!anyRunning) return;

    const id = window.setInterval(() => {
      setTimers((prev) => {
        const next = { ...prev };
        let playChime = false;
        Object.keys(next).forEach((k) => {
          const idx = Number(k);
          const item = next[idx];
          if (item && item.running) {
            if (item.remaining <= 1) {
              next[idx] = {
                remaining: recipe.steps[idx]?.seconds ?? 120,
                running: false,
                finished: true,
              };
              playChime = true;
            } else {
              next[idx] = { ...item, remaining: item.remaining - 1 };
            }
          }
        });
        if (playChime && settings.timerSound) {
          playKitchenChime();
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [timers, recipe, settings.timerSound]);

  const isFav = favorites.includes(recipe.id);
  const readyCount = Object.values(checkedIngs).filter(Boolean).length;
  const matchedMainCount = recipe.requiredIngredients.filter((id) =>
    selectedIngredients.includes(id)
  ).length;
  const totalMainCount = recipe.requiredIngredients.length;
  const missingMainIngs = recipe.ingredients.filter(
    (ing) => ing.fridgeKey && !selectedIngredients.includes(ing.fridgeKey)
  );
  const allMissingInShopping =
    missingMainIngs.length > 0 &&
    missingMainIngs.every((ing) =>
      shoppingItems.some((item) => !item.checked && item.fridgeKey === ing.fridgeKey)
    );
  const cookCount = cookCounts[recipe.id] ?? recipe.defaultCookCount;

  const toggleStepTimer = (idx: number) => {
    setTimers((prev) => {
      const current = prev[idx] ?? {
        remaining: recipe.steps[idx]?.seconds ?? 120,
        running: false,
        finished: false,
      };
      return {
        ...prev,
        [idx]: {
          ...current,
          running: !current.running,
          finished: false,
        },
      };
    });
  };

  const handleComplete = async () => {
    if (completedDone || isLoggingCook) return;
    setIsLoggingCook(true);
    try {
      await logCookedRecipe(recipe.id);
      setCompletedDone(true);
    } finally {
      setIsLoggingCook(false);
    }
  };

  return (
    <LayoutShell
      headerVariant="contextual"
      title="Chi tiết công thức"
      subtitle=""
      rightSlot={
        <button
          type="button"
          onClick={() => void toggleFavorite(recipe.id)}
          aria-label="Lưu món yêu thích"
          aria-pressed={isFav}
          className={`shrink-0 inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-sm hover:bg-light-surface-container active:scale-95 transition-transform ${
            isFav
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface dark:text-dark-on-surface'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[20px] ${
              isFav ? 'material-symbols-filled' : ''
            }`}
          >
            favorite
          </span>
        </button>
      }
    >
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Hero, Metadata, Cat Tip & Ingredients */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <section aria-label="Thông tin món ăn" className="flex flex-col gap-4">
              <div className="relative rounded-3xl overflow-hidden shadow-sm">
                <SafeImage
                  src={recipe.image}
                  alt={recipe.title}
                  className="w-full h-56 lg:h-64 object-cover"
                />
                <span className="absolute top-3 left-3 font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary bg-light-surface-container-lowest/95 dark:bg-dark-surface-container/95 px-3 py-1 rounded-full shadow-sm tabular-nums">
                  {matchedMainCount === totalMainCount
                    ? `Đủ ${matchedMainCount}/${totalMainCount} nguyên liệu`
                    : `Có ${matchedMainCount}/${totalMainCount} nguyên liệu`}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <h1 className="font-display font-extrabold text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface text-balance">
                  {recipe.title}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs font-label font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>{recipe.durationMinutes} phút</span>
                  <span aria-hidden="true">·</span>
                  <span>{recipe.steps.length} bước</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-light-tertiary dark:text-dark-tertiary">
                    {recipe.difficulty}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Đã nấu {cookCount} lần</span>
                </div>
              </div>
            </section>

            {/* Cat Chef Tip */}
            <section
              aria-label="Mẹo từ Mèo Đầu Bếp"
              className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-2xl p-4 flex items-center gap-3.5"
            >
              <SafeImage
                src={CAT_CHEF_IMAGE}
                alt="Mèo đầu bếp Sakura"
                fallbackIcon="pets"
                className="w-11 h-11 rounded-full object-cover shrink-0 border border-light-surface-container-lowest dark:border-dark-surface-container-high"
              />
              <p className="font-body text-xs leading-[18px] text-light-on-surface dark:text-dark-on-surface text-pretty">
                <span className="font-label font-semibold text-light-primary dark:text-dark-primary">
                  Mẹo của Mèo:{' '}
                </span>
                {recipe.catTip}
              </p>
            </section>

            {/* Ingredients Checklist */}
            <section aria-label="Nguyên liệu cần chuẩn bị" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                  Nguyên liệu ({servings} người)
                </h2>
                <div className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container rounded-full p-1">
                  {[1, 2, 4].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setServings(num)}
                      className={`px-2.5 py-1 rounded-full font-label text-xs font-semibold tabular-nums transition-colors ${
                        servings === num
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {num}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {readyCount}/{recipe.ingredients.length} đã sẵn sàng
                  </span>
                  {missingMainIngs.length === 0 ? (
                    <span className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary">
                      Đủ nguyên liệu chính
                    </span>
                  ) : allMissingInShopping ? (
                    <button
                      type="button"
                      onClick={() => navigate('shopping')}
                      className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary hover:underline"
                    >
                      Đã có trong giỏ đi chợ
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addMissingIngredientsToShopping(recipe)}
                      className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline"
                    >
                      + Thêm {missingMainIngs.length} đồ thiếu đi chợ
                    </button>
                  )}
                </div>

                {recipe.ingredients.map((ing, idx) => {
                  const checked = Boolean(checkedIngs[idx]);
                  return (
                    <button
                      key={ing.name}
                      type="button"
                      aria-pressed={checked}
                      onClick={() =>
                        setCheckedIngs((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className={`flex items-center justify-between gap-3 w-full text-left py-2.5 min-h-[44px] ${
                        idx > 0
                          ? 'border-t border-light-surface-container dark:border-dark-surface-container'
                          : ''
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`material-symbols-outlined text-[20px] shrink-0 ${
                            checked
                              ? 'text-light-tertiary dark:text-dark-tertiary material-symbols-filled'
                              : 'text-light-outline dark:text-dark-outline'
                          }`}
                        >
                          check_circle
                        </span>
                        <span
                          className={`font-body text-sm ${
                            checked
                              ? 'line-through text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              : 'text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {ing.name}
                        </span>
                      </span>
                      <span className="font-mono text-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                        {formatScaledAmount(ing.amount, servings)} {ing.unit}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column: 3 Simple Steps + Cooking Mode / Completion CTAs */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <section aria-label="Cách làm từng bước" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                  Cách làm {recipe.steps.length} bước đơn giản
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('cooking', { recipeId: recipe.id, stepIndex: 0 })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-sakura-petal text-light-primary px-3.5 py-2 min-h-[40px] font-label text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">play_circle</span>
                  <span>Nấu từng bước</span>
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {recipe.steps.map((step, idx) => {
                  const t = timers[idx] ?? {
                    remaining: step.seconds,
                    running: false,
                    finished: false,
                  };
                  return (
                    <article
                      key={step.shortTitle}
                      className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-2.5"
                    >
                      <header className="flex items-center justify-between gap-3">
                        <h3 className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface min-w-0 flex-1">
                          Bước {idx + 1}: {step.shortTitle}
                        </h3>
                        <button
                          type="button"
                          onClick={() => toggleStepTimer(idx)}
                          className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 min-h-[40px] font-label text-xs font-semibold tabular-nums whitespace-nowrap transition-colors ${
                            t.finished
                              ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                              : t.running
                                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                                : 'bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            timer
                          </span>
                          <span>
                            {t.finished
                              ? 'Xong rồi!'
                              : t.running
                                ? formatTimer(t.remaining)
                                : `Hẹn ${formatTimer(t.remaining)}`}
                          </span>
                        </button>
                      </header>
                      <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                        {step.desc}
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Primary & Completion CTAs */}
            <section aria-label="Hoàn thành món ăn" className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => navigate('cooking', { recipeId: recipe.id, stepIndex: 0 })}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary px-5 py-3.5 min-h-[48px] hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high active:scale-[0.98] transition-transform font-label text-sm font-semibold"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    record_voice_over
                  </span>
                  <span>Chế độ nấu từng bước</span>
                </button>

                <button
                  type="button"
                  disabled={completedDone || isLoggingCook}
                  onClick={() => void handleComplete()}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 min-h-[48px] shadow-sm active:scale-[0.98] transition-all font-label text-sm font-semibold disabled:opacity-90 ${
                    completedDone
                      ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                      : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    task_alt
                  </span>
                  <span>
                    {isLoggingCook
                      ? 'Đang lưu...'
                      : completedDone
                        ? 'Đã lưu vào nhật ký!'
                        : 'Đã nấu xong món này!'}
                  </span>
                </button>
              </div>

              {completedDone && (
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <p className="font-body text-xs text-light-tertiary dark:text-dark-tertiary text-center text-pretty">
                    Tuyệt vời! Mèo đã ghi nhận +1 món vào nhật ký và thống kê tháng này của bạn.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('journal')}
                    className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Xem nhật ký
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </LayoutShell>
  );
};
