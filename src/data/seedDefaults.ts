import type {
  ChatMessage,
  CookLogEntry,
  ExtendedUserSettings,
  IngredientOption,
  JournalEntry,
  MealPlanEntry,
  QuizState,
  Recipe,
  ShoppingItem,
  SkillLesson,
} from '../types';
import {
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
} from './kitchenData';

export const DEFAULT_FAVORITES: string[] = ['tamagoyaki'];

export const INITIAL_AI_WELCOME_MESSAGE =
  'Meo! Bạn cứ bấm micro để hỏi bằng giọng nói khi tay đang bận nấu nhé, mình sẽ trả lời và đọc to lại cho bạn nghe!';

export interface SeedCookPlanItem {
  recipeId: string;
  daysAgo: number;
  hour: number;
}

export const INITIAL_COOK_PLAN: SeedCookPlanItem[] = [
  // 4-day streak ending today (5 dishes)
  { recipeId: 'tamagoyaki', daysAgo: 0, hour: 18 },
  { recipeId: 'tomato-egg', daysAgo: 1, hour: 12 },
  { recipeId: 'fried-rice', daysAgo: 2, hour: 19 },
  { recipeId: 'tomato-egg', daysAgo: 2, hour: 12 },
  { recipeId: 'tofu-tomato', daysAgo: 3, hour: 18 },
  // Remaining 11 dishes earlier in month
  { recipeId: 'tamagoyaki', daysAgo: 5, hour: 12 },
  { recipeId: 'fried-rice', daysAgo: 5, hour: 19 },
  { recipeId: 'tomato-egg', daysAgo: 6, hour: 12 },
  { recipeId: 'minced-pork', daysAgo: 6, hour: 18 },
  { recipeId: 'tomato-egg', daysAgo: 7, hour: 12 },
  { recipeId: 'fried-rice', daysAgo: 7, hour: 19 },
  { recipeId: 'pan-chicken', daysAgo: 8, hour: 18 },
  { recipeId: 'tofu-tomato', daysAgo: 8, hour: 12 },
  { recipeId: 'tamagoyaki', daysAgo: 9, hour: 8 },
  { recipeId: 'tomato-egg', daysAgo: 9, hour: 18 },
  { recipeId: 'fried-rice', daysAgo: 10, hour: 12 },
];

export interface SeedCookLogItem extends CookLogEntry {
  daysAgo: number;
  hour: number;
  minute: number;
  isBaseline: boolean;
}

export interface SeedJournalItem extends JournalEntry {
  daysAgo: number;
  hour: number;
  minute: number;
}

export interface SeedDataBundle {
  settings: ExtendedUserSettings;
  onboardingGoals: string[];
  recipes: Recipe[];
  fridgeIngredients: IngredientOption[];
  selectedIngredients: string[];
  favorites: string[];
  shoppingItems: ShoppingItem[];
  mealPlans: MealPlanEntry[];
  cookLogs: SeedCookLogItem[];
  journalEntries: SeedJournalItem[];
  skills: SkillLesson[];
  quizzes: QuizState[];
  aiMessages: ChatMessage[];
}

function isoDaysAgo(base: Date, daysAgo: number, hour = 12, minute = 0): string {
  const d = new Date(base);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function buildSeedData(now = new Date()): SeedDataBundle {
  const recipeMap = new Map(RECIPES.map((r) => [r.id, r]));
  const maxDaysInMonth = Math.max(0, now.getDate() - 1);

  const cookLogs: SeedCookLogItem[] = INITIAL_COOK_PLAN.map((entry, idx) => {
    const recipe = recipeMap.get(entry.recipeId)!;
    const effectiveDaysAgo = idx < 5 ? entry.daysAgo : Math.min(entry.daysAgo, maxDaysInMonth);
    const minute = 15 + (idx % 30);
    return {
      id: `cook-seed-${idx + 1}`,
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      durationMinutes: recipe.durationMinutes,
      ratingLabel: idx % 3 === 1 ? 'Vừa miệng' : 'Ngon xuất sắc',
      cookedAt: isoDaysAgo(now, effectiveDaysAgo, entry.hour, minute),
      daysAgo: entry.daysAgo,
      hour: entry.hour,
      minute,
      isBaseline: true,
    };
  });

  const journalEntries: SeedJournalItem[] = INITIAL_JOURNAL_ENTRIES.map((entry, idx) => {
    const hour = 18 - idx;
    const minute = 40 - idx * 10;
    return {
      ...entry,
      cookedAt: isoDaysAgo(now, idx, hour, minute),
      daysAgo: idx,
      hour,
      minute,
    };
  });

  return {
    settings: {
      ...DEFAULT_USER_SETTINGS,
      voiceEnabled: true,
      activeRecipeId: 'tamagoyaki',
      activeStepIndex: 0,
      geminiApiKey: '',
    },
    onboardingGoals: [...ONBOARDING_GOALS],
    recipes: RECIPES,
    fridgeIngredients: INITIAL_FRIDGE_INGREDIENTS,
    selectedIngredients: [...DEFAULT_SELECTED_INGREDIENTS],
    favorites: [...DEFAULT_FAVORITES],
    shoppingItems: INITIAL_SHOPPING_ITEMS,
    mealPlans: INITIAL_MEAL_PLANS,
    cookLogs,
    journalEntries,
    skills: INITIAL_SKILLS,
    quizzes: [
      {
        ...SKILL_QUIZ,
        selectedOptionIndex: null,
        answeredCorrect: false,
      },
    ],
    aiMessages: [
      {
        id: 'welcome-1',
        role: 'model',
        text: INITIAL_AI_WELCOME_MESSAGE,
      },
    ],
  };
}
