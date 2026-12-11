import React, { useEffect, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';
import { triggerHaptic } from '../utils/iosBridge';

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateSettings,
    totalCookedMonth,
    resetWeeklyStats,
    showToast,
    navigate,
  } = useApp();

  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [userName, setUserName] = useState(settings.userName);
  const [userTitle, setUserTitle] = useState(settings.userTitle);
  const [userBio, setUserBio] = useState(settings.userBio);
  const [savingProfile, setSavingProfile] = useState(false);

  const [geminiKeyInput, setGeminiKeyInput] = useState(settings.geminiApiKey ?? '');
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [savingGeminiKey, setSavingGeminiKey] = useState(false);

  useEffect(() => {
    setUserName(settings.userName);
    setUserTitle(settings.userTitle);
    setUserBio(settings.userBio);
  }, [settings.userName, settings.userTitle, settings.userBio]);

  useEffect(() => {
    setGeminiKeyInput(settings.geminiApiKey ?? '');
  }, [settings.geminiApiKey]);

  const savedGeminiKey = (settings.geminiApiKey ?? '').trim();
  const trimmedGeminiKeyInput = geminiKeyInput.trim();
  const geminiKeyDirty = trimmedGeminiKeyInput !== savedGeminiKey;

  const handleSaveGeminiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingGeminiKey) return;
    setSavingGeminiKey(true);
    try {
      const updated = await updateSettings({ geminiApiKey: trimmedGeminiKeyInput });
      if (updated) {
        triggerHaptic('success');
        showToast(
          trimmedGeminiKeyInput
            ? 'Đã lưu Gemini API Key vào dữ liệu trên iPhone!'
            : 'Đã chuyển Mèo Bếp AI sang chế độ ngoại tuyến.'
        );
      }
    } finally {
      setSavingGeminiKey(false);
    }
  };

  const handleClearGeminiKey = async () => {
    if (savingGeminiKey) return;
    setGeminiKeyInput('');
    if (!savedGeminiKey) return;
    setSavingGeminiKey(true);
    try {
      const updated = await updateSettings({ geminiApiKey: '' });
      if (updated) {
        triggerHaptic('light');
        showToast('Đã xoá Gemini API Key. Mèo Bếp AI sẽ dùng dữ liệu ngoại tuyến.');
      }
    } finally {
      setSavingGeminiKey(false);
    }
  };

  const profileDirty =
    userName.trim() !== settings.userName ||
    userTitle.trim() !== settings.userTitle ||
    userBio.trim() !== settings.userBio;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = userName.trim();
    if (!trimmedName || savingProfile) return;
    setSavingProfile(true);
    try {
      const updated = await updateSettings({
        userName: trimmedName,
        userTitle: userTitle.trim() || settings.userTitle,
        userBio: userBio.trim() || settings.userBio,
      });
      if (updated) {
        showToast('Đã lưu thông tin đầu bếp!');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConfirmReset = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await resetWeeklyStats();
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <LayoutShell headerVariant="contextual" title="Cài đặt bếp" subtitle="">
      <main className="px-4 py-2 flex flex-col gap-6">
        {/* Identity Block */}
        <section
          aria-label="Tài khoản đầu bếp"
          className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 flex items-center gap-4 shadow-sm"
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

        {/* Group 0: Hồ sơ đầu bếp */}
        <section aria-label="Hồ sơ đầu bếp" className="flex flex-col gap-3">
          <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
            Hồ sơ đầu bếp
          </h2>

          <form
            onSubmit={handleSaveProfile}
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-3"
          >
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                Tên hiển thị
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Vd: Minh Anh"
                  required
                  className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5 min-h-[44px] font-body text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                Danh hiệu
                <input
                  type="text"
                  value={userTitle}
                  onChange={(e) => setUserTitle(e.target.value)}
                  placeholder="Vd: Mèo Tập Sự"
                  className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5 min-h-[44px] font-body text-sm"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
              Giới thiệu bản thân
              <textarea
                rows={2}
                value={userBio}
                onChange={(e) => setUserBio(e.target.value)}
                placeholder="Sở thích vào bếp của bạn..."
                className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5 font-body text-sm"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!profileDirty || savingProfile}
                className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2.5 min-h-[44px] font-label text-xs font-semibold shadow-sm disabled:opacity-45 transition-opacity"
              >
                {savingProfile ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
            </div>
          </form>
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
                onClick={() => void updateSettings({ darkMode: !settings.darkMode })}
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
                onClick={() => void updateSettings({ timerSound: !settings.timerSound })}
                className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors ${
                  settings.timerSound
                    ? 'justify-end bg-light-primary dark:bg-dark-primary'
                    : 'justify-start bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest dark:bg-dark-on-primary shadow-sm" />
              </button>
            </div>

            {/* Voice Enabled Toggle */}
            <div className="flex items-center justify-between gap-3 py-2 border-t border-light-surface-container dark:border-dark-surface-container-high">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary">
                  record_voice_over
                </span>
                <div className="flex flex-col">
                  <span className="font-title font-bold text-base text-light-on-surface dark:text-dark-on-surface">
                    Giọng đọc Mèo AI
                  </span>
                  <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Tự động đọc hướng dẫn khi rảnh tay
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.voiceEnabled}
                aria-label="Bật tắt giọng đọc Mèo AI"
                onClick={() => void updateSettings({ voiceEnabled: !settings.voiceEnabled })}
                className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors ${
                  settings.voiceEnabled
                    ? 'justify-end bg-light-primary dark:bg-dark-primary'
                    : 'justify-start bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest dark:bg-dark-on-primary shadow-sm" />
              </button>
            </div>
          </div>
        </section>

        {/* Group 2: Mèo Bếp AI (Gemini API Key - tuỳ chọn) */}
        <section
          aria-label="Mèo Bếp AI (Gemini API Key - tuỳ chọn)"
          className="flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface min-w-0">
              Mèo Bếp AI (Tuỳ chọn)
            </h2>
            <span
              className={`px-2.5 py-1 rounded-full font-label text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                savedGeminiKey
                  ? 'bg-light-tertiary/15 text-light-tertiary dark:bg-dark-tertiary/15 dark:text-dark-tertiary'
                  : 'bg-light-surface-container text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant'
              }`}
            >
              {savedGeminiKey ? 'Đã có khoá' : 'Ngoại tuyến'}
            </span>
          </div>

          <form
            onSubmit={handleSaveGeminiKey}
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-3"
          >
            <label
              htmlFor="gemini-api-key-input"
              className="flex flex-col gap-1.5 text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Gemini API Key
              <div className="flex items-center gap-2">
                <input
                  id="gemini-api-key-input"
                  type={showGeminiKey ? 'text' : 'password'}
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder="Dán khoá Gemini (AIza...)"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="flex-1 min-w-0 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5 min-h-[44px] font-mono text-sm text-light-on-surface dark:text-dark-on-surface"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((prev) => !prev)}
                  aria-label={showGeminiKey ? 'Ẩn Gemini API Key' : 'Hiện Gemini API Key'}
                  className="inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary active:scale-95 transition-transform shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showGeminiKey ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            <p className="font-body text-xs leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Khoá được lưu trực tiếp trong SQLite trên thiết bị iOS của bạn. Không cần khoá vẫn
              dùng tốt — Mèo Bếp vẫn trả lời ngoại tuyến dựa trên dữ liệu tủ lạnh và công thức sẵn
              có.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingGeminiKey || (!savedGeminiKey && !geminiKeyInput)}
                onClick={() => void handleClearGeminiKey()}
                className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant px-4 py-2 min-h-[44px] font-label text-xs font-semibold disabled:opacity-45 transition-opacity"
              >
                Xoá khoá
              </button>
              <button
                type="submit"
                disabled={savingGeminiKey || !geminiKeyDirty}
                className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2 min-h-[44px] font-label text-xs font-semibold shadow-sm disabled:opacity-45 transition-opacity"
              >
                {savingGeminiKey ? 'Đang lưu...' : 'Lưu khoá'}
              </button>
            </div>
          </form>
        </section>

        {/* Group 3: Thói quen vào bếp */}
        <section aria-label="Thói quen vào bếp" className="flex flex-col gap-3">
          <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
            Thói quen vào bếp
          </h2>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="flex flex-col gap-2 py-1">
              <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                Khẩu phần mặc định
              </span>
              <div className="grid grid-cols-3 gap-1.5 bg-light-surface-container-low dark:bg-dark-surface-container rounded-full p-1">
                {([1, 2, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => void updateSettings({ defaultServings: n })}
                    className={`px-3 py-2 min-h-[40px] rounded-full font-label text-xs font-semibold tabular-nums whitespace-nowrap text-center transition-colors ${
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
              <div className="flex flex-col gap-0.5">
                <label
                  htmlFor="daily-reminder-time"
                  className="font-body text-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  Nhắc vào bếp mỗi ngày
                </label>
                <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nhắc nhở thông báo iOS trên thiết bị
                </span>
              </div>
              <input
                id="daily-reminder-time"
                type="time"
                value={settings.dailyReminderTime}
                onChange={(e) => void updateSettings({ dailyReminderTime: e.target.value })}
                className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 min-h-[44px] font-mono text-sm font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-2 border-t border-light-surface-container dark:border-dark-surface-container-high">
              <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                Màn hình chào mừng
              </span>
              <button
                type="button"
                onClick={() => navigate('onboarding')}
                className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline px-3 py-2 min-h-[44px]"
              >
                Xem lại
              </button>
            </div>
          </div>
        </section>

        {/* Destructive Action Isolated at Bottom */}
        <section aria-label="Quản lý dữ liệu" className="pt-1 flex flex-col gap-3">
          <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
            Toàn bộ công thức, tủ lạnh và nhật ký được lưu an toàn bằng SQLite trên thiết bị iOS.
          </p>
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
                  disabled={resetting}
                  className="rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface py-2.5 font-label text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmReset()}
                  disabled={resetting}
                  className="rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error py-2.5 font-label text-xs font-semibold disabled:opacity-50"
                >
                  {resetting ? 'Đang đặt lại...' : 'Xác nhận đặt lại'}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </LayoutShell>
  );
};
