import React, { useEffect, useRef, useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';
import { speakVietnamese, stopSpeaking } from '../utils/audio';

const QUICK_PROMPTS = [
  'Thiếu hành lá thay bằng gì?',
  'Trứng cuộn bị rách làm sao?',
  'Đọc lại bước đang nấu',
  'Gợi ý món từ tủ lạnh của mình',
];

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  results: {
    0: SpeechRecognitionResult;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

export const AiAssistantScreen: React.FC = () => {
  const {
    activeRecipe,
    activeStepIndex,
    fridgeOptions,
    selectedIngredients,
    chatMessages,
    setChatMessages,
  } = useApp();

  const [input, setInput] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [statusText, setStatusText] = useState('Sẵn sàng nghe & đọc');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isLoading]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const currentStep = activeRecipe.steps[activeStepIndex];
  const fridgeLabels = fridgeOptions
    .filter((opt) => selectedIngredients.includes(opt.id))
    .map((opt) => opt.label);

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || isLoading) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user' as const, text: question };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setInput('');
    setIsLoading(true);
    setStatusText('Mèo đang suy nghĩ...');

    try {
      const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
      const res = await fetch(`${apiBase}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: question,
          history: chatMessages.filter((m) => !m.isError).slice(-6),
          activeRecipeTitle: activeRecipe.title,
          activeStepText: currentStep
            ? `Bước ${activeStepIndex + 1}: ${currentStep.title} — ${currentStep.desc}`
            : undefined,
          fridgeIngredients: fridgeLabels,
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };

      if (!res.ok || !data.reply) {
        const errMsg =
          data.error || 'Mèo Bếp AI gặp chút trục trặc kết nối, bạn thử lại nhé!';
        setChatMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: 'model', text: errMsg, isError: true },
        ]);
        setStatusText('Chưa kết nối được AI');
        return;
      }

      setChatMessages((prev) => [
        ...prev,
        { id: `m-${Date.now()}`, role: 'model', text: data.reply! },
      ]);
      setStatusText('Sẵn sàng nghe & đọc');
      if (voiceEnabled) {
        speakVietnamese(data.reply);
      }
    } catch {
      const errMsg = 'Không thể kết nối tới máy chủ Mèo Bếp AI. Vui lòng kiểm tra mạng và thử lại.';
      setChatMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'model', text: errMsg, isError: true },
      ]);
      setStatusText('Lỗi kết nối mạng');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `v-${Date.now()}`,
          role: 'model',
          text: 'Trình duyệt này chưa hỗ trợ thu âm giọng nói trực tiếp, bạn gõ câu hỏi giúp Mèo nhé!',
        },
      ]);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      setIsListening(true);
      setStatusText('Đang nghe bạn nói...');

      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript || '';
        setIsListening(false);
        setStatusText('Sẵn sàng nghe & đọc');
        if (transcript.trim()) {
          void sendQuestion(transcript);
        }
      };

      rec.onerror = () => {
        setIsListening(false);
        setStatusText('Không nghe rõ, thử lại nhé');
      };

      rec.onend = () => {
        setIsListening(false);
      };

      rec.start();
    } catch {
      setIsListening(false);
      setStatusText('Không thể bật micro');
    }
  };

  return (
    <LayoutShell
      headerVariant="contextual"
      title="Trợ lý Mèo AI"
      subtitle={statusText}
      rightSlot={
        <button
          type="button"
          aria-pressed={voiceEnabled}
          aria-label="Bật tắt giọng đọc câu trả lời"
          onClick={() => {
            const next = !voiceEnabled;
            setVoiceEnabled(next);
            if (!next) stopSpeaking();
          }}
          className={`inline-flex items-center justify-center w-10 h-10 rounded-full shadow-sm transition-colors ${
            voiceEnabled
              ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
              : 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">
            {voiceEnabled ? 'volume_up' : 'volume_off'}
          </span>
        </button>
      }
    >
      <main className="flex-1 px-4 lg:px-0 py-3 flex flex-col gap-4 min-h-[calc(100vh-140px)]">
        {/* Context Info Strip */}
        <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-label font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
            Đang nấu: <strong className="text-light-primary dark:text-dark-primary">{activeRecipe.title}</strong>
          </span>
          <span className="font-label font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 tabular-nums">
            {fridgeLabels.length} nguyên liệu sẵn có
          </span>
        </div>

        {/* Quick Starter Prompts */}
        <section aria-label="Câu hỏi gợi ý nhanh" className="flex flex-wrap items-center gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendQuestion(prompt)}
              className="rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface px-3.5 py-2 min-h-[36px] font-label text-xs font-semibold hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors"
            >
              {prompt}
            </button>
          ))}
        </section>

        {/* Chat Messages */}
        <section
          aria-label="Hội thoại với Mèo AI"
          className="flex-1 flex flex-col gap-4 py-2 overflow-y-auto"
        >
          {chatMessages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary rounded-2xl px-4 py-2.5 shadow-sm max-w-[82%] font-body text-sm text-pretty">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex items-start gap-2.5">
                <SafeImage
                  src={CAT_CHEF_IMAGE}
                  alt="Mèo đầu bếp Sakura"
                  fallbackIcon="pets"
                  className="w-10 h-10 rounded-full object-cover shrink-0 border border-light-surface-container-lowest dark:border-dark-surface-container-high shadow-sm"
                />
                <div
                  className={`rounded-2xl p-4 shadow-sm flex flex-col gap-1.5 max-w-[82%] ${
                    msg.isError
                      ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`font-label text-[11px] font-semibold ${
                        msg.isError
                          ? 'text-light-error dark:text-dark-error'
                          : 'text-light-primary dark:text-dark-primary'
                      }`}
                    >
                      Mèo Bếp AI
                    </span>
                    {!msg.isError && (
                      <button
                        type="button"
                        onClick={() => speakVietnamese(msg.text)}
                        aria-label="Nghe lại câu trả lời"
                        className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary"
                      >
                        <span className="material-symbols-outlined text-[16px]">volume_up</span>
                      </button>
                    )}
                  </div>
                  <p className="font-body text-sm text-pretty">{msg.text}</p>
                </div>
              </div>
            )
          )}

          {isLoading && (
            <div className="flex items-start gap-2.5">
              <SafeImage
                src={CAT_CHEF_IMAGE}
                alt="Mèo đầu bếp đang suy nghĩ"
                fallbackIcon="pets"
                className="w-10 h-10 rounded-full object-cover shrink-0"
              />
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl px-4 py-3 shadow-sm font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Meo... chờ mình một xíu nhé!
              </div>
            </div>
          )}
          <div ref={listEndRef} />
        </section>

        {/* Voice & Text Composer */}
        <section
          aria-label="Gửi câu hỏi bằng giọng nói hoặc chữ"
          className="mt-auto pt-2 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label="Nói câu hỏi bằng giọng nói"
            className={`inline-flex items-center justify-center w-11 h-11 rounded-full shadow-sm transition-colors shrink-0 ${
              isListening
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'bg-sakura-petal text-light-primary hover:bg-light-primary hover:text-light-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">mic</span>
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void sendQuestion(input);
            }}
            placeholder="Hỏi Mèo Bếp hoặc bấm micro..."
            aria-label="Nhập câu hỏi nấu ăn"
            className="flex-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 min-h-[44px] font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
          />

          <button
            type="button"
            disabled={isLoading || !input.trim()}
            onClick={() => void sendQuestion(input)}
            aria-label="Gửi câu hỏi"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm hover:bg-light-primary-container active:scale-95 transition-transform disabled:opacity-50 shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]">send</span>
          </button>
        </section>
      </main>
    </LayoutShell>
  );
};
