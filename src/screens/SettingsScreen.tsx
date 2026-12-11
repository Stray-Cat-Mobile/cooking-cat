import React, { useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateSettings,
    totalCookedMonth,
    resetWeeklyStats,
    navigate,
  } = useApp();

  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <LayoutShell headerVariant="contextual" title="Cài đặt bếp" subtitle="">
      <main className="px-4 lg:px-0 py-2 flex flex-col gap-6 max-w-2xl">
        {/* Identity Block */}
        <section
          aria-label="Tài khoản đầu bếp"
          className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 sm:p-5 flex items-center gap-4 shadow-sm"
        >
          <SafeImage
            src={CAT_CHEF_IMAGE}
            alt="Ảnh đại diện Mèo Đầu Bếp"
            fallbackIcon="pets"
            className="w-14 h-14 rounded-full object-cover shrink-0 border-2 border-light-surface-container-lowest dark:border-dark-surface-container-high"
          />
          <div className="flex flex-col gap-0.5 flex-1 min-w-0">
            <h1 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
              {settings.userName}
            </h1>
            <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {settings.userTitle} · {totalCookedMonth} món đã nấu
            </p>
          </div>
        </section>

        {/* Group 1: Giao diện & Âm thanh */}
        <section aria-label="Giao diện và âm thanh" className="flex flex-col gap-3">
          <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
            Giao diện &amp; Âm thanh
          </h2>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-2">
            {/* Dark Mode Toggle */}
            <div className="flex items-center justify-between gap-3 py-2">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary">
                  dark_mode
                </span>
                <div className="flex flex-col">
                  <span className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface">
                    Chế độ nền tối
                  </span>
                  <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Dịu mắt khi nấu buổi tối
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.darkMode}
                aria-label="Bật tắt chế độ nền tối"
                onClick={() => updateSettings({ darkMode: !settings.darkMode })}
                className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors ${
                  settings.darkMode
                    ? 'justify-end bg-light-primary dark:bg-dark-primary'
                    : 'justify-start bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest dark:bg-dark-on-primary shadow-sm" />
              </button>
            </div>

            {/* Timer Sound Toggle */}
            <div className="flex items-center justify-between gap-3 py-2 border-t border-light-surface-container dark:border-dark-surface-container-high">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary">
                  volume_up
                </span>
                <div className="flex flex-col">
                  <span className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface">
                    Chuông hẹn giờ
                  </span>
                  <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Âm báo nhẹ nhàng khi hết giờ nấu
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.timerSound}
                aria-label="Bật tắt chuông hẹn giờ"
                onClick={() => updateSettings({ timerSound: !settings.timerSound })}
                className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors ${
                  settings.timerSound
                    ? 'justify-end bg-light-primary dark:bg-dark-primary'
                    : 'justify-start bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest dark:bg-dark-on-primary shadow-sm" />
              </button>
            </div>
          </div>
        </section>

        {/* Group 2: Thói quen vào bếp */}
        <section aria-label="Thói quen vào bếp" className="flex flex-col gap-3">
          <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
            Thói quen vào bếp
          </h2>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 py-1">
              <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                Khẩu phần mặc định
              </span>
              <div className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container rounded-full p-1">
                {([1, 2, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => updateSettings({ defaultServings: n })}
                    className={`px-3 py-1 rounded-full font-label text-xs font-semibold tabular-nums transition-colors ${
                      settings.defaultServings === n
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {n} người
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-2 border-t border-light-surface-container dark:border-dark-surface-container-high">
              <label
                htmlFor="daily-reminder-time"
                className="font-body text-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Nhắc vào bếp mỗi ngày
              </label>
              <input
                id="daily-reminder-time"
                type="time"
                value={settings.dailyReminderTime}
                onChange={(e) => updateSettings({ dailyReminderTime: e.target.value })}
                className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-mono text-sm font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-2 border-t border-light-surface-container dark:border-dark-surface-container-high">
              <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                Màn hình chào mừng
              </span>
              <button
                type="button"
                onClick={() => navigate('onboarding')}
                className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline px-2 py-1"
              >
                Xem lại
              </button>
            </div>
          </div>
        </section>

        {/* Destructive Action Isolated at Bottom */}
        <section aria-label="Quản lý dữ liệu" className="pt-1 flex flex-col gap-2">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-6 py-3 min-h-[44px] font-label text-sm font-semibold hover:opacity-90 transition-opacity"
            >
              Đặt lại thống kê tuần này
            </button>
          ) : (
            <div className="bg-light-error-container/60 dark:bg-dark-error-container/60 rounded-2xl p-4 flex flex-col gap-3">
              <p className="font-body text-xs text-light-on-error-container dark:text-dark-on-error-container text-center">
                Bạn chắc chắn muốn đặt lại số món tuần này và chuỗi ngày về 0?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface py-2.5 font-label text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetWeeklyStats();
                    setConfirmReset(false);
                  }}
                  className="rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error py-2.5 font-label text-xs font-semibold"
                >
                  Xác nhận đặt lại
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </LayoutShell>
  );
};
