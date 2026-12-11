import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  CAT_CHEF_IMAGE,
  DEFAULT_SELECTED_INGREDIENTS,
  DEFAULT_USER_SETTINGS,
  INITIAL_FRIDGE_INGREDIENTS,
  INITIAL_JOURNAL_ENTRIES,
  INITIAL_MEAL_PLANS,
  INITIAL_SHOPPING_ITEMS,
  INITIAL_SKILLS,
  RECIPES,
} from '../data/kitchenData';
import {
  ChatMessage,
  IngredientOption,
  JournalEntry,
  MealPlanEntry,
  Recipe,
  ScreenId,
  ShoppingItem,
  SkillLesson,
  UserSettings,
} from '../types';

const STORAGE_KEY = 'bep_meo_sakura_state_v1';

interface PersistedState {
  settings: UserSettings;
  fridgeOptions: IngredientOption[];
  selectedIngredients: string[];
  favorites: string[];
  cookCounts: Record<string, number>;
  weeklyBarCounts: number[];
  streakDays: number;
  savedMenusCount: number;
  shoppingItems: ShoppingItem[];
  mealPlans: MealPlanEntry[];
  journalEntries: JournalEntry[];
  skills: SkillLesson[];
  quizAnsweredCorrect: boolean;
}

function buildInitialPersistedState(): PersistedState {
  const defaultCounts: Record<string, number> = {};
  RECIPES.forEach((r) => {
    defaultCounts[r.id] = r.defaultCookCount;
  });
  return {
    settings: DEFAULT_USER_SETTINGS,
    fridgeOptions: INITIAL_FRIDGE_INGREDIENTS,
    selectedIngredients: DEFAULT_SELECTED_INGREDIENTS,
    favorites: ['tamagoyaki'],
    cookCounts: defaultCounts,
    weeklyBarCounts: [1, 0, 2, 1, 1, 0, 0],
    streakDays: 4,
    savedMenusCount: 4,
    shoppingItems: INITIAL_SHOPPING_ITEMS,
    mealPlans: INITIAL_MEAL_PLANS,
    journalEntries: INITIAL_JOURNAL_ENTRIES,
    skills: INITIAL_SKILLS,
    quizAnsweredCorrect: false,
  };
}

function loadState(): PersistedState {
  const fallback = buildInitialPersistedState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...fallback,
      ...parsed,
      settings: { ...fallback.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return fallback;
  }
}

interface AppContextValue {
  screen: ScreenId;
  navigate: (next: ScreenId, options?: { recipeId?: string; stepIndex?: number }) => void;
  goBack: () => void;
  activeRecipe: Recipe;
  activeStepIndex: number;
  setActiveStepIndex: (idx: number) => void;
  settings: UserSettings;
  updateSettings: (patch: Partial<UserSettings>) => void;
  toggleGoal: (goal: string) => void;
  completeOnboarding: () => void;
  fridgeOptions: IngredientOption[];
  selectedIngredients: string[];
  toggleFridgeIngredient: (id: string) => void;
  favorites: string[];
  toggleFavorite: (recipeId: string) => void;
  cookCounts: Record<string, number>;
  totalCookedMonth: number;
  weeklyBarCounts: number[];
  streakDays: number;
  savedMenusCount: number;
  logCookedRecipe: (recipeId: string, note?: string, rating?: 'Ngon xuất sắc' | 'Vừa miệng') => void;
  saveSuggestedMenu: (title: string, recipeId: string, durationMinutes: number) => void;
  shoppingItems: ShoppingItem[];
  toggleShoppingItem: (id: string) => void;
  addShoppingItem: (name: string, group?: 'fresh' | 'pantry', amount?: string) => void;
  clearCheckedShoppingItems: () => void;
  syncPurchasedToFridge: () => number;
  addMissingIngredientsToShopping: (recipe: Recipe) => number;
  mealPlans: MealPlanEntry[];
  addMealPlan: (title: string, whenLabel: string, recipeId: string, durationMinutes: number) => void;
  journalEntries: JournalEntry[];
  skills: SkillLesson[];
  markSkillDone: (id: string) => void;
  quizAnsweredCorrect: boolean;
  setQuizAnsweredCorrect: (val: boolean) => void;
  chatMessages: ChatMessage[];
  setChatMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  resetWeeklyStats: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [historyStack, setHistoryStack] = useState<ScreenId[]>(() => [
    loadState().settings.hasCompletedOnboarding ? 'home' : 'onboarding',
  ]);
  const [activeRecipeId, setActiveRecipeId] = useState<string>('tamagoyaki');
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'model',
      text: 'Meo! Bạn cứ bấm micro để hỏi bằng giọng nói khi tay đang bận nấu nhé, mình sẽ trả lời và đọc to lại cho bạn nghe!',
    },
  ]);

  const screen = historyStack[historyStack.length - 1] ?? 'home';

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.darkMode]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const navigate = (next: ScreenId, options?: { recipeId?: string; stepIndex?: number }) => {
    if (options?.recipeId) {
      setActiveRecipeId(options.recipeId);
      setActiveStepIndex(options.stepIndex ?? 0);
    } else if (typeof options?.stepIndex === 'number') {
      setActiveStepIndex(options.stepIndex);
    }
    setHistoryStack((prev) => {
      if (prev[prev.length - 1] === next) return prev;
      return [...prev.slice(-10), next];
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setHistoryStack((prev) => {
      if (prev.length <= 1) return ['home'];
      return prev.slice(0, -1);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeRecipe = useMemo(
    () => RECIPES.find((r) => r.id === activeRecipeId) ?? RECIPES[0],
    [activeRecipeId]
  );

  const updateSettings = (patch: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const toggleGoal = (goal: string) => {
    setState((prev) => {
      const exists = prev.settings.goals.includes(goal);
      const nextGoals = exists
        ? prev.settings.goals.filter((g) => g !== goal)
        : [...prev.settings.goals, goal];
      return {
        ...prev,
        settings: { ...prev.settings, goals: nextGoals },
      };
    });
  };

  const completeOnboarding = () => {
    updateSettings({ hasCompletedOnboarding: true });
    navigate('home');
  };

  const toggleFridgeIngredient = (id: string) => {
    setState((prev) => {
      const exists = prev.selectedIngredients.includes(id);
      return {
        ...prev,
        selectedIngredients: exists
          ? prev.selectedIngredients.filter((item) => item !== id)
          : [...prev.selectedIngredients, id],
      };
    });
  };

  const toggleFavorite = (recipeId: string) => {
    setState((prev) => {
      const exists = prev.favorites.includes(recipeId);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((id) => id !== recipeId)
          : [...prev.favorites, recipeId],
      };
    });
  };

  const logCookedRecipe = (
    recipeId: string,
    note?: string,
    rating: 'Ngon xuất sắc' | 'Vừa miệng' = 'Ngon xuất sắc'
  ) => {
    const recipe = RECIPES.find((r) => r.id === recipeId) ?? RECIPES[0];
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    setState((prev) => {
      const nextCounts = {
        ...prev.cookCounts,
        [recipe.id]: (prev.cookCounts[recipe.id] ?? recipe.defaultCookCount) + 1,
      };
      const nextBars = [...prev.weeklyBarCounts];
      nextBars[4] = (nextBars[4] ?? 1) + 1;

      const tags: ('ngon' | 'nhanh')[] = [];
      if (rating === 'Ngon xuất sắc') tags.push('ngon');
      if (recipe.durationMinutes <= 15) tags.push('nhanh');

      const newJournal: JournalEntry = {
        id: `j-${Date.now()}`,
        recipeId: recipe.id,
        title: recipe.title,
        image: recipe.image,
        timeLabel: `Hôm nay • ${hh}:${mm}`,
        durationMinutes: recipe.durationMinutes,
        ratingLabel: rating,
        note:
          note?.trim() ||
          `Vừa hoàn thành món ${recipe.title} theo hướng dẫn của Mèo Bếp Sakura!`,
        tags,
      };

      const nextPlans = prev.mealPlans.map((p) =>
        p.recipeId === recipe.id && p.status === 'planned'
          ? { ...p, status: 'completed' as const, whenLabel: `Hôm nay • ${hh}:${mm}` }
          : p
      );

      return {
        ...prev,
        cookCounts: nextCounts,
        weeklyBarCounts: nextBars,
        journalEntries: [newJournal, ...prev.journalEntries],
        mealPlans: nextPlans,
      };
    });
    showToast(`Tuyệt vời! Mèo đã ghi nhận +1 món "${recipe.title}".`);
  };

  const saveSuggestedMenu = (title: string, recipeId: string, durationMinutes: number) => {
    setState((prev) => ({
      ...prev,
      savedMenusCount: prev.savedMenusCount + 1,
      mealPlans: [
        {
          id: `plan-${Date.now()}`,
          whenLabel: 'Cuối tuần • Dự kiến',
          title,
          metaLabel: `${durationMinutes} phút • Đã lưu`,
          status: 'planned',
          recipeId,
          durationMinutes,
        },
        ...prev.mealPlans,
      ],
    }));
    showToast(`Đã lưu thực đơn "${title}" vào lịch tuần!`);
  };

  const addMealPlan = (
    title: string,
    whenLabel: string,
    recipeId: string,
    durationMinutes: number
  ) => {
    setState((prev) => ({
      ...prev,
      savedMenusCount: prev.savedMenusCount + 1,
      mealPlans: [
        {
          id: `plan-${Date.now()}`,
          whenLabel,
          title,
          metaLabel: `${durationMinutes} phút • Dự kiến`,
          status: 'planned',
          recipeId,
          durationMinutes,
        },
        ...prev.mealPlans,
      ],
    }));
    showToast(`Đã thêm "${title}" vào thực đơn tuần!`);
  };

  const toggleShoppingItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      ),
    }));
  };

  const addShoppingItem = (
    name: string,
    group: 'fresh' | 'pantry' = 'fresh',
    amount = '1 phần'
  ) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      shoppingItems: [
        ...prev.shoppingItems,
        {
          id: `shop-${Date.now()}`,
          name: trimmed,
          amount,
          group,
          checked: false,
        },
      ],
    }));
  };

  const clearCheckedShoppingItems = () => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.filter((item) => !item.checked),
    }));
    showToast('Đã dọn sạch các món đã mua xong!');
  };

  const syncPurchasedToFridge = () => {
    const checkedItems = state.shoppingItems.filter((i) => i.checked);
    if (checkedItems.length === 0) {
      showToast('Hãy đánh dấu ít nhất 1 món đã mua để chuyển vào tủ lạnh nhé!');
      return 0;
    }

    setState((prev) => {
      const nextOptions = [...prev.fridgeOptions];
      const nextSelected = new Set(prev.selectedIngredients);

      checkedItems.forEach((item) => {
        if (item.fridgeKey) {
          nextSelected.add(item.fridgeKey);
        } else {
          const slug = item.name
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
          const id = slug || `custom-${Date.now()}`;
          if (!nextOptions.some((opt) => opt.id === id)) {
            nextOptions.push({ id, label: item.name, isCustom: true });
          }
          nextSelected.add(id);
        }
      });

      return {
        ...prev,
        fridgeOptions: nextOptions,
        selectedIngredients: Array.from(nextSelected),
      };
    });

    showToast(`Đã cập nhật ${checkedItems.length} món vào tủ lạnh của bạn!`);
    return checkedItems.length;
  };

  const addMissingIngredientsToShopping = (recipe: Recipe) => {
    const missing = recipe.ingredients.filter(
      (ing) => ing.fridgeKey && !state.selectedIngredients.includes(ing.fridgeKey)
    );
    if (missing.length === 0) {
      showToast('Bạn đã có đủ toàn bộ nguyên liệu chính trong tủ lạnh rồi!');
      return 0;
    }
    setState((prev) => {
      const existingNames = new Set(prev.shoppingItems.map((s) => s.name.toLowerCase()));
      const additions: ShoppingItem[] = missing
        .filter((m) => !existingNames.has(m.name.toLowerCase()))
        .map((m, i) => ({
          id: `shop-missing-${Date.now()}-${i}`,
          name: m.name,
          amount: `${m.amount} ${m.unit}`,
          group: 'fresh',
          checked: false,
          fridgeKey: m.fridgeKey,
        }));
      return {
        ...prev,
        shoppingItems: [...prev.shoppingItems, ...additions],
      };
    });
    showToast(`Đã thêm ${missing.length} nguyên liệu còn thiếu vào giỏ đi chợ!`);
    return missing.length;
  };

  const markSkillDone = (id: string) => {
    setState((prev) => ({
      ...prev,
      skills: prev.skills.map((s) => (s.id === id ? { ...s, done: true } : s)),
    }));
  };

  const setQuizAnsweredCorrect = (val: boolean) => {
    setState((prev) => ({ ...prev, quizAnsweredCorrect: val }));
  };

  const resetWeeklyStats = () => {
    setState((prev) => ({
      ...prev,
      weeklyBarCounts: [0, 0, 0, 0, 0, 0, 0],
      streakDays: 0,
    }));
    showToast('Đã đặt lại thống kê tuần này về 0.');
  };

  const totalCookedMonth = useMemo(() => {
    return Object.values(state.cookCounts).reduce((sum, count) => sum + count, 0);
  }, [state.cookCounts]);

  const value: AppContextValue = {
    screen,
    navigate,
    goBack,
    activeRecipe,
    activeStepIndex,
    setActiveStepIndex,
    settings: state.settings,
    updateSettings,
    toggleGoal,
    completeOnboarding,
    fridgeOptions: state.fridgeOptions,
    selectedIngredients: state.selectedIngredients,
    toggleFridgeIngredient,
    favorites: state.favorites,
    toggleFavorite,
    cookCounts: state.cookCounts,
    totalCookedMonth,
    weeklyBarCounts: state.weeklyBarCounts,
    streakDays: state.streakDays,
    savedMenusCount: state.savedMenusCount,
    logCookedRecipe,
    saveSuggestedMenu,
    shoppingItems: state.shoppingItems,
    toggleShoppingItem,
    addShoppingItem,
    clearCheckedShoppingItems,
    syncPurchasedToFridge,
    addMissingIngredientsToShopping,
    mealPlans: state.mealPlans,
    addMealPlan,
    journalEntries: state.journalEntries,
    skills: state.skills,
    markSkillDone,
    quizAnsweredCorrect: state.quizAnsweredCorrect,
    setQuizAnsweredCorrect,
    chatMessages,
    setChatMessages,
    resetWeeklyStats,
    toastMessage,
    showToast,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <img src={CAT_CHEF_IMAGE} alt="" className="hidden" aria-hidden="true" />
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
