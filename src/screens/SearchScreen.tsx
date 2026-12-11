import React, { useMemo, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { RECIPES } from '../data/kitchenData';

const CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'trung', label: 'Món trứng' },
  { id: 'canh', label: 'Canh nóng' },
  { id: 'com', label: 'Cơm nhanh' },
];

export const SearchScreen: React.FC = () => {
  const { navigate } = useApp();
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RECIPES.filter((r) => {
      const matchCat = activeCat === 'all' || r.categories.includes(activeCat);
      const haystack = `${r.title} ${r.shortDesc} ${r.keywords}`.toLowerCase();
      const matchQuery = !q || haystack.includes(q);
      return matchCat && matchQuery;
    });
  }, [query, activeCat]);

  return (
    <LayoutShell headerVariant="main" title="Bếp Mèo Sakura" subtitle="Tìm kiếm công thức">
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6">
        {/* Search Input & Category Chips */}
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
          </div>
        </section>

        {/* Search Results */}
        <section aria-label="Kết quả tìm kiếm" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
              Gợi ý cho người mới
            </h2>
            <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
              {filtered.length} món
            </span>
          </div>

          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((recipe) => (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => navigate('recipe', { recipeId: recipe.id })}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-3.5 shadow-sm hover:shadow-md transition-shadow flex items-center gap-3.5 text-left"
                >
                  <SafeImage
                    src={recipe.image}
                    alt={recipe.title}
                    className="w-16 h-16 rounded-2xl object-cover shrink-0"
                  />
                  <div className="flex flex-col gap-1 flex-1 min-w-0">
                    <h3 className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface truncate">
                      {recipe.title}
                    </h3>
                    <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {recipe.durationMinutes} phút · {recipe.steps.length} bước ·{' '}
                      {recipe.difficulty}
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                    chevron_right
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center py-8 text-pretty">
              Mèo chưa tìm thấy món này, bạn thử từ khóa khác như &ldquo;trứng&rdquo; hoặc
              &ldquo;cơm&rdquo; nhé!
            </p>
          )}
        </section>
      </main>
    </LayoutShell>
  );
};
