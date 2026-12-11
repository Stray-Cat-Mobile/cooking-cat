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
  defaultServings: 1 | 2 | 4;
  dailyReminderTime: string;
  goals: string[];
  hasCompletedOnboarding: boolean;
}
