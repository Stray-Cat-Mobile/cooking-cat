import React, { useEffect, useMemo, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import type { JournalEntry } from '../types';

type FilterType = 'all' | 'ngon' | 'nhanh';

export const MealJournalScreen: React.FC = () => {
  const {
    journalEntries,
    recipes,
    addJournalEntry,
    updateJournalEntry,
    deleteJournalEntry,
    navigate,
  } = useApp();

  const [filter, setFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showLogForm, setShowLogForm] = useState(false);
  const [recipeId, setRecipeId] = useState(recipes[0]?.id ?? '');
  const [rating, setRating] = useState<'Ngon xuất sắc' | 'Vừa miệng'>('Ngon xuất sắc');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<'Ngon xuất sắc' | 'Vừa miệng'>('Ngon xuất sắc');
  const [editNote, setEditNote] = useState('');

  useEffect(() => {
    if (!recipeId && recipes.length > 0) {
      setRecipeId(recipes[0].id);
    }
  }, [recipes, recipeId]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journalEntries.filter((entry) => {
      if (filter !== 'all' && !entry.tags.includes(filter)) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.note.toLowerCase().includes(q) ||
        entry.ratingLabel.toLowerCase().includes(q)
      );
    });
  }, [journalEntries, filter, searchQuery]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const rec = recipes.find((r) => r.id === recipeId) ?? recipes[0];
    if (!rec || submitting) return;
    setSubmitting(true);
    try {
      const created = await addJournalEntry({
        recipeId: rec.id,
        title: rec.title,
        image: rec.image,
        durationMinutes: rec.durationMinutes,
        ratingLabel: rating,
        note: note.trim() || `Kỷ niệm nấu món ${rec.title} — ${rating}!`,
      });
      if (created) {
        setNote('');
        setShowLogForm(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (entry: JournalEntry) => {
    setEditingId(entry.id);
    setEditRating(entry.ratingLabel);
    setEditNote(entry.note);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editNote.trim()) return;
    const updated = await updateJournalEntry(id, {
      ratingLabel: editRating,
      note: editNote.trim(),
    });
    if (updated) {
      setEditingId(null);
    }
  };

  return (
    <LayoutShell headerVariant="contextual" title="Nhật ký bữa ăn" subtitle="">
      <main className="px-4 py-2 flex flex-col gap-6">
        {/* Journal Header & Filter */}
        <section aria-label="Tổng quan nhật ký" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="font-display font-extrabold text-[28px] leading-[34px] text-light-on-surface dark:text-dark-on-surface">
                Kỷ niệm vào bếp
              </h1>
              <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                {journalEntries.length} bữa
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowLogForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] shadow-sm font-label text-xs font-semibold whitespace-nowrap shrink-0"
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
                    {recipes.map((r) => (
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
                disabled={submitting || recipes.length === 0}
                className="self-end rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2.5 min-h-[40px] font-label text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {submitting ? 'Đang lưu...' : 'Lưu kỷ niệm'}
              </button>
            </form>
          )}

          {/* Search & Tag Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

            <div className="relative flex-1 sm:max-w-xs">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên món, ghi chú..."
                aria-label="Tìm kiếm trong nhật ký"
                className="w-full rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-10 pr-4 py-2 min-h-[40px] font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
            </div>
          </div>
        </section>

        {/* Journal Entries */}
        {filtered.length === 0 ? (
          <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 text-center shadow-sm">
            <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Không tìm thấy kỷ niệm nào khớp với bộ lọc hiện tại.
            </p>
          </section>
        ) : (
          <section
            aria-label="Danh sách nhật ký món đã nấu"
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {filtered.map((entry) => {
              const isEditing = editingId === entry.id;

              return (
                <article
                  key={entry.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-label font-semibold">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <span className="text-light-primary dark:text-dark-primary">
                        {entry.timeLabel}
                      </span>
                      <span
                        className="text-light-outline-variant dark:text-dark-outline-variant"
                        aria-hidden="true"
                      >
                        ·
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
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        aria-label={`Sửa nhật ký ${entry.title}`}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteJournalEntry(entry.id)}
                        aria-label={`Xóa nhật ký ${entry.title}`}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/40 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('recipe', { recipeId: entry.recipeId })}
                    className="text-left flex flex-col gap-3 group"
                  >
                    <SafeImage
                      src={entry.image}
                      alt={entry.title}
                      className="w-full h-44 rounded-2xl object-cover group-hover:opacity-95 transition-opacity"
                    />

                    <header className="flex items-center justify-between gap-2 w-full">
                      <h2 className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors">
                        {entry.title}
                      </h2>
                      <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                        {entry.durationMinutes} phút
                      </span>
                    </header>
                  </button>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, entry.id)}
                      className="flex flex-col gap-2.5 pt-1 border-t border-light-surface-container dark:border-dark-surface-container"
                    >
                      <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Cảm nhận
                        <select
                          value={editRating}
                          onChange={(e) =>
                            setEditRating(e.target.value as 'Ngon xuất sắc' | 'Vừa miệng')
                          }
                          className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                        >
                          <option value="Ngon xuất sắc">Ngon xuất sắc</option>
                          <option value="Vừa miệng">Vừa miệng</option>
                        </select>
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Ghi chú
                        <textarea
                          rows={2}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          required
                          className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm"
                        />
                      </label>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="rounded-full px-3.5 py-2 min-h-[40px] font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 min-h-[40px] font-label text-xs font-semibold shadow-sm"
                        >
                          Lưu
                        </button>
                      </div>
                    </form>
                  ) : (
                    <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                      {entry.note}
                    </p>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </main>
    </LayoutShell>
  );
};
