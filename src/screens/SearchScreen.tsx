import React, { useMemo, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';

const CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'trung', label: 'Món trứng' },
  { id: 'canh', label: 'Canh nóng' },
  { id: 'com', label: 'Cơm nhanh' },
];

export const SearchScreen: React.FC = () => {
  const { navigate, recipes, favorites, toggleFavorite, selectedIngredients } = useApp();
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [readyOnly, setReadyOnly] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const favSet = new Set(favorites);
    const availableSet = new Set(selectedIngredients);

    return recipes
      .map((r) => {
        const matched = r.requiredIngredients.filter((req) => availableSet.has(req)).length;
        const total = r.requiredIngredients.length;
        const isFav = favSet.has(r.id);
        const isReady = total > 0 && matched === total;
        return { recipe: r, matched, total, isFav, isReady };
      })
      .filter(({ recipe, isFav, isReady }) => {
        const matchCat = activeCat === 'all' || recipe.categories.includes(activeCat);
        const matchFav = !favoritesOnly || isFav;
        const matchReady = !readyOnly || isReady;
        const ingredientText = recipe.ingredients.map((ing) => ing.name).join(' ');
        const haystack =
          `${recipe.title} ${recipe.shortDesc} ${recipe.keywords} ${ingredientText}`.toLowerCase();
        const matchQuery = !q || haystack.includes(q);
        return matchCat && matchFav && matchReady && matchQuery;
      });
  }, [recipes, favorites, selectedIngredients, query, activeCat, favoritesOnly, readyOnly]);

  const hasActiveFilter =
    Boolean(query.trim()) || activeCat !== 'all' || favoritesOnly || readyOnly;

  const resetFilters = () => {
    setQuery('');
    setActiveCat('all');
    setFavoritesOnly(false);
    setReadyOnly(false);
  };

  return (
    <LayoutShell headerVariant="main" title="Bếp Mèo Sakura" subtitle="Tìm kiếm công thức">
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6">
        {/* Search Input & Category / Attribute Chips */}
        <section aria-label="Tìm kiếm món ăn" className="flex flex-col gap-3">
          <h1 className="font-display font-extrabold text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface">
            Khám phá món dễ
          </h1>

          <div className="relative flex items-center">
            <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-4 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm món ăn hoặc nguyên liệu..."
              aria-label="Tìm kiếm món ăn hoặc nguyên liệu"
              className="w-full rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-11 pr-4 py-2.5 min-h-[44px] font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((cat) => {
              const active = activeCat === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveCat(cat.id)}
                  className={`inline-flex items-center rounded-full px-4 py-2 min-h-[40px] font-label text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}

            <button
              type="button"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 min-h-[40px] font-label text-xs font-semibold transition-colors whitespace-nowrap ${
                favoritesOnly
                  ? 'bg-sakura-petal text-light-primary shadow-sm border border-light-primary/30'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  favoritesOnly ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                favorite
              </span>
              <span>Yêu thích ({favorites.length})</span>
            </button>

            <button
              type="button"
              aria-pressed={readyOnly}
              onClick={() => setReadyOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 min-h-[40px] font-label text-xs font-semibold transition-colors whitespace-nowrap ${
                readyOnly
                  ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary shadow-sm'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                inventory_2
              </span>
              <span>Đủ nguyên liệu</span>
            </button>
          </div>
        </section>

        {/* Search Results */}
        <section aria-label="Kết quả tìm kiếm" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
              {favoritesOnly
                ? 'Món bạn yêu thích'
                : readyOnly
                  ? 'Nấu ngay từ tủ lạnh'
                  : 'Gợi ý cho người mới'}
            </h2>
            <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
              {filtered.length} món
            </span>
          </div>

          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map(({ recipe, matched, total, isFav, isReady }) => (
                <div
                  key={recipe.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-3.5 shadow-sm hover:shadow-md transition-shadow flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => navigate('recipe', { recipeId: recipe.id })}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left group"
                  >
                    <SafeImage
                      src={recipe.image}
                      alt={recipe.title}
                      className="w-16 h-16 rounded-2xl object-cover shrink-0"
                    />
                    <div className="flex flex-col gap-1 flex-1 min-w-0">
                      <h3 className="font-title font-bold text-base leading-snug text-light-on-surface dark:text-dark-on-surface line-clamp-2 group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors">
                        {recipe.title}
                      </h3>
                      <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {recipe.durationMinutes} phút · {recipe.steps.length} bước ·{' '}
                        {recipe.difficulty}
                      </p>
                      <span
                        className={`font-label text-[11px] font-semibold tabular-nums ${
                          isReady
                            ? 'text-light-tertiary dark:text-dark-tertiary'
                            : 'text-light-secondary dark:text-dark-secondary'
                        }`}
                      >
                        {isReady
                          ? `Đủ ${matched}/${total} nguyên liệu`
                          : `Có ${matched}/${total} nguyên liệu`}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleFavorite(recipe.id)}
                      aria-label={isFav ? `Bỏ thích ${recipe.title}` : `Thích ${recipe.title}`}
                      aria-pressed={isFav}
                      className={`inline-flex items-center justify-center w-10 h-10 min-w-[40px] min-h-[40px] rounded-full transition-colors ${
                        isFav
                          ? 'text-light-primary dark:text-dark-primary bg-sakura-petal/60'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[19px] ${
                          isFav ? 'material-symbols-filled' : ''
                        }`}
                      >
                        favorite
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('recipe', { recipeId: recipe.id })}
                      aria-label={`Xem chi tiết ${recipe.title}`}
                      className="inline-flex items-center justify-center w-9 h-10 min-w-[36px] min-h-[40px] rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                Mèo chưa tìm thấy món phù hợp, bạn thử đổi bộ lọc hoặc từ khóa khác nhé!
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 rounded-full bg-sakura-petal text-light-primary px-4 py-2 font-label text-xs font-semibold hover:opacity-90"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          )}
        </section>
      </main>
    </LayoutShell>
  );
};
