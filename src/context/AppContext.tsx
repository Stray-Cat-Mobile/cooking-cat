import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { apiClient, type AnswerQuizResponse } from '../api/client';
import { handleLocalRequest } from '../api/localStore';
import {
  CAT_CHEF_IMAGE,
  DEFAULT_SELECTED_INGREDIENTS,
  DEFAULT_USER_SETTINGS,
  INITIAL_FRIDGE_INGREDIENTS,
  INITIAL_JOURNAL_ENTRIES,
  INITIAL_MEAL_PLANS,
  INITIAL_SHOPPING_ITEMS,
  INITIAL_SKILLS,
  ONBOARDING_GOALS,
  RECIPES,
  SKILL_QUIZ,
} from '../data/kitchenData';
import { isNativeIos, syncIosDailyReminder, triggerHaptic } from '../utils/iosBridge';
import type {
  BootstrapResponse,
  ChatMessage,
  ExtendedUserSettings,
  IngredientOption,
  JournalEntry,
  MealPlanEntry,
  QuizState,
  Recipe,
  ScreenId,
  ShoppingItem,
  SkillLesson,
  StatsSummary,
  UserSettings,
} from '../types';

const INITIAL_WELCOME_CHAT: ChatMessage[] = [
  {
    id: 'welcome-1',
    role: 'model',
    text: 'Meo! Bạn cứ bấm micro để hỏi bằng giọng nói khi tay đang bận nấu nhé, mình sẽ trả lời và đọc to lại cho bạn nghe!',
  },
];

function buildFallbackSettings(): ExtendedUserSettings {
  return {
    ...DEFAULT_USER_SETTINGS,
    voiceEnabled: true,
    activeRecipeId: RECIPES[0]?.id ?? 'tamagoyaki',
    activeStepIndex: 0,
    geminiApiKey: '',
  };
}

function buildFallbackStats(): StatsSummary {
  const cookCounts: Record<string, number> = {};
  RECIPES.forEach((r) => {
    cookCounts[r.id] = r.defaultCookCount;
  });
  const totalDishes = Object.values(cookCounts).reduce((sum, count) => sum + count, 0);
  const now = new Date();
  const todayBarIndex = (now.getDay() + 6) % 7;
  return {
    cookCounts,
    totalCookedMonth: totalDishes,
    totalCookedAll: totalDishes,
    weeklyBarCounts: [0, 0, 0, 0, 0, 0, 0],
    todayBarIndex,
    streakDays: 0,
    savedMenusCount: INITIAL_MEAL_PLANS.length,
    plannedMenusCount: INITIAL_MEAL_PLANS.filter((p) => p.status === 'planned').length,
    currentMonthLabel: `Tháng ${now.getMonth() + 1}`,
    weeklyGoalTarget: 5,
    periods: {
      week: {
        dishes: 0,
        minutes: 0,
        fastDishes: 0,
        fastSharePercent: 0,
        bars: [0, 0, 0, 0, 0, 0, 0],
        barLabels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
        prevPeriodDiffPercent: 0,
      },
      month: {
        dishes: totalDishes,
        minutes: totalDishes * 12,
        fastDishes: totalDishes,
        fastSharePercent: 100,
        bars: [0, 0, 0, totalDishes],
        barLabels: ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4'],
      },
      all: {
        dishes: totalDishes,
        minutes: totalDishes * 12,
        fastDishes: totalDishes,
        fastSharePercent: 100,
        bars: [0, 0, 0, totalDishes],
        barLabels: ['T1', 'T2', 'T3', `T${now.getMonth() + 1}`],
      },
    },
  };
}

function buildFallbackQuizzes(): QuizState[] {
  return [
    {
      ...SKILL_QUIZ,
      selectedOptionIndex: null,
      answeredCorrect: false,
    },
  ];
}

export interface AppContextValue {
  isLoading: boolean;
  error: string | null;
  retryBootstrap: () => Promise<void>;
  screen: ScreenId;
  navigate: (next: ScreenId, options?: { recipeId?: string; stepIndex?: number }) => void;
  goBack: () => void;
  recipes: Recipe[];
  activeRecipe: Recipe;
  activeStepIndex: number;
  setActiveStepIndex: (idx: number) => void;
  settings: ExtendedUserSettings;
  onboardingGoals: string[];
  updateSettings: (patch: Partial<UserSettings>) => Promise<ExtendedUserSettings | null>;
  toggleGoal: (goal: string) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  fridgeOptions: IngredientOption[];
  selectedIngredients: string[];
  addFridgeIngredient: (label: string, selected?: boolean) => Promise<IngredientOption | null>;
  toggleFridgeIngredient: (id: string) => Promise<void>;
  deleteFridgeIngredient: (id: string) => Promise<boolean>;
  favorites: string[];
  toggleFavorite: (recipeId: string) => Promise<void>;
  stats: StatsSummary;
  cookCounts: Record<string, number>;
  totalCookedMonth: number;
  totalCookedAll: number;
  weeklyBarCounts: number[];
  streakDays: number;
  savedMenusCount: number;
  plannedMenusCount: number;
  logCookedRecipe: (
    recipeId: string,
    note?: string,
    rating?: 'Ngon xuất sắc' | 'Vừa miệng'
  ) => Promise<void>;
  saveSuggestedMenu: (
    title: string,
    recipeId: string,
    durationMinutes: number,
    whenLabel?: string
  ) => Promise<boolean>;
  shoppingItems: ShoppingItem[];
  toggleShoppingItem: (id: string) => Promise<void>;
  addShoppingItem: (
    name: string,
    group?: 'fresh' | 'pantry',
    amount?: string,
    fridgeKey?: string
  ) => Promise<ShoppingItem | null>;
  updateShoppingItem: (
    id: string,
    patch: Partial<Pick<ShoppingItem, 'name' | 'amount' | 'group' | 'checked'>>
  ) => Promise<ShoppingItem | null>;
  deleteShoppingItem: (id: string) => Promise<boolean>;
  clearCheckedShoppingItems: () => Promise<number>;
  syncPurchasedToFridge: () => number;
  addMissingIngredientsToShopping: (recipe: Recipe) => number;
  mealPlans: MealPlanEntry[];
  addMealPlan: (
    title: string,
    whenLabel: string,
    recipeId: string,
    durationMinutes: number,
    metaLabel?: string
  ) => Promise<MealPlanEntry | null>;
  updateMealPlan: (
    id: string,
    patch: Partial<
      Pick<MealPlanEntry, 'whenLabel' | 'title' | 'metaLabel' | 'status' | 'durationMinutes'>
    >
  ) => Promise<MealPlanEntry | null>;
  deleteMealPlan: (id: string) => Promise<boolean>;
  toggleMealPlanStatus: (id: string) => Promise<MealPlanEntry | null>;
  journalEntries: JournalEntry[];
  addJournalEntry: (payload: {
    recipeId?: string;
    title?: string;
    image?: string;
    durationMinutes?: number;
    ratingLabel?: 'Ngon xuất sắc' | 'Vừa miệng';
    note: string;
    timeLabel?: string;
    tags?: ('ngon' | 'nhanh')[];
  }) => Promise<JournalEntry | null>;
  updateJournalEntry: (
    id: string,
    patch: {
      ratingLabel?: 'Ngon xuất sắc' | 'Vừa miệng';
      note?: string;
      tags?: ('ngon' | 'nhanh')[];
    }
  ) => Promise<JournalEntry | null>;
  deleteJournalEntry: (id: string) => Promise<boolean>;
  skills: SkillLesson[];
  markSkillDone: (id: string) => Promise<void>;
  toggleSkillDone: (id: string) => Promise<void>;
  quizzes: QuizState[];
  quizAnsweredCorrect: boolean;
  setQuizAnsweredCorrect: (val: boolean) => void;
  answerQuiz: (quizId: string, optionIndex: number) => Promise<AnswerQuizResponse | null>;
  chatMessages: ChatMessage[];
  setChatMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  sendAiMessage: (question: string) => Promise<{ reply?: string; error?: string }>;
  clearAiMessages: () => Promise<void>;
  resetWeeklyStats: () => Promise<void>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [settings, setSettings] = useState<ExtendedUserSettings>(() => buildFallbackSettings());
  const [onboardingGoals, setOnboardingGoals] = useState<string[]>(ONBOARDING_GOALS);
  const [recipes, setRecipes] = useState<Recipe[]>(RECIPES);
  const [fridgeOptions, setFridgeOptions] = useState<IngredientOption[]>(INITIAL_FRIDGE_INGREDIENTS);
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>(
    DEFAULT_SELECTED_INGREDIENTS
  );
  const [favorites, setFavorites] = useState<string[]>(['tamagoyaki']);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(INITIAL_SHOPPING_ITEMS);
  const [mealPlans, setMealPlans] = useState<MealPlanEntry[]>(INITIAL_MEAL_PLANS);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(INITIAL_JOURNAL_ENTRIES);
  const [skills, setSkills] = useState<SkillLesson[]>(INITIAL_SKILLS);
  const [quizzes, setQuizzes] = useState<QuizState[]>(() => buildFallbackQuizzes());
  const [quizAnsweredCorrect, setQuizAnsweredCorrectState] = useState(false);
  const [stats, setStats] = useState<StatsSummary>(() => buildFallbackStats());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_WELCOME_CHAT);

  const [historyStack, setHistoryStack] = useState<ScreenId[]>(['home']);
  const [activeRecipeId, setActiveRecipeId] = useState<string>('tamagoyaki');
  const [activeStepIndex, setActiveStepIndexState] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const shoppingItemsRef = useRef(shoppingItems);
  shoppingItemsRef.current = shoppingItems;

  const selectedIngredientsRef = useRef(selectedIngredients);
  selectedIngredientsRef.current = selectedIngredients;

  const mealPlansRef = useRef(mealPlans);
  mealPlansRef.current = mealPlans;

  const skillsRef = useRef(skills);
  skillsRef.current = skills;

  const quizzesRef = useRef(quizzes);
  quizzesRef.current = quizzes;

  const chatMessagesRef = useRef(chatMessages);
  chatMessagesRef.current = chatMessages;

  const screen = historyStack[historyStack.length - 1] ?? 'home';

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const applyBootstrapData = useCallback((data: BootstrapResponse) => {
    const normalizedSettings: ExtendedUserSettings = {
      ...buildFallbackSettings(),
      ...data.settings,
      voiceEnabled: data.settings.voiceEnabled ?? true,
      activeRecipeId: data.settings.activeRecipeId || RECIPES[0]?.id || 'tamagoyaki',
      activeStepIndex: data.settings.activeStepIndex ?? 0,
      geminiApiKey: data.settings.geminiApiKey ?? '',
    };
    setSettings(normalizedSettings);
    syncIosDailyReminder(normalizedSettings.dailyReminderTime || null);
    setOnboardingGoals(data.onboardingGoals?.length ? data.onboardingGoals : ONBOARDING_GOALS);
    setRecipes(data.recipes?.length ? data.recipes : RECIPES);
    setFridgeOptions(data.fridgeOptions ?? []);
    setSelectedIngredients(data.selectedIngredients ?? []);
    setFavorites(data.favorites ?? []);
    setShoppingItems(data.shoppingItems ?? []);
    setMealPlans(data.mealPlans ?? []);
    setJournalEntries(data.journalEntries ?? []);
    setSkills(data.skills ?? []);
    setQuizzes(data.quizzes?.length ? data.quizzes : buildFallbackQuizzes());
    setQuizAnsweredCorrectState(Boolean(data.quizAnsweredCorrect));
    if (data.stats) {
      setStats(data.stats);
    }
    setChatMessages(data.chatMessages?.length ? data.chatMessages : INITIAL_WELCOME_CHAT);
    setActiveRecipeId(normalizedSettings.activeRecipeId);
    setActiveStepIndexState(normalizedSettings.activeStepIndex);
    setHistoryStack([normalizedSettings.hasCompletedOnboarding ? 'home' : 'onboarding']);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await apiClient.bootstrap();
      applyBootstrapData(data);
    } catch {
      // Offline-first fallback: never block iOS or browser preview with a server-connection error banner
      try {
        const localData = await handleLocalRequest<BootstrapResponse>('GET', '/api/bootstrap');
        applyBootstrapData(localData);
      } catch {
        // Keep initial in-memory defaults silently
      }
      if (!isNativeIos() && import.meta.env.VITE_API_BASE_URL) {
        setToastMessage('Đang dùng dữ liệu ngoại tuyến trên thiết bị.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [applyBootstrapData]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.darkMode]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>): Promise<ExtendedUserSettings | null> => {
      const previous = settingsRef.current;
      const optimistic: ExtendedUserSettings = { ...previous, ...patch };
      setSettings(optimistic);
      if (typeof patch.activeRecipeId === 'string') {
        setActiveRecipeId(patch.activeRecipeId);
      }
      if (typeof patch.activeStepIndex === 'number') {
        setActiveStepIndexState(patch.activeStepIndex);
      }

      try {
        const res = await apiClient.updateSettings(patch);
        setSettings(res.settings);
        setActiveRecipeId(res.settings.activeRecipeId);
        setActiveStepIndexState(res.settings.activeStepIndex);
        if (patch.dailyReminderTime !== undefined) {
          syncIosDailyReminder(res.settings.dailyReminderTime || null);
        }
        return res.settings;
      } catch (err) {
        setSettings(previous);
        setActiveRecipeId(previous.activeRecipeId);
        setActiveStepIndexState(previous.activeStepIndex);
        showToast(err instanceof Error ? err.message : 'Không thể lưu cài đặt.');
        return null;
      }
    },
    [showToast]
  );

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const scroller = document.querySelector<HTMLElement>('[data-scroll-container="true"]');
    if (scroller) {
      scroller.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>('[data-scroll-container="true"]')
        ?.scrollTo({ top: 0 });
    });
  }, []);

  const navigate = useCallback(
    (next: ScreenId, options?: { recipeId?: string; stepIndex?: number }) => {
      const settingsPatch: Partial<UserSettings> = {};
      if (options?.recipeId) {
        const stepIdx = options.stepIndex ?? 0;
        setActiveRecipeId(options.recipeId);
        setActiveStepIndexState(stepIdx);
        settingsPatch.activeRecipeId = options.recipeId;
        settingsPatch.activeStepIndex = stepIdx;
      } else if (typeof options?.stepIndex === 'number') {
        setActiveStepIndexState(options.stepIndex);
        settingsPatch.activeStepIndex = options.stepIndex;
      }

      setHistoryStack((prev) => {
        if (prev[prev.length - 1] === next) return prev;
        return [...prev.slice(-10), next];
      });
      scrollToTop();

      if (Object.keys(settingsPatch).length > 0) {
        void apiClient
          .updateSettings(settingsPatch)
          .then((res) => setSettings(res.settings))
          .catch(() => {
            // Non-blocking background sync of navigation state
          });
      }
    },
    [scrollToTop]
  );

  const goBack = useCallback(() => {
    setHistoryStack((prev) => {
      if (prev.length <= 1) return ['home'];
      return prev.slice(0, -1);
    });
    scrollToTop();
  }, [scrollToTop]);

  const setActiveStepIndex = useCallback((idx: number) => {
    const safeIdx = Math.max(0, Math.floor(idx));
    setActiveStepIndexState(safeIdx);
    void apiClient
      .updateSettings({ activeStepIndex: safeIdx })
      .then((res) => setSettings(res.settings))
      .catch(() => {
        // Non-blocking background sync of step index
      });
  }, []);

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.id === activeRecipeId) ?? recipes[0] ?? RECIPES[0],
    [recipes, activeRecipeId]
  );

  const toggleGoal = useCallback(
    async (goal: string) => {
      const currentGoals = settingsRef.current.goals;
      const exists = currentGoals.includes(goal);
      const nextGoals = exists
        ? currentGoals.filter((g) => g !== goal)
        : [...currentGoals, goal];
      await updateSettings({ goals: nextGoals });
    },
    [updateSettings]
  );

  const completeOnboarding = useCallback(async () => {
    await updateSettings({ hasCompletedOnboarding: true });
    navigate('home');
  }, [navigate, updateSettings]);

  const addFridgeIngredient = useCallback(
    async (label: string, selected = true): Promise<IngredientOption | null> => {
      const trimmed = label.trim();
      if (!trimmed) {
        showToast('Vui lòng nhập tên nguyên liệu.');
        return null;
      }
      try {
        const res = await apiClient.addFridgeIngredient(trimmed, selected);
        setFridgeOptions(res.fridgeOptions);
        setSelectedIngredients(res.selectedIngredients);
        showToast(`Đã thêm "${res.item.label}" vào tủ lạnh!`);
        return res.item;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể thêm nguyên liệu.');
        return null;
      }
    },
    [showToast]
  );

  const toggleFridgeIngredient = useCallback(
    async (id: string) => {
      triggerHaptic('light');
      const previousSelected = selectedIngredientsRef.current;
      const exists = previousSelected.includes(id);
      setSelectedIngredients(
        exists ? previousSelected.filter((item) => item !== id) : [...previousSelected, id]
      );
      try {
        const res = await apiClient.toggleFridgeIngredient(id);
        setFridgeOptions(res.fridgeOptions);
        setSelectedIngredients(res.selectedIngredients);
      } catch (err) {
        setSelectedIngredients(previousSelected);
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật tủ lạnh.');
      }
    },
    [showToast]
  );

  const deleteFridgeIngredient = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await apiClient.deleteFridgeIngredient(id);
        setFridgeOptions(res.fridgeOptions);
        setSelectedIngredients(res.selectedIngredients);
        showToast('Đã xóa nguyên liệu khỏi tủ lạnh.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể xóa nguyên liệu.');
        return false;
      }
    },
    [showToast]
  );

  const toggleFavorite = useCallback(
    async (recipeId: string) => {
      triggerHaptic('light');
      const previous = favorites;
      const exists = previous.includes(recipeId);
      setFavorites(exists ? previous.filter((id) => id !== recipeId) : [...previous, recipeId]);
      try {
        const res = await apiClient.toggleFavorite(recipeId);
        setFavorites(res.favorites);
      } catch (err) {
        setFavorites(previous);
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật yêu thích.');
      }
    },
    [favorites, showToast]
  );

  const logCookedRecipe = useCallback(
    async (
      recipeId: string,
      note?: string,
      rating: 'Ngon xuất sắc' | 'Vừa miệng' = 'Ngon xuất sắc'
    ) => {
      try {
        const res = await apiClient.logCookedRecipe({
          recipeId,
          note,
          ratingLabel: rating,
        });
        setStats(res.stats);
        setJournalEntries(res.journalEntries);
        setMealPlans(res.mealPlans);
        triggerHaptic('success');
        showToast(`Tuyệt vời! Mèo đã ghi nhận +1 món "${res.cookLog.recipeTitle}".`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể ghi nhận món đã nấu.');
      }
    },
    [showToast]
  );

  const resetWeeklyStats = useCallback(async () => {
    try {
      const res = await apiClient.resetWeeklyStats();
      setStats(res.stats);
      showToast('Đã đặt lại thống kê tuần này về 0.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể đặt lại thống kê tuần.');
    }
  }, [showToast]);

  const applyMealPlanResponse = useCallback(
    (res: { mealPlans: MealPlanEntry[]; savedMenusCount: number; plannedMenusCount: number }) => {
      setMealPlans(res.mealPlans);
      setStats((prev) => ({
        ...prev,
        savedMenusCount: res.savedMenusCount,
        plannedMenusCount: res.plannedMenusCount,
      }));
    },
    []
  );

  const saveSuggestedMenu = useCallback(
    async (
      title: string,
      recipeId: string,
      durationMinutes: number,
      whenLabel = 'Cuối tuần • Dự kiến'
    ): Promise<boolean> => {
      try {
        const res = await apiClient.createMealPlan({
          title,
          whenLabel,
          recipeId,
          durationMinutes,
          metaLabel: `${durationMinutes} phút • Đã lưu`,
          deduplicate: true,
        });
        applyMealPlanResponse(res);
        if (res.alreadyExists) {
          showToast(`Thực đơn "${title}" đã có trong lịch tuần rồi!`);
          return false;
        }
        showToast(`Đã lưu thực đơn "${title}" vào lịch tuần!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể lưu thực đơn.');
        return false;
      }
    },
    [applyMealPlanResponse, showToast]
  );

  const addMealPlan = useCallback(
    async (
      title: string,
      whenLabel: string,
      recipeId: string,
      durationMinutes: number,
      metaLabel?: string
    ): Promise<MealPlanEntry | null> => {
      try {
        const res = await apiClient.createMealPlan({
          title,
          whenLabel,
          recipeId,
          durationMinutes,
          metaLabel,
        });
        applyMealPlanResponse(res);
        showToast(`Đã thêm "${title}" vào thực đơn tuần!`);
        return res.mealPlan;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể thêm lịch bữa ăn.');
        return null;
      }
    },
    [applyMealPlanResponse, showToast]
  );

  const updateMealPlan = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<MealPlanEntry, 'whenLabel' | 'title' | 'metaLabel' | 'status' | 'durationMinutes'>
      >
    ): Promise<MealPlanEntry | null> => {
      try {
        const res = await apiClient.updateMealPlan(id, patch);
        applyMealPlanResponse(res);
        return res.mealPlan ?? null;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật thực đơn.');
        return null;
      }
    },
    [applyMealPlanResponse, showToast]
  );

  const deleteMealPlan = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await apiClient.deleteMealPlan(id);
        applyMealPlanResponse(res);
        showToast('Đã xóa món khỏi thực đơn tuần.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể xóa lịch bữa ăn.');
        return false;
      }
    },
    [applyMealPlanResponse, showToast]
  );

  const toggleMealPlanStatus = useCallback(
    async (id: string): Promise<MealPlanEntry | null> => {
      const current = mealPlansRef.current.find((p) => p.id === id);
      if (!current) return null;
      const nextStatus = current.status === 'completed' ? 'planned' : 'completed';
      return updateMealPlan(id, { status: nextStatus });
    },
    [updateMealPlan]
  );

  const toggleShoppingItem = useCallback(
    async (id: string) => {
      triggerHaptic('light');
      const previous = shoppingItemsRef.current;
      setShoppingItems(
        previous.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
      );
      try {
        const res = await apiClient.toggleShoppingItem(id);
        setShoppingItems(res.shoppingItems);
      } catch (err) {
        setShoppingItems(previous);
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật món đi chợ.');
      }
    },
    [showToast]
  );

  const addShoppingItem = useCallback(
    async (
      name: string,
      group: 'fresh' | 'pantry' = 'fresh',
      amount = '1 phần',
      fridgeKey?: string
    ): Promise<ShoppingItem | null> => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      try {
        const res = await apiClient.createShoppingItem({
          name: trimmed,
          group,
          amount: amount.trim() || '1 phần',
          fridgeKey,
        });
        setShoppingItems(res.shoppingItems);
        return res.item ?? null;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể thêm vào giỏ đi chợ.');
        return null;
      }
    },
    [showToast]
  );

  const updateShoppingItem = useCallback(
    async (
      id: string,
      patch: Partial<Pick<ShoppingItem, 'name' | 'amount' | 'group' | 'checked'>>
    ): Promise<ShoppingItem | null> => {
      try {
        const res = await apiClient.updateShoppingItem(id, patch);
        setShoppingItems(res.shoppingItems);
        return res.item ?? null;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật món đi chợ.');
        return null;
      }
    },
    [showToast]
  );

  const deleteShoppingItem = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await apiClient.deleteShoppingItem(id);
        setShoppingItems(res.shoppingItems);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể xóa món khỏi giỏ đi chợ.');
        return false;
      }
    },
    [showToast]
  );

  const clearCheckedShoppingItems = useCallback(async (): Promise<number> => {
    try {
      const res = await apiClient.clearCheckedShoppingItems();
      setShoppingItems(res.shoppingItems);
      showToast('Đã dọn sạch các món đã mua xong!');
      return res.deletedCount;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể dọn các món đã mua.');
      return 0;
    }
  }, [showToast]);

  const syncPurchasedToFridge = useCallback((): number => {
    const checkedItems = shoppingItemsRef.current.filter((i) => i.checked);
    if (checkedItems.length === 0) {
      showToast('Hãy đánh dấu ít nhất 1 món đã mua để chuyển vào tủ lạnh nhé!');
      return 0;
    }

    void apiClient
      .syncPurchasedToFridge()
      .then((res) => {
        setFridgeOptions(res.fridgeOptions);
        setSelectedIngredients(res.selectedIngredients);
        setShoppingItems(res.shoppingItems);
        showToast(`Đã cập nhật ${res.syncedCount} món vào tủ lạnh của bạn!`);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Không thể đồng bộ vào tủ lạnh.');
      });

    return checkedItems.length;
  }, [showToast]);

  const addMissingIngredientsToShopping = useCallback(
    (recipe: Recipe): number => {
      const selectedSet = new Set(selectedIngredientsRef.current);
      const missing = recipe.ingredients.filter(
        (ing) => ing.fridgeKey && !selectedSet.has(ing.fridgeKey)
      );

      void apiClient
        .addMissingIngredientsToShopping(recipe.id)
        .then((res) => {
          setShoppingItems(res.shoppingItems);
          if (res.missingCount === 0) {
            showToast('Bạn đã có đủ toàn bộ nguyên liệu chính trong tủ lạnh rồi!');
          } else if (res.addedCount === 0) {
            showToast('Các nguyên liệu còn thiếu đã có sẵn trong giỏ đi chợ rồi!');
          } else {
            showToast(`Đã thêm ${res.addedCount} nguyên liệu còn thiếu vào giỏ đi chợ!`);
          }
        })
        .catch((err) => {
          showToast(
            err instanceof Error ? err.message : 'Không thể thêm nguyên liệu thiếu vào giỏ.'
          );
        });

      return missing.length;
    },
    [showToast]
  );

  const addJournalEntry = useCallback(
    async (payload: {
      recipeId?: string;
      title?: string;
      image?: string;
      durationMinutes?: number;
      ratingLabel?: 'Ngon xuất sắc' | 'Vừa miệng';
      note: string;
      timeLabel?: string;
      tags?: ('ngon' | 'nhanh')[];
    }): Promise<JournalEntry | null> => {
      try {
        const res = await apiClient.createJournalEntry(payload);
        setJournalEntries(res.journalEntries);
        showToast('Đã lưu ghi chú vào nhật ký bữa ăn!');
        return res.journalEntry ?? null;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể lưu nhật ký.');
        return null;
      }
    },
    [showToast]
  );

  const updateJournalEntry = useCallback(
    async (
      id: string,
      patch: {
        ratingLabel?: 'Ngon xuất sắc' | 'Vừa miệng';
        note?: string;
        tags?: ('ngon' | 'nhanh')[];
      }
    ): Promise<JournalEntry | null> => {
      try {
        const res = await apiClient.updateJournalEntry(id, patch);
        setJournalEntries(res.journalEntries);
        showToast('Đã cập nhật nhật ký bữa ăn.');
        return res.journalEntry ?? null;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật nhật ký.');
        return null;
      }
    },
    [showToast]
  );

  const deleteJournalEntry = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await apiClient.deleteJournalEntry(id);
        setJournalEntries(res.journalEntries);
        showToast('Đã xóa mục nhật ký.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể xóa nhật ký.');
        return false;
      }
    },
    [showToast]
  );

  const markSkillDone = useCallback(
    async (id: string) => {
      const previous = skillsRef.current;
      setSkills(previous.map((s) => (s.id === id ? { ...s, done: true } : s)));
      try {
        const res = await apiClient.updateSkill(id, true);
        setSkills(res.skills);
      } catch (err) {
        setSkills(previous);
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật kỹ năng.');
      }
    },
    [showToast]
  );

  const toggleSkillDone = useCallback(
    async (id: string) => {
      const previous = skillsRef.current;
      setSkills(previous.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
      try {
        const res = await apiClient.toggleSkill(id);
        setSkills(res.skills);
      } catch (err) {
        setSkills(previous);
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật kỹ năng.');
      }
    },
    [showToast]
  );

  const answerQuiz = useCallback(
    async (quizId: string, optionIndex: number): Promise<AnswerQuizResponse | null> => {
      try {
        const res = await apiClient.answerQuiz(quizId, optionIndex);
        setQuizzes(res.quizzes);
        setQuizAnsweredCorrectState(res.quizAnsweredCorrect);
        triggerHaptic(res.isCorrect ? 'success' : 'warning');
        return res;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể lưu câu trả lời.');
        return null;
      }
    },
    [showToast]
  );

  const setQuizAnsweredCorrect = useCallback(
    (val: boolean) => {
      setQuizAnsweredCorrectState(val);
      if (val) {
        const firstQuiz = quizzesRef.current[0];
        if (firstQuiz) {
          const correctIdx = firstQuiz.options.findIndex((opt) => opt.isCorrect);
          if (correctIdx >= 0) {
            void answerQuiz(firstQuiz.id, correctIdx);
          }
        }
      }
    },
    [answerQuiz]
  );

  const sendAiMessage = useCallback(
    async (question: string): Promise<{ reply?: string; error?: string }> => {
      const trimmed = question.trim();
      if (!trimmed) {
        return { error: 'Vui lòng nhập câu hỏi cho Mèo Bếp nhé!' };
      }

      const currentHistory = chatMessagesRef.current
        .filter((m) => !m.isError)
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      const optimisticUserMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      setChatMessages((prev) => [...prev, optimisticUserMsg]);

      const currentStep = activeRecipe.steps[activeStepIndex];
      const fridgeLabels = fridgeOptions
        .filter((opt) => selectedIngredients.includes(opt.id))
        .map((opt) => opt.label);

      try {
        const res = await apiClient.sendAiChat({
          message: trimmed,
          history: currentHistory,
          activeRecipeTitle: activeRecipe.title,
          activeStepText: currentStep
            ? `Bước ${activeStepIndex + 1}: ${currentStep.title} — ${currentStep.desc}`
            : undefined,
          fridgeIngredients: fridgeLabels,
        });
        setChatMessages(res.messages);
        return { reply: res.reply };
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'Không thể kết nối tới máy chủ Mèo Bếp AI. Vui lòng thử lại.';
        setChatMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: 'model', text: errMsg, isError: true },
        ]);
        return { error: errMsg };
      }
    },
    [activeRecipe, activeStepIndex, fridgeOptions, selectedIngredients]
  );

  const clearAiMessages = useCallback(async () => {
    try {
      const res = await apiClient.clearAiMessages();
      setChatMessages(res.messages);
      showToast('Đã làm mới cuộc trò chuyện với Mèo Bếp AI.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa lịch sử trò chuyện.');
    }
  }, [showToast]);

  const value: AppContextValue = {
    isLoading,
    error,
    retryBootstrap: loadBootstrap,
    screen,
    navigate,
    goBack,
    recipes,
    activeRecipe,
    activeStepIndex,
    setActiveStepIndex,
    settings,
    onboardingGoals,
    updateSettings,
    toggleGoal,
    completeOnboarding,
    fridgeOptions,
    selectedIngredients,
    addFridgeIngredient,
    toggleFridgeIngredient,
    deleteFridgeIngredient,
    favorites,
    toggleFavorite,
    stats,
    cookCounts: stats.cookCounts,
    totalCookedMonth: stats.totalCookedMonth,
    totalCookedAll: stats.totalCookedAll,
    weeklyBarCounts: stats.weeklyBarCounts,
    streakDays: stats.streakDays,
    savedMenusCount: stats.savedMenusCount,
    plannedMenusCount: stats.plannedMenusCount,
    logCookedRecipe,
    saveSuggestedMenu,
    shoppingItems,
    toggleShoppingItem,
    addShoppingItem,
    updateShoppingItem,
    deleteShoppingItem,
    clearCheckedShoppingItems,
    syncPurchasedToFridge,
    addMissingIngredientsToShopping,
    mealPlans,
    addMealPlan,
    updateMealPlan,
    deleteMealPlan,
    toggleMealPlanStatus,
    journalEntries,
    addJournalEntry,
    updateJournalEntry,
    deleteJournalEntry,
    skills,
    markSkillDone,
    toggleSkillDone,
    quizzes,
    quizAnsweredCorrect,
    setQuizAnsweredCorrect,
    answerQuiz,
    chatMessages,
    setChatMessages,
    sendAiMessage,
    clearAiMessages,
    resetWeeklyStats,
    toastMessage,
    showToast,
  };

  return (
    <AppContext.Provider value={value}>
      {isLoading ? (
        <div className="min-h-screen bg-light-surface dark:bg-dark-surface flex flex-col items-center justify-center gap-3 p-6 text-center">
          <img
            src={CAT_CHEF_IMAGE}
            alt="Mèo Bếp Sakura"
            className="w-16 h-16 rounded-full object-cover border-2 border-light-primary/30 animate-pulse"
          />
          <p className="font-label text-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Đang mở Bếp Mèo Sakura...
          </p>
        </div>
      ) : (
        children
      )}
      <img src={CAT_CHEF_IMAGE} alt="" className="hidden" aria-hidden="true" />
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
