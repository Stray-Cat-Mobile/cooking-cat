import React, { useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';
import type { ShoppingItem } from '../types';

export const ShoppingListScreen: React.FC = () => {
  const {
    shoppingItems,
    toggleShoppingItem,
    addShoppingItem,
    updateShoppingItem,
    deleteShoppingItem,
    clearCheckedShoppingItems,
    syncPurchasedToFridge,
    stats,
    mealPlans,
  } = useApp();

  const [newItemName, setNewItemName] = useState('');
  const [newItemAmount, setNewItemAmount] = useState('');
  const [group, setGroup] = useState<'fresh' | 'pantry'>('fresh');
  const [synced, setSynced] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editGroup, setEditGroup] = useState<'fresh' | 'pantry'>('fresh');

  const freshItems = shoppingItems.filter((i) => i.group === 'fresh');
  const pantryItems = shoppingItems.filter((i) => i.group === 'pantry');
  const remainingCount = shoppingItems.filter((i) => !i.checked).length;
  const checkedCount = shoppingItems.filter((i) => i.checked).length;
  const livePlannedCount =
    stats.plannedMenusCount ?? mealPlans.filter((m) => m.status === 'planned').length;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const created = await addShoppingItem(
      newItemName,
      group,
      newItemAmount.trim() || '1 phần'
    );
    if (created) {
      setNewItemName('');
      setNewItemAmount('');
      setSynced(false);
    }
  };

  const handleSync = () => {
    const count = syncPurchasedToFridge();
    if (count > 0) setSynced(true);
  };

  const handleClearChecked = async () => {
    const removed = await clearCheckedShoppingItems();
    if (removed > 0) setSynced(false);
  };

  const startEdit = (item: ShoppingItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditAmount(item.amount);
    setEditGroup(item.group);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editName.trim()) return;
    const updated = await updateShoppingItem(id, {
      name: editName.trim(),
      amount: editAmount.trim() || '1 phần',
      group: editGroup,
    });
    if (updated) {
      setEditingId(null);
      setSynced(false);
    }
  };

  const renderGroupList = (items: ShoppingItem[], emptyText: string) => {
    if (items.length === 0) {
      return (
        <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-3 text-center">
          {emptyText}
        </p>
      );
    }

    return items.map((item, idx) => {
      const dividerClass =
        idx > 0 ? 'border-t border-light-surface-container dark:border-dark-surface-container' : '';

      if (editingId === item.id) {
        return (
          <form
            key={item.id}
            onSubmit={(e) => handleSaveEdit(e, item.id)}
            className={`py-3 flex flex-col gap-2.5 ${dividerClass}`}
          >
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                aria-label="Tên nguyên liệu"
                placeholder="Tên nguyên liệu"
                className="flex-1 min-w-[140px] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm text-light-on-surface dark:text-dark-on-surface"
                required
              />
              <input
                type="text"
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                aria-label="Số lượng"
                placeholder="Số lượng (vd: 200g)"
                className="w-28 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-sm text-light-on-surface dark:text-dark-on-surface"
              />
              <select
                aria-label="Nhóm nguyên liệu"
                value={editGroup}
                onChange={(e) => setEditGroup(e.target.value as 'fresh' | 'pantry')}
                className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                <option value="fresh">Rau &amp; Tươi</option>
                <option value="pantry">Đồ khô</option>
              </select>
            </div>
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
        );
      }

      return (
        <div
          key={item.id}
          className={`flex items-center justify-between gap-2 py-2 min-h-[44px] ${dividerClass}`}
        >
          <button
            type="button"
            aria-pressed={item.checked}
            onClick={() => {
              void toggleShoppingItem(item.id);
              setSynced(false);
            }}
            className="flex items-center justify-between gap-2 flex-1 min-w-0 text-left py-1.5 min-h-[44px]"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span
                className={`material-symbols-outlined text-[20px] shrink-0 ${
                  item.checked
                    ? 'text-light-tertiary dark:text-dark-tertiary material-symbols-filled'
                    : 'text-light-outline dark:text-dark-outline'
                }`}
              >
                check_circle
              </span>
              <span
                className={`font-body text-sm leading-snug text-pretty ${
                  item.checked
                    ? 'line-through text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    : 'text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                {item.name}
              </span>
            </span>
            <span className="font-mono text-xs sm:text-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
              {item.amount}
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => startEdit(item)}
              aria-label={`Chỉnh sửa ${item.name}`}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">edit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void deleteShoppingItem(item.id);
                setSynced(false);
              }}
              aria-label={`Xóa ${item.name}`}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/40 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">delete</span>
            </button>
          </div>
        </div>
      );
    });
  };

  return (
    <LayoutShell
      headerVariant="contextual"
      title="Danh sách đi chợ"
      subtitle=""
      rightSlot={
        <button
          type="button"
          onClick={() => void handleClearChecked()}
          disabled={checkedCount === 0}
          aria-label="Xóa món đã mua"
          title={checkedCount === 0 ? 'Chưa có món nào được đánh dấu đã mua' : 'Dọn sạch món đã mua'}
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform disabled:opacity-45"
        >
          <span className="material-symbols-outlined text-[20px]">cleaning_services</span>
        </button>
      }
    >
      <main className="px-4 py-2 flex flex-col gap-6">
        {/* Summary Banner */}
        <section
          aria-label="Tổng quan giỏ đi chợ"
          className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 sm:p-5 flex items-center gap-4 shadow-sm"
        >
          <SafeImage
            src={CAT_CHEF_IMAGE}
            alt="Mèo đầu bếp Sakura"
            fallbackIcon="pets"
            className="w-14 h-14 rounded-full object-cover shrink-0 border-2 border-light-surface-container-lowest dark:border-dark-surface-container-high shadow-sm"
          />
          <div className="flex flex-col gap-0.5 flex-1 min-w-0">
            <h1 className="font-display font-bold text-[22px] leading-7 text-light-on-surface dark:text-dark-on-surface text-balance">
              Cần mua cho tuần này
            </h1>
            <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums text-pretty">
              {remainingCount === 0
                ? 'Đã mua đủ hết nguyên liệu rồi!'
                : livePlannedCount > 0
                  ? `Còn ${remainingCount} món thiếu từ ${livePlannedCount} thực đơn dự kiến`
                  : `Còn ${remainingCount} món cần mua trong giỏ`}
            </p>
          </div>
        </section>

        {/* Quick Add Input */}
        <section aria-label="Thêm nhanh món cần mua">
          <form onSubmit={handleAdd} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              placeholder="Thêm nguyên liệu (vd: Dầu hào)"
              aria-label="Tên nguyên liệu cần mua"
              className="flex-1 min-w-[180px] rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 min-h-[44px] font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
            <input
              type="text"
              value={newItemAmount}
              onChange={(e) => setNewItemAmount(e.target.value)}
              placeholder="Số lượng (vd: 1 chai)"
              aria-label="Số lượng nguyên liệu (tùy chọn)"
              className="w-full sm:w-36 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 min-h-[44px] font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
            <select
              aria-label="Nhóm nguyên liệu"
              value={group}
              onChange={(e) => setGroup(e.target.value as 'fresh' | 'pantry')}
              className="rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 min-h-[44px] font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="fresh">Rau &amp; Tươi</option>
              <option value="pantry">Đồ khô</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2.5 min-h-[44px] shadow-sm hover:bg-light-primary-container active:scale-95 transition-transform font-label text-sm font-semibold whitespace-nowrap shrink-0"
            >
              Thêm
            </button>
          </form>
        </section>

        <div className="grid grid-cols-1 gap-5 items-start">
          {/* Group 1: Rau củ & Tươi sống */}
          <section aria-label="Nhóm rau củ và tươi sống" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                Rau củ &amp; Tươi sống
              </h2>
              <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary">
                Ưu tiên mua
              </span>
            </div>

            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col">
              {renderGroupList(freshItems, 'Không còn món tươi sống nào cần mua.')}
            </div>
          </section>

          {/* Group 2: Đồ khô & Gia vị */}
          <section aria-label="Nhóm đồ khô và gia vị" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
                Đồ khô &amp; Gia vị
              </h2>
              <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Dùng nhiều lần
              </span>
            </div>

            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col">
              {renderGroupList(pantryItems, 'Không còn đồ khô nào cần mua.')}
            </div>
          </section>
        </div>

        {/* Sync to Fridge CTA */}
        <section aria-label="Cập nhật vào tủ lạnh" className="pt-1 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={handleSync}
            className={`flex-1 inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 min-h-[48px] shadow-sm active:scale-[0.98] transition-all font-label text-sm font-semibold ${
              synced
                ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              kitchen
            </span>
            <span>
              {synced ? 'Đã cập nhật vào tủ lạnh!' : 'Chuyển món đã mua vào tủ lạnh'}
            </span>
          </button>

          {checkedCount > 0 && (
            <button
              type="button"
              onClick={() => void handleClearChecked()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant px-5 py-3.5 min-h-[48px] hover:bg-light-surface-container transition-colors font-label text-sm font-semibold whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                cleaning_services
              </span>
              <span>Xóa {checkedCount} món đã mua</span>
            </button>
          )}
        </section>
      </main>
    </LayoutShell>
  );
};
