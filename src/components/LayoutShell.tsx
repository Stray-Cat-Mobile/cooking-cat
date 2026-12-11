import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { triggerHaptic } from '../utils/iosBridge';

interface LayoutShellProps {
  children: React.ReactNode;
  headerVariant?: 'main' | 'contextual' | 'minimal';
  subtitle?: string;
  title?: string;
  rightSlot?: React.ReactNode;
  hideBottomNav?: boolean;
}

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
    mealPlans,
    stats,
    settings,
    toastMessage,
  } = useApp();
  const [notifOpen, setNotifOpen] = useState(false);

  const remainingShopCount = shoppingItems.filter((i) => !i.checked).length;
  const plannedMealCount = mealPlans.filter((p) => p.status === 'planned').length;
  const activeAlertCount = (remainingShopCount > 0 ? 1 : 0) + (plannedMealCount > 0 ? 1 : 0);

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
    <div className="h-[100dvh] w-full overflow-hidden bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface transition-colors duration-200">
      {/* iPhone Portrait Mobile Shell */}
      <div className="h-[100dvh] w-full max-w-[430px] mx-auto bg-light-surface dark:bg-dark-surface flex flex-col overflow-hidden relative">
        {/* Top Bar */}
        {headerVariant === 'main' && (
          <header className="shrink-0 relative z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-2 border-b border-light-surface-container/60 dark:border-dark-surface-container/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  navigate('profile');
                }}
                aria-label="Mở hồ sơ cá nhân"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-sakura-petal flex items-center justify-center text-light-primary shadow-sm shrink-0 active:scale-95 transition-transform"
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

            <div className="flex items-center gap-1.5 shrink-0 relative">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  navigate('search');
                }}
                aria-label="Tìm kiếm món ăn"
                className="inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform"
              >
                <span className="material-symbols-outlined text-[20px]">search</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  navigate('ai');
                }}
                aria-label="Mở trợ lý Mèo Bếp AI"
                className="inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-sakura-petal text-light-primary shadow-sm hover:opacity-90 active:scale-95 transition-transform"
              >
                <span className="material-symbols-outlined text-[20px]">smart_toy</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setNotifOpen((o) => !o);
                }}
                aria-label="Thông báo bếp"
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
                {activeAlertCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
                    {activeAlertCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    aria-hidden="true"
                    onClick={() => setNotifOpen(false)}
                  />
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
                        className="w-10 h-10 min-w-[40px] min-h-[40px] -mr-1.5 rounded-full inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container active:scale-95 transition-transform"
                      >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                      </button>
                    </div>
                    <div className="flex flex-col gap-2 text-xs font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('shopping');
                        }}
                        className="text-left p-3 min-h-[44px] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container active:scale-[0.99] transition-all"
                      >
                        <p className="font-semibold text-light-primary dark:text-dark-primary">
                          Giỏ đi chợ ({remainingShopCount} món)
                        </p>
                        <p>
                          {remainingShopCount > 0
                            ? plannedMealCount > 0
                              ? `Còn ${remainingShopCount} món cần mua cho ${plannedMealCount} bữa dự kiến.`
                              : `Còn ${remainingShopCount} món chưa mua trong giỏ đi chợ.`
                            : 'Bạn đã mua đủ nguyên liệu rồi!'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('stats');
                        }}
                        className="text-left p-3 min-h-[44px] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container active:scale-[0.99] transition-all"
                      >
                        <p className="font-semibold text-light-secondary dark:text-dark-secondary">
                          Thực đơn dự kiến ({plannedMealCount} món)
                        </p>
                        <p>
                          {plannedMealCount > 0
                            ? `Bạn đang có ${plannedMealCount} món chờ nấu trong lịch tuần.`
                            : 'Chưa có món dự kiến nào, hãy chọn thêm ở trang chủ nhé.'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('settings');
                        }}
                        className="text-left p-3 min-h-[44px] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container active:scale-[0.99] transition-all"
                      >
                        <p className="font-semibold text-light-tertiary dark:text-dark-tertiary">
                          {stats.streakDays > 0
                            ? `Giữ nhịp ${stats.streakDays} ngày vào bếp`
                            : 'Bắt đầu chuỗi ngày vào bếp'}
                        </p>
                        <p>Nhắc nhở thông báo iOS lúc {settings.dailyReminderTime} mỗi ngày.</p>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </header>
        )}

        {headerVariant === 'contextual' && (
          <header className="shrink-0 relative z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-2 border-b border-light-surface-container/60 dark:border-dark-surface-container/60">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                goBack();
              }}
              aria-label="Quay lại"
              className="shrink-0 inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface shadow-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95 transition-transform"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>

            <div className="flex flex-col items-center min-w-0 flex-1 text-center px-1">
              <span className="w-full font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface truncate">
                {title}
              </span>
              {subtitle && (
                <span className="w-full font-label text-[11px] font-semibold text-light-tertiary dark:text-dark-tertiary truncate">
                  {subtitle}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {rightSlot ?? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    navigate('profile');
                  }}
                  aria-label="Mở hồ sơ"
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-sakura-petal flex items-center justify-center text-light-primary shadow-sm active:scale-95 transition-transform"
                >
                  <span className="material-symbols-outlined text-[20px] material-symbols-filled">
                    pets
                  </span>
                </button>
              )}
            </div>
          </header>
        )}

        {/* Scrollable Main Body */}
        <div
          data-scroll-container="true"
          className={`flex-1 min-h-0 overflow-y-auto overscroll-y-contain flex flex-col ${
            hideBottomNav ? 'pb-[max(0.75rem,env(safe-area-inset-bottom))]' : 'pb-4'
          }`}
        >
          {children}
        </div>

        {/* Non-overlapping iPhone 3-Tab Bottom Navigation Bar */}
        {!hideBottomNav && (
          <nav
            aria-label="Điều hướng chính"
            className="shrink-0 z-30 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-3 gap-1.5"
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                navigate('home');
              }}
              aria-current={activePrimaryTab === 'home' ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] rounded-2xl active:scale-95 transition-all ${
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
              onClick={() => {
                triggerHaptic('light');
                navigate('learn');
              }}
              aria-current={activePrimaryTab === 'learn' ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] rounded-2xl active:scale-95 transition-all ${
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
              onClick={() => {
                triggerHaptic('light');
                navigate('stats');
              }}
              aria-current={activePrimaryTab === 'stats' ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] rounded-2xl active:scale-95 transition-all ${
                activePrimaryTab === 'stats'
                  ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <span
                  className={`material-symbols-outlined text-[22px] ${
                    activePrimaryTab === 'stats' ? 'material-symbols-filled' : ''
                  }`}
                >
                  bar_chart
                </span>
                {(remainingShopCount > 0 || plannedMealCount > 0) && (
                  <span className="absolute -top-1 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {remainingShopCount + plannedMealCount}
                  </span>
                )}
              </span>
              <span className="font-label text-[11px] font-semibold whitespace-nowrap">
                Thống kê
              </span>
            </button>
          </nav>
        )}
      </div>

      {/* Global Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-50 max-w-[min(390px,calc(100vw-2rem))] w-max bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 font-label text-xs font-semibold ${
            hideBottomNav
              ? 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]'
              : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] text-light-inverse-primary dark:text-dark-inverse-primary material-symbols-filled shrink-0">
            pets
          </span>
          <span className="text-pretty">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
