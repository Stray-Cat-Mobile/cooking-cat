import React, { useMemo, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { RECIPES } from '../data/kitchenData';

type FilterType = 'all' | 'ngon' | 'nhanh';

export const MealJournalScreen: React.FC = () => {
  const { journalEntries, logCookedRecipe, navigate } = useApp();
  const [filter, setFilter] = useState<FilterType>('all');
  const [showLogForm, setShowLogForm] = useState(false);
  const [recipeId, setRecipeId] = useState(RECIPES[0].id);
  const [rating, setRating] = useState<'Ngon xuất sắc' | 'Vừa miệng'>('Ngon xuất sắc');
  const [note, setNote] = useState('');

  const filtered = useMemo(() => {
    if (filter === 'all') return journalEntries;
    return journalEntries.filter((e) => e.tags.includes(filter));
  }, [journalEntries, filter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    logCookedRecipe(recipeId, note, rating);
    setNote('');
    setShowLogForm(false);
  };

  return (
    <LayoutShell headerVariant="contextual" title="Nhật ký bữa ăn" subtitle="">
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6">
        {/* Journal Header & Filter */}
        <section aria-label="Tổng quan nhật ký" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-3">
              <h1 className="font-display font-extrabold text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface">
                Kỷ niệm vào bếp
              </h1>
              <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                {journalEntries.length} bữa
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowLogForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] shadow-sm font-label text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">edit_note</span>
              <span>{showLogForm ? 'Đóng' : 'Ghi nhật ký'}</span>
            </button>
          </div>

          {showLogForm && (
            <form
              onSubmit={handleCreate}
              className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-2xl p-4 flex flex-col gap-3 shadow-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Món đã nấu
                  <select
                    value={recipeId}
                    onChange={(e) => setRecipeId(e.target.value)}
                    className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                  >
                    {RECIPES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Cảm nhận
                  <select
                    value={rating}
                    onChange={(e) =>
                      setRating(e.target.value as 'Ngon xuất sắc' | 'Vừa miệng')
                    }
                    className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                  >
                    <option value="Ngon xuất sắc">Ngon xuất sắc</option>
                    <option value="Vừa miệng">Vừa miệng</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                Ghi chú nhỏ cho lần sau
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Vd: Để lửa nhỏ đúng mẹo của Mèo giúp trứng không bị rách..."
                  className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                />
              </label>

              <button
                type="submit"
                className="self-end rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2.5 min-h-[40px] font-label text-xs font-semibold shadow-sm"
              >
                Lưu kỷ niệm
              </button>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'ngon', label: 'Ngon xuất sắc' },
                { id: 'nhanh', label: 'Dưới 15 phút' },
              ] as const
            ).map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex items-center rounded-full px-4 py-2 min-h-[40px] font-label text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Journal Entries */}
        <section
          aria-label="Danh sách nhật ký món đã nấu"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {filtered.map((entry) => (
            <article
              key={entry.id}
              onClick={() => navigate('recipe', { recipeId: entry.recipeId })}
              className="cursor-pointer bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-label font-semibold">
                <span className="text-light-primary dark:text-dark-primary">
                  {entry.timeLabel}
                </span>
                <span
                  className={
                    entry.ratingLabel === 'Ngon xuất sắc'
                      ? 'text-light-tertiary dark:text-dark-tertiary'
                      : 'text-light-secondary dark:text-dark-secondary'
                  }
                >
                  {entry.ratingLabel}
                </span>
              </div>

              <SafeImage
                src={entry.image}
                alt={entry.title}
                className="w-full h-44 rounded-2xl object-cover"
              />

              <header className="flex items-center justify-between gap-2">
                <h2 className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface">
                  {entry.title}
                </h2>
                <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                  {entry.durationMinutes} phút
                </span>
              </header>

              <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {entry.note}
              </p>
            </article>
          ))}
        </section>
      </main>
    </LayoutShell>
  );
};
