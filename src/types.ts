export type ScreenId =
  | 'onboarding'
  | 'home'
  | 'search'
  | 'recipe'
  | 'cooking'
  | 'ai'
  | 'stats'
  | 'shopping'
  | 'learn'
  | 'journal'
  | 'profile'
  | 'settings';

export type IngredientId =
  | 'trung'
  | 'ca-chua'
  | 'com'
  | 'hanh-la'
  | 'dau-phu'
  | 'thit-bam'
  | 'uc-ga';

export interface IngredientOption {
  id: string;
  label: string;
  isCustom?: boolean;
}

export interface RecipeIngredient {
  name: string;
  amount: number;
  unit: string;
  fridgeKey?: string;
}

export interface RecipeStep {
  badge: string;
  durationLabel: string;
  seconds: number;
  title: string;
  shortTitle: string;
  desc: string;
  tip: string;
}

export interface Recipe {
  id: string;
  title: string;
  image: string;
  durationMinutes: number;
  difficulty: 'Siêu dễ' | 'Dễ làm';
  categories: string[];
  keywords: string;
  requiredIngredients: string[];
  shortDesc: string;
  catTip: string;
  defaultCookCount: number;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
}

export interface ShoppingItem {
  id: string;
  name: string;
  amount: string;
  group: 'fresh' | 'pantry';
  checked: boolean;
  fridgeKey?: string;
}

export interface MealPlanEntry {
  id: string;
  whenLabel: string;
  title: string;
  metaLabel: string;
  status: 'completed' | 'planned';
  recipeId: string;
  durationMinutes: number;
}

export interface JournalEntry {
  id: string;
  recipeId: string;
  title: string;
  image: string;
  timeLabel: string;
  cookedAt?: string;
  durationMinutes: number;
  ratingLabel: 'Ngon xuất sắc' | 'Vừa miệng';
  note: string;
  tags: ('ngon' | 'nhanh')[];
}

export interface SkillLesson {
  id: string;
  title: string;
  desc: string;
  durationLabel: string;
  icon: string;
  accentBg: string;
  accentText: string;
  done: boolean;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: { label: string; isCorrect: boolean }[];
  correctFeedback: string;
  wrongFeedback: string;
  selectedOptionIndex?: number | null;
  answeredCorrect?: boolean;
}

export interface QuizState extends QuizQuestion {
  selectedOptionIndex: number | null;
  answeredCorrect: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
}

export interface UserSettings {
  userName: string;
  userTitle: string;
  userBio: string;
  darkMode: boolean;
  timerSound: boolean;
  voiceEnabled?: boolean;
  defaultServings: 1 | 2 | 4;
  dailyReminderTime: string;
  goals: string[];
  hasCompletedOnboarding: boolean;
  activeRecipeId?: string;
  activeStepIndex?: number;
  geminiApiKey?: string;
}

export interface ExtendedUserSettings extends UserSettings {
  voiceEnabled: boolean;
  activeRecipeId: string;
  activeStepIndex: number;
  geminiApiKey?: string;
}

export interface PeriodStats {
  dishes: number;
  minutes: number;
  fastDishes: number;
  fastSharePercent: number;
  bars: number[];
  barLabels: string[];
  prevPeriodDiffPercent?: number | null;
}

export interface StatsSummary {
  cookCounts: Record<string, number>;
  totalCookedMonth: number;
  totalCookedAll: number;
  weeklyBarCounts: number[];
  todayBarIndex: number;
  streakDays: number;
  savedMenusCount: number;
  plannedMenusCount: number;
  currentMonthLabel: string;
  weeklyGoalTarget: number;
  periods: {
    week: PeriodStats;
    month: PeriodStats;
    all: PeriodStats;
  };
}

export interface CookLogEntry {
  id: string;
  recipeId: string;
  recipeTitle: string;
  durationMinutes: number;
  ratingLabel: 'Ngon xuất sắc' | 'Vừa miệng';
  cookedAt: string;
}

export interface BootstrapResponse {
  settings: ExtendedUserSettings;
  onboardingGoals: string[];
  recipes: Recipe[];
  fridgeOptions: IngredientOption[];
  selectedIngredients: string[];
  favorites: string[];
  shoppingItems: ShoppingItem[];
  mealPlans: MealPlanEntry[];
  journalEntries: JournalEntry[];
  skills: SkillLesson[];
  quizzes: QuizState[];
  quizAnsweredCorrect: boolean;
  stats: StatsSummary;
  chatMessages: ChatMessage[];
}
