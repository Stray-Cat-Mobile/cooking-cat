import React, { useMemo, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';

export const HomeScreen: React.FC = () => {
  const {
    navigate,
    recipes,
    fridgeOptions,
    selectedIngredients,
    addFridgeIngredient,
    toggleFridgeIngredient,
    deleteFridgeIngredient,
    cookCounts,
    totalCookedMonth,
    streakDays,
    mealPlans,
    saveSuggestedMenu,
  } = useApp();

  const [newIngredient, setNewIngredient] = useState('');
  const [isAddingIngredient, setIsAddingIngredient] = useState(false);
  const [isSavingMenu, setIsSavingMenu] = useState(false);

  const sortedRecipes = useMemo(() => {
    const activeSet = new Set(selectedIngredients);
    return [...recipes]
      .map((recipe) => {
        const matched = recipe.requiredIngredients.filter((req) => activeSet.has(req)).length;
        const total = recipe.requiredIngredients.length;
        const ratio = total > 0 ? matched / total : 0;
        return { recipe, matched, total, ratio };
      })
      .sort((a, b) => b.ratio - a.ratio || a.recipe.durationMinutes - b.recipe.durationMinutes);
  }, [recipes, selectedIngredients]);

  const suggestedMenu = useMemo(() => {
    if (recipes.length === 0) return null;
    const primary =
      recipes.find((r) => r.id === 'fried-rice') ?? sortedRecipes[0]?.recipe ?? recipes[0];
    const secondary =
      recipes.find((r) => r.id === 'tomato-egg' && r.id !== primary.id) ??
      sortedRecipes.find((item) => item.recipe.id !== primary.id)?.recipe;

    const title = secondary ? `${primary.title} & ${secondary.title}` : primary.title;
    const durationMinutes = primary.durationMinutes + (secondary?.durationMinutes ?? 0);
    return {
      recipeId: primary.id,
      title,
      durationMinutes,
    };
  }, [recipes, sortedRecipes]);

  const isSuggestedSaved = useMemo(() => {
    if (!suggestedMenu) return false;
    return mealPlans.some(
      (plan) =>
        plan.status === 'planned' &&
        plan.recipeId === suggestedMenu.recipeId &&
        plan.whenLabel === 'Cuối tuần • Dự kiến'
    );
  }, [mealPlans, suggestedMenu]);

  const handleAddIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newIngredient.trim();
    if (!trimmed || isAddingIngredient) return;
    setIsAddingIngredient(true);
    try {
      const created = await addFridgeIngredient(trimmed, true);
      if (created) {
        setNewIngredient('');
      }
    } finally {
      setIsAddingIngredient(false);
    }
  };

  const handleSaveSuggestedMenu = async () => {
    if (!suggestedMenu || isSuggestedSaved || isSavingMenu) return;
    setIsSavingMenu(true);
    try {
      await saveSuggestedMenu(
        suggestedMenu.title,
        suggestedMenu.recipeId,
        suggestedMenu.durationMinutes
      );
    } finally {
      setIsSavingMenu(false);
    }
  };

  const renderSuggestedMenuCard = (className: string) => {
    if (!suggestedMenu) return null;
    return (
      <div className={className}>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <span className="font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary">
            Thực đơn trọn bữa
          </span>
          <h3 className="font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface truncate">
            {suggestedMenu.title}
          </h3>
          <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Trọn mâm cơm trong {suggestedMenu.durationMinutes} phút
          </p>
        </div>
        {isSuggestedSaved ? (
          <button
            type="button"
            onClick={() => navigate('stats')}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container px-4 py-2.5 min-h-[40px] shadow-sm hover:opacity-90 active:scale-95 transition-transform font-label text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              check_circle
            </span>
            <span>Đã lưu tuần này</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isSavingMenu}
            onClick={() => void handleSaveSuggestedMenu()}
            className="inline-flex items-center justify-center rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary px-4 py-2.5 min-h-[40px] shadow-sm hover:bg-light-surface-container-low active:scale-95 transition-transform font-label text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isSavingMenu ? 'Đang lưu...' : 'Lưu thực đơn'}
          </button>
        )}
      </div>
    );
  };

  return (
    <LayoutShell headerVariant="main" title="Bếp Mèo Sakura" subtitle="Nấu ăn thật nhẹ nhàng">
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6">
        {/* Top Row on Desktop: Greeting + Stats + Fridge Picker */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Cat Chef Greeting & Quick Cooking Stats */}
          <section
            aria-label="Lời chào từ Mèo Đầu Bếp"
            className="lg:col-span-5 bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-sm"
          >
            <div className="flex items-center gap-4">
              <SafeImage
                src={CAT_CHEF_IMAGE}
                alt="Chú mèo đầu bếp đội mũ hoa anh đào"
                fallbackIcon="pets"
                className="w-16 h-16 rounded-full object-cover shrink-0 border-2 border-light-surface-container-lowest dark:border-dark-surface-container-high shadow-sm"
              />
              <div className="flex flex-col gap-1 min-w-0">
                <h1 className="font-display font-bold text-[22px] leading-[28px] text-light-on-surface dark:text-dark-on-surface text-balance">
                  Hôm nay mình nấu gì nào?
                </h1>
                <p className="font-body text-xs leading-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Chọn nguyên liệu đang có sẵn, mèo gợi ý món dễ làm nhất nhé!
                </p>
              </div>
            </div>

            {/* Quick Stats Strip */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => navigate('journal')}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex items-center gap-2.5 text-left hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
              >
                <div className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0">
                  <span className="material-symbols-outlined text-[18px] material-symbols-filled">
                    restaurant
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface tabular-nums truncate">
                    {totalCookedMonth} món
                  </span>
                  <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    Đã nấu tháng này
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('stats')}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex items-center gap-2.5 text-left hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
              >
                <div className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-tertiary dark:text-dark-tertiary shrink-0">
                  <span className="material-symbols-outlined text-[18px] material-symbols-filled">
                    local_fire_department
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface tabular-nums truncate">
                    {streakDays} ngày
                  </span>
                  <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    Giữ nhịp vào bếp
                  </span>
                </div>
              </button>
            </div>
          </section>

          {/* Available Ingredients Picker */}
          <section
            aria-label="Nguyên liệu sẵn có"
            className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-4"
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                  Trong tủ lạnh đang có
                </h2>
                <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                  Đã chọn {selectedIngredients.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {fridgeOptions.map((item) => {
                  const selected = selectedIngredients.includes(item.id);
                  if (item.isCustom) {
                    return (
                      <div
                        key={item.id}
                        className={`inline-flex items-center rounded-full min-h-[40px] font-label text-xs font-semibold transition-colors whitespace-nowrap ${
                          selected
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => void toggleFridgeIngredient(item.id)}
                          className="inline-flex items-center gap-1.5 pl-4 pr-2 py-2 min-h-[40px]"
                        >
                          {selected && (
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              check
                            </span>
                          )}
                          <span>{item.label}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Xóa ${item.label} khỏi tủ lạnh`}
                          onClick={() => void deleteFridgeIngredient(item.id)}
                          className={`inline-flex items-center justify-center pr-3 pl-1 py-2 min-h-[40px] rounded-r-full transition-opacity hover:opacity-75 ${
                            selected
                              ? 'text-light-on-primary dark:text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => void toggleFridgeIngredient(item.id)}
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
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={(e) => void handleAddIngredient(e)} className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newIngredient}
                  onChange={(e) => setNewIngredient(e.target.value)}
                  placeholder="Thêm nguyên liệu bạn có (vd: Nấm hương)..."
                  aria-label="Thêm nguyên liệu tùy chỉnh vào tủ lạnh"
                  className="flex-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant px-4 py-2 min-h-[40px] font-body text-xs text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
                <button
                  type="submit"
                  disabled={isAddingIngredient || !newIngredient.trim()}
                  className="inline-flex items-center gap-1 rounded-full bg-sakura-petal text-light-primary px-4 py-2 min-h-[40px] font-label text-xs font-semibold hover:opacity-90 active:scale-95 transition-transform disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    add
                  </span>
                  <span>{isAddingIngredient ? 'Đang thêm...' : 'Thêm'}</span>
                </button>
              </form>
            </div>

            {/* Today's Simple Menu Suggestion (embedded neatly on desktop, below recipes on mobile too) */}
            {renderSuggestedMenuCard(
              'hidden lg:flex bg-light-surface-container dark:bg-dark-surface-container rounded-2xl p-4 items-center justify-between gap-4'
            )}
          </section>
        </div>

        {/* Suggested Easy Dishes */}
        <section aria-label="Món dễ nấu gợi ý" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
              Nấu ngay siêu đơn giản
            </h2>
            <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tối đa 3 bước
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedRecipes.map(({ recipe, matched, total }) => {
              const allReady = matched === total;
              const cookCount = cookCounts[recipe.id] ?? recipe.defaultCookCount;
              return (
                <article
                  key={recipe.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3 hover:shadow-md transition-shadow"
                >
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('recipe', { recipeId: recipe.id })}
                      className="flex items-start gap-3.5 text-left group"
                    >
                      <SafeImage
                        src={recipe.image}
                        alt={recipe.title}
                        className="w-24 h-24 rounded-2xl object-cover shrink-0"
                      />
                      <div className="flex flex-col gap-1 flex-1 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 font-label text-[11px] font-semibold tabular-nums ${
                            allReady
                              ? 'text-light-tertiary dark:text-dark-tertiary'
                              : 'text-light-secondary dark:text-dark-secondary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px] material-symbols-filled">
                            {allReady ? 'check_circle' : 'inventory_2'}
                          </span>
                          <span>
                            {allReady
                              ? `Đủ ${matched}/${total} nguyên liệu`
                              : `Có ${matched}/${total} nguyên liệu`}
                          </span>
                        </span>
                        <h3 className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors">
                          {recipe.title}
                        </h3>
                        <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {recipe.durationMinutes} phút · {recipe.steps.length} bước ·{' '}
                          {recipe.difficulty}
                        </p>
                      </div>
                    </button>

                    <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                      {recipe.shortDesc}
                    </p>
                  </div>

                  <footer className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      Đã nấu {cookCount} lần
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('recipe', { recipeId: recipe.id })}
                        className="inline-flex items-center justify-center rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface px-3.5 py-2 min-h-[40px] hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high font-label text-xs font-semibold whitespace-nowrap"
                      >
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate('cooking', { recipeId: recipe.id, stepIndex: 0 })
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] shadow-sm hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 transition-transform font-label text-xs font-semibold whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          skillet
                        </span>
                        <span>Bắt đầu nấu</span>
                      </button>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        </section>

        {/* Mobile Today's Simple Menu Suggestion */}
        {suggestedMenu && (
          <section aria-label="Thực đơn gợi ý hôm nay" className="lg:hidden">
            {renderSuggestedMenuCard(
              'bg-light-surface-container dark:bg-dark-surface-container rounded-2xl p-4 flex items-center justify-between gap-3'
            )}
          </section>
        )}
      </main>
    </LayoutShell>
  );
};
