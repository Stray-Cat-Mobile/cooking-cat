import React, { useState } from 'react';
import { LayoutShell } from '../components/LayoutShell';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { CAT_CHEF_IMAGE } from '../data/kitchenData';

export const BeginnerSkillsScreen: React.FC = () => {
  const { skills, toggleSkillDone, quizzes, answerQuiz, recipes, navigate } = useApp();
  const [submittingQuizId, setSubmittingQuizId] = useState<string | null>(null);

  const doneCount = skills.filter((s) => s.done).length;
  const pct = skills.length > 0 ? Math.round((doneCount / skills.length) * 100) : 0;

  const easyPracticeRecipe =
    recipes.find((r) => r.difficulty === 'Siêu dễ') ??
    [...recipes].sort((a, b) => a.durationMinutes - b.durationMinutes)[0];

  const handleAnswerQuiz = async (quizId: string, optionIndex: number) => {
    if (submittingQuizId === quizId) return;
    setSubmittingQuizId(quizId);
    try {
      await answerQuiz(quizId, optionIndex);
    } finally {
      setSubmittingQuizId(null);
    }
  };

  return (
    <LayoutShell headerVariant="main" title="Bếp Mèo Sakura" subtitle="Học nấu thật đơn giản">
      <main className="px-4 py-2 flex flex-col gap-6">
        {/* Beginner Intro & Progress Banner */}
        <section
          aria-label="Tiến độ kỹ năng cơ bản"
          className="bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-3xl p-4 sm:p-5 flex flex-col gap-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3.5 min-w-0">
              <SafeImage
                src={CAT_CHEF_IMAGE}
                alt="Chú mèo đầu bếp hướng dẫn"
                fallbackIcon="pets"
                className="w-14 h-14 rounded-full object-cover shrink-0 border-2 border-light-surface-container-lowest dark:border-dark-surface-container-high shadow-sm"
              />
              <div className="flex flex-col gap-0.5 min-w-0">
                <h1 className="font-display font-bold text-[22px] leading-7 text-light-on-surface dark:text-dark-on-surface text-balance">
                  {skills.length} mẹo nấu ăn dễ nhất
                </h1>
                <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Nắm {skills.length} bước nền tảng này, bạn tự tin nấu 80% món cơm nhà.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {easyPracticeRecipe && (
                <button
                  type="button"
                  onClick={() => navigate('recipe', { recipeId: easyPracticeRecipe.id })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container px-3.5 py-2 min-h-[40px] font-label text-xs font-semibold text-light-primary dark:text-dark-primary shadow-sm hover:bg-light-surface-container whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">skillet</span>
                  <span>Thực hành món dễ</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('ai')}
                className="inline-flex items-center gap-1.5 rounded-full bg-sakura-petal px-3.5 py-2 min-h-[40px] font-label text-xs font-semibold text-light-primary shadow-sm hover:opacity-90 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">smart_toy</span>
                <span>Hỏi Mèo AI</span>
              </button>
            </div>
          </div>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Tiến độ của bạn
              </span>
              <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                {doneCount}/{skills.length} kỹ năng
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </section>

        {/* Bite-sized Skill Cards */}
        <section aria-label="Danh sách kỹ năng nền tảng" className="flex flex-col gap-3">
          <h2 className="font-headline font-bold text-lg text-light-on-surface dark:text-dark-on-surface">
            Bài học 2 phút
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {skills.map((skill) => (
              <article
                key={skill.id}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3"
              >
                <div className="flex flex-col gap-2.5">
                  <header className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${skill.accentBg} ${skill.accentText}`}
                      >
                        <span className="material-symbols-outlined text-[20px] material-symbols-filled">
                          {skill.icon}
                        </span>
                      </div>
                      <h3 className="font-title font-bold text-base leading-snug text-pretty text-light-on-surface dark:text-dark-on-surface">
                        {skill.title}
                      </h3>
                    </div>
                    <span
                      className={`font-label text-[11px] font-semibold shrink-0 tabular-nums ${
                        skill.done
                          ? 'text-light-tertiary dark:text-dark-tertiary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {skill.done ? 'Đã nắm' : skill.durationLabel}
                    </span>
                  </header>

                  <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                    {skill.desc}
                  </p>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    aria-pressed={skill.done}
                    onClick={() => void toggleSkillDone(skill.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 min-h-[40px] shadow-sm transition-colors font-label text-xs font-semibold ${
                      skill.done
                        ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-tertiary dark:text-dark-tertiary border border-light-tertiary/30 dark:border-dark-tertiary/30 hover:bg-light-surface-container-high'
                        : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[16px] ${
                        skill.done ? 'material-symbols-filled' : ''
                      }`}
                      aria-hidden="true"
                    >
                      {skill.done ? 'check_circle' : 'check'}
                    </span>
                    <span>{skill.done ? 'Đã hiểu · Bỏ đánh dấu' : 'Đánh dấu đã hiểu'}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Mini Quick Quizzes */}
        {quizzes.map((quiz) => {
          const selectedIdx = quiz.selectedOptionIndex;
          const selectedOpt =
            selectedIdx !== null && selectedIdx !== undefined && selectedIdx >= 0
              ? quiz.options[selectedIdx]
              : null;
          const feedback = selectedOpt
            ? selectedOpt.isCorrect
              ? quiz.correctFeedback
              : quiz.wrongFeedback
            : null;
          const isCorrectAnswer = Boolean(selectedOpt?.isCorrect);

          return (
            <section
              key={quiz.id}
              aria-label="Câu hỏi nhỏ từ Mèo Bếp"
              className="bg-light-surface-container dark:bg-dark-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3"
            >
              <span className="font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary">
                Thử tài nhanh
              </span>
              <h3 className="font-headline font-bold text-base text-light-on-surface dark:text-dark-on-surface text-balance">
                {quiz.question}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {quiz.options.map((opt, idx) => {
                  const isPicked = selectedIdx === idx;
                  const isCorrectPicked = isPicked && opt.isCorrect;
                  const isWrongPicked = isPicked && !opt.isCorrect;
                  return (
                    <button
                      key={`${quiz.id}-${idx}`}
                      type="button"
                      aria-pressed={isPicked}
                      disabled={submittingQuizId === quiz.id}
                      onClick={() => void handleAnswerQuiz(quiz.id, idx)}
                      className={`rounded-full px-4 py-2.5 min-h-[44px] font-label text-xs font-semibold shadow-sm transition-colors disabled:opacity-60 ${
                        isCorrectPicked
                          ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                          : isWrongPicked
                            ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {feedback && (
                <p
                  className={`font-body text-xs text-pretty ${
                    isCorrectAnswer
                      ? 'text-light-tertiary dark:text-dark-tertiary'
                      : 'text-light-error dark:text-dark-error'
                  }`}
                >
                  {feedback}
                </p>
              )}
            </section>
          );
        })}
      </main>
    </LayoutShell>
  );
};
