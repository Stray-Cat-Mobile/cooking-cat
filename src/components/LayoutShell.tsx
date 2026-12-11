import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ScreenId } from '../types';

interface LayoutShellProps {
  children: React.ReactNode;
  headerVariant?: 'main' | 'contextual' | 'minimal';
  subtitle?: string;
  title?: string;
  rightSlot?: React.ReactNode;
  hideBottomNav?: boolean;
}

const DESKTOP_NAV_ITEMS: { id: ScreenId; label: string; icon: string }[] = [
  { id: 'home', label: 'Gợi ý món', icon: 'skillet' },
  { id: 'search', label: 'Khám phá', icon: 'search' },
  { id: 'learn', label: 'Học nấu', icon: 'menu_book' },
  { id: 'ai', label: 'Mèo Bếp AI', icon: 'smart_toy' },
  { id: 'stats', label: 'Thực đơn & Thống kê', icon: 'bar_chart' },
  { id: 'shopping', label: 'Đi chợ', icon: 'shopping_basket' },
  { id: 'journal', label: 'Nhật ký cơm nhà', icon: 'auto_stories' },
  { id: 'profile', label: 'Hồ sơ & Huy hiệu', icon: 'workspace_premium' },
  { id: 'settings', label: 'Cài đặt bếp', icon: 'settings' },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  children,
  headerVariant = 'main',
  subtitle = 'Nấu ăn thật nhẹ nhàng',
  title = 'Bếp Mèo Sakura',
  rightSlot,
  hideBottomNav = false,
}) => {
  const {
    screen,
    navigate,
    goBack,
    shoppingItems,
    streakDays,
    settings,
    toastMessage,
  } = useApp();
  const [notifOpen, setNotifOpen] = useState(false);

  const remainingShopCount = shoppingItems.filter((i) => !i.checked).length;

  const activePrimaryTab: 'home' | 'learn' | 'stats' =
    screen === 'learn' || screen === 'recipe' || screen === 'cooking' || screen === 'ai'
      ? 'learn'
      : screen === 'stats' ||
          screen === 'shopping' ||
          screen === 'journal' ||
          screen === 'profile' ||
          screen === 'settings'
        ? 'stats'
        : 'home';

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface transition-colors duration-200">
      <div className="lg:max-w-6xl lg:mx-auto lg:flex lg:gap-8 lg:px-6 lg:py-6">
        {/* Desktop Navigation Rail */}
        {!hideBottomNav && (
          <aside
            aria-label="Điều hướng máy tính"
            className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-6 lg:self-start bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 gap-5 border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
          >
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-3 px-2 py-1.5 text-left rounded-2xl hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
            >
              <div className="w-10 h-10 rounded-full bg-sakura-petal flex items-center justify-center text-light-primary shadow-sm shrink-0">
                <span className="material-symbols-outlined text-[22px] material-symbols-filled">
                  pets
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-headline font-extrabold text-base text-light-on-surface dark:text-dark-on-surface truncate">
                  Bếp Mèo Sakura
                </span>
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Nấu ăn thật nhẹ nhàng
                </span>
              </div>
            </button>

            <nav className="flex flex-col gap-1">
              {DESKTOP_NAV_ITEMS.map((item) => {
                const isActive = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl font-label text-sm font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[20px] ${
                        isActive ? 'material-symbols-filled' : ''
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col gap-1.5 border border-light-outline-variant/30 dark:border-dark-outline-variant/30">
              <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary">
                Nhắc vào bếp mỗi ngày
              </span>
              <span className="font-mono text-sm font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {settings.dailyReminderTime} · Chuỗi {streakDays} ngày
              </span>
            </div>
          </aside>
        )}

        {/* Mobile / Main Column */}
        <div
          className={`min-h-screen lg:min-h-0 flex-1 max-w-[430px] lg:max-w-none mx-auto bg-light-surface dark:bg-dark-surface flex flex-col relative ${
            hideBottomNav ? '' : 'pb-24 lg:pb-8'
          }`}
        >
          {/* Sticky Top Bar */}
          {headerVariant === 'main' && (
            <header className="sticky top-0 z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 lg:px-0 py-3 flex items-center justify-between gap-2 border-b border-light-surface-container/60 dark:border-dark-surface-container/60 lg:border-none">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => navigate('profile')}
                  aria-label="Mở hồ sơ cá nhân"
                  className="lg:hidden w-10 h-10 rounded-full bg-sakura-petal flex items-center justify-center text-light-primary shadow-sm shrink-0 active:scale-95 transition-transform"
                >
                  <span className="material-symbols-outlined text-[20px] material-symbols-filled">
                    pets
                  </span>
                </button>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                    {title}
                  </span>
                  <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {subtitle}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 relative">
                <button
                  type="button"
                  onClick={() => navigate('search')}
                  aria-label="Tìm kiếm món ăn"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform"
                >
                  <span className="material-symbols-outlined text-[20px]">search</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('ai')}
                  aria-label="Mở trợ lý Mèo Bếp AI"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-sakura-petal text-light-primary shadow-sm hover:opacity-90 active:scale-95 transition-transform"
                >
                  <span className="material-symbols-outlined text-[20px]">smart_toy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Thông báo bếp"
                  aria-expanded={notifOpen}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform"
                >
                  <span className="material-symbols-outlined text-[20px]">notifications</span>
                </button>

                {notifOpen && (
                  <div
                    role="dialog"
                    aria-label="Nhắc nhở bếp núc"
                    className="absolute right-0 top-12 w-72 bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 z-40 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-headline font-bold text-sm text-light-on-surface dark:text-dark-on-surface">
                        Thông báo từ Mèo Bếp
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        aria-label="Đóng thông báo"
                        className="w-7 h-7 rounded-full inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container"
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    </div>
                    <div className="flex flex-col gap-2 text-xs font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('shopping');
                        }}
                        className="text-left p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container transition-colors"
                      >
                        <p className="font-semibold text-light-primary dark:text-dark-primary">
                          Giỏ đi chợ tuần này
                        </p>
                        <p>
                          {remainingShopCount > 0
                            ? `Còn ${remainingShopCount} món cần mua cho thực đơn dự kiến.`
                            : 'Bạn đã mua đủ nguyên liệu rồi!'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('settings');
                        }}
                        className="text-left p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container transition-colors"
                      >
                        <p className="font-semibold text-light-tertiary dark:text-dark-tertiary">
                          Giữ nhịp {streakDays} ngày vào bếp
                        </p>
                        <p>Hẹn giờ nhắc vào bếp lúc {settings.dailyReminderTime} mỗi ngày.</p>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </header>
          )}

          {headerVariant === 'contextual' && (
            <header className="sticky top-0 z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 lg:px-0 py-3 flex items-center justify-between gap-2 border-b border-light-surface-container/60 dark:border-dark-surface-container/60 lg:border-none">
              <button
                type="button"
                onClick={goBack}
                aria-label="Quay lại"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
              </button>

              <div className="flex flex-col items-center min-w-0">
                <span className="font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface truncate">
                  {title}
                </span>
                {subtitle && (
                  <span className="font-label text-[11px] font-semibold text-light-tertiary dark:text-dark-tertiary truncate">
                    {subtitle}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {rightSlot ?? (
                  <button
                    type="button"
                    onClick={() => navigate('profile')}
                    aria-label="Mở hồ sơ"
                    className="w-10 h-10 rounded-full bg-sakura-petal flex items-center justify-center text-light-primary shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[20px] material-symbols-filled">
                      pets
                    </span>
                  </button>
                )}
              </div>
            </header>
          )}

          {/* Main Body */}
          <div className="flex-1 flex flex-col">{children}</div>

          {/* Mobile Fixed 3-Tab Bottom Navigation Bar */}
          {!hideBottomNav && (
            <nav
              aria-label="Điều hướng chính"
              className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-4 py-2 grid grid-cols-3 gap-1"
            >
              <button
                type="button"
                onClick={() => navigate('home')}
                aria-current={activePrimaryTab === 'home' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition-colors ${
                  activePrimaryTab === 'home'
                    ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[22px] ${
                    activePrimaryTab === 'home' ? 'material-symbols-filled' : ''
                  }`}
                >
                  skillet
                </span>
                <span className="font-label text-[11px] font-semibold whitespace-nowrap">
                  Gợi ý
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('learn')}
                aria-current={activePrimaryTab === 'learn' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition-colors ${
                  activePrimaryTab === 'learn'
                    ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[22px] ${
                    activePrimaryTab === 'learn' ? 'material-symbols-filled' : ''
                  }`}
                >
                  menu_book
                </span>
                <span className="font-label text-[11px] font-semibold whitespace-nowrap">
                  Học nấu
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('stats')}
                aria-current={activePrimaryTab === 'stats' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition-colors ${
                  activePrimaryTab === 'stats'
                    ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[22px] ${
                    activePrimaryTab === 'stats' ? 'material-symbols-filled' : ''
                  }`}
                >
                  bar_chart
                </span>
                <span className="font-label text-[11px] font-semibold whitespace-nowrap">
                  Thống kê
                </span>
              </button>
            </nav>
          )}
        </div>
      </div>

      {/* Global Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] sm:max-w-md bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 font-label text-xs font-semibold"
        >
          <span className="material-symbols-outlined text-[18px] text-light-inverse-primary dark:text-dark-inverse-primary material-symbols-filled">
            pets
          </span>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
