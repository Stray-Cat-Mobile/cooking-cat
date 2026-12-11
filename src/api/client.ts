import type {
  BootstrapResponse,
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
  StatsSummary,
  UserSettings,
} from '../types';
import { invokeIosApi, IosBridgeError, isNativeIos } from '../utils/iosBridge';
import { handleLocalRequest, LocalStoreError } from './localStore';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const method = (init?.method || 'GET').toUpperCase();

  let parsedBody: unknown = undefined;
  if (typeof init?.body === 'string' && init.body.length > 0) {
    try {
      parsedBody = JSON.parse(init.body);
    } catch {
      parsedBody = init.body;
    }
  } else if (init?.body !== undefined) {
    parsedBody = init.body;
  }

  // 1. Native iOS WKWebView SQLite bridge
  if (isNativeIos()) {
    try {
      return await invokeIosApi<T>(method, normalizedPath, parsedBody);
    } catch (err) {
      if (err instanceof IosBridgeError) {
        throw new ApiError(err.message, err.status, err.data);
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Lỗi kết nối dữ liệu iOS.',
        0
      );
    }
  }

  // 2. Local browser store fallback (Vite dev/preview without remote backend)
  if (!API_BASE) {
    try {
      return await handleLocalRequest<T>(method, normalizedPath, parsedBody);
    } catch (err) {
      if (err instanceof LocalStoreError) {
        throw new ApiError(err.message, err.status, err.data);
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Lỗi lưu trữ cục bộ.',
        500
      );
    }
  }

  // 3. Optional external API backend via VITE_API_BASE_URL
  const url = `${API_BASE}${normalizedPath}`;
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
    });
  } catch (err) {
    throw new ApiError(
      err instanceof Error ? err.message : 'Không thể kết nối tới máy chủ.',
      0
    );
  }

  let data: unknown = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } else {
    const text = await res.text().catch(() => '');
    data = text || null;
  }

  if (!res.ok) {
    const serverError =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Yêu cầu thất bại (HTTP ${res.status})`;
    throw new ApiError(serverError, res.status, data);
  }

  return data as T;
}

export interface FridgeStateResponse {
  fridgeOptions: IngredientOption[];
  selectedIngredients: string[];
}

export interface MealPlansResponse {
  mealPlans: MealPlanEntry[];
  savedMenusCount: number;
  plannedMenusCount: number;
}

export interface CreateMealPlanResponse extends MealPlansResponse {
  alreadyExists: boolean;
  mealPlan: MealPlanEntry;
}

export interface CookLogResponse {
  cookLog: CookLogEntry;
  journalEntry: JournalEntry;
  mealPlans: MealPlanEntry[];
  journalEntries: JournalEntry[];
  stats: StatsSummary;
}

export interface ShoppingListResponse {
  shoppingItems: ShoppingItem[];
  item?: ShoppingItem;
}

export interface SyncShoppingToFridgeResponse extends FridgeStateResponse {
  syncedCount: number;
  shoppingItems: ShoppingItem[];
}

export interface AddMissingShoppingResponse {
  missingCount: number;
  addedCount: number;
  shoppingItems: ShoppingItem[];
}

export interface AnswerQuizResponse {
  quiz: QuizState;
  isCorrect: boolean;
  feedback: string;
  quizAnsweredCorrect: boolean;
  quizzes: QuizState[];
}

export interface AiChatResponse {
  reply: string;
  userMessage: ChatMessage;
  modelMessage: ChatMessage;
  messages: ChatMessage[];
}

export const apiClient = {
  getHealth(): Promise<{ ok: boolean; db: boolean; aiConfigured: boolean }> {
    return request('/api/health');
  },

  bootstrap(): Promise<BootstrapResponse> {
    return request('/api/bootstrap');
  },

  getSettings(): Promise<{ settings: ExtendedUserSettings }> {
    return request('/api/settings');
  },

  updateSettings(patch: Partial<UserSettings>): Promise<{ settings: ExtendedUserSettings }> {
    return request('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  getRecipes(filters?: {
    q?: string;
    category?: string;
    ingredient?: string;
    favoritesOnly?: boolean;
  }): Promise<{ recipes: Recipe[] }> {
    const params = new URLSearchParams();
    if (filters?.q) params.set('q', filters.q);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.ingredient) params.set('ingredient', filters.ingredient);
    if (filters?.favoritesOnly) params.set('favoritesOnly', 'true');
    const qs = params.toString();
    return request(`/api/recipes${qs ? `?${qs}` : ''}`);
  },

  getRecipeById(
    id: string
  ): Promise<{ recipe: Recipe; isFavorite: boolean; cookCount: number }> {
    return request(`/api/recipes/${encodeURIComponent(id)}`);
  },

  getFavorites(): Promise<{ favorites: string[] }> {
    return request('/api/favorites');
  },

  toggleFavorite(
    recipeId: string
  ): Promise<{ recipeId: string; isFavorite: boolean; favorites: string[] }> {
    return request(`/api/favorites/${encodeURIComponent(recipeId)}/toggle`, {
      method: 'POST',
    });
  },

  getFridge(): Promise<FridgeStateResponse> {
    return request('/api/fridge');
  },

  addFridgeIngredient(
    label: string,
    selected = true
  ): Promise<FridgeStateResponse & { item: IngredientOption }> {
    return request('/api/fridge', {
      method: 'POST',
      body: JSON.stringify({ label, selected }),
    });
  },

  toggleFridgeIngredient(
    id: string
  ): Promise<FridgeStateResponse & { id: string; selected: boolean }> {
    return request(`/api/fridge/${encodeURIComponent(id)}/toggle`, {
      method: 'POST',
    });
  },

  deleteFridgeIngredient(id: string): Promise<FridgeStateResponse> {
    return request(`/api/fridge/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getStats(): Promise<{ stats: StatsSummary }> {
    return request('/api/stats');
  },

  logCookedRecipe(payload: {
    recipeId: string;
    note?: string;
    ratingLabel?: 'Ngon xuất sắc' | 'Vừa miệng';
  }): Promise<CookLogResponse> {
    return request('/api/cook-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resetWeeklyStats(): Promise<{ stats: StatsSummary }> {
    return request('/api/stats/reset', {
      method: 'POST',
    });
  },

  getMealPlans(): Promise<MealPlansResponse> {
    return request('/api/meal-plans');
  },

  createMealPlan(payload: {
    title: string;
    whenLabel: string;
    recipeId: string;
    durationMinutes: number;
    metaLabel?: string;
    deduplicate?: boolean;
  }): Promise<CreateMealPlanResponse> {
    return request('/api/meal-plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateMealPlan(
    id: string,
    patch: Partial<
      Pick<MealPlanEntry, 'whenLabel' | 'title' | 'metaLabel' | 'status' | 'durationMinutes'>
    >
  ): Promise<MealPlansResponse & { mealPlan?: MealPlanEntry }> {
    return request(`/api/meal-plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteMealPlan(id: string): Promise<MealPlansResponse> {
    return request(`/api/meal-plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getShoppingItems(): Promise<{ shoppingItems: ShoppingItem[] }> {
    return request('/api/shopping');
  },

  createShoppingItem(payload: {
    name: string;
    amount?: string;
    group?: 'fresh' | 'pantry';
    fridgeKey?: string;
  }): Promise<ShoppingListResponse> {
    return request('/api/shopping', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateShoppingItem(
    id: string,
    patch: Partial<Pick<ShoppingItem, 'name' | 'amount' | 'group' | 'checked'>>
  ): Promise<ShoppingListResponse> {
    return request(`/api/shopping/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  toggleShoppingItem(id: string): Promise<ShoppingListResponse> {
    return request(`/api/shopping/${encodeURIComponent(id)}/toggle`, {
      method: 'POST',
    });
  },

  deleteShoppingItem(id: string): Promise<{ shoppingItems: ShoppingItem[] }> {
    return request(`/api/shopping/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  clearCheckedShoppingItems(): Promise<{ deletedCount: number; shoppingItems: ShoppingItem[] }> {
    return request('/api/shopping/clear-checked', {
      method: 'POST',
    });
  },

  syncPurchasedToFridge(): Promise<SyncShoppingToFridgeResponse> {
    return request('/api/shopping/sync-to-fridge', {
      method: 'POST',
    });
  },

  addMissingIngredientsToShopping(recipeId: string): Promise<AddMissingShoppingResponse> {
    return request('/api/shopping/add-missing', {
      method: 'POST',
      body: JSON.stringify({ recipeId }),
    });
  },

  getJournalEntries(filters?: { tag?: string; q?: string }): Promise<{ journalEntries: JournalEntry[] }> {
    const params = new URLSearchParams();
    if (filters?.tag) params.set('tag', filters.tag);
    if (filters?.q) params.set('q', filters.q);
    const qs = params.toString();
    return request(`/api/journal${qs ? `?${qs}` : ''}`);
  },

  createJournalEntry(payload: {
    recipeId?: string;
    title?: string;
    image?: string;
    durationMinutes?: number;
    ratingLabel?: 'Ngon xuất sắc' | 'Vừa miệng';
    note: string;
    timeLabel?: string;
    tags?: ('ngon' | 'nhanh')[];
  }): Promise<{ journalEntry?: JournalEntry; journalEntries: JournalEntry[] }> {
    return request('/api/journal', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateJournalEntry(
    id: string,
    patch: {
      ratingLabel?: 'Ngon xuất sắc' | 'Vừa miệng';
      note?: string;
      tags?: ('ngon' | 'nhanh')[];
    }
  ): Promise<{ journalEntry?: JournalEntry; journalEntries: JournalEntry[] }> {
    return request(`/api/journal/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteJournalEntry(id: string): Promise<{ journalEntries: JournalEntry[] }> {
    return request(`/api/journal/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getSkills(): Promise<{
    skills: SkillLesson[];
    quizzes: QuizState[];
    quizAnsweredCorrect: boolean;
  }> {
    return request('/api/skills');
  },

  updateSkill(id: string, done: boolean): Promise<{ skill?: SkillLesson; skills: SkillLesson[] }> {
    return request(`/api/skills/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ done }),
    });
  },

  toggleSkill(id: string): Promise<{ skill?: SkillLesson; skills: SkillLesson[] }> {
    return request(`/api/skills/${encodeURIComponent(id)}/toggle`, {
      method: 'POST',
    });
  },

  answerQuiz(id: string, optionIndex: number): Promise<AnswerQuizResponse> {
    return request(`/api/quizzes/${encodeURIComponent(id)}/answer`, {
      method: 'POST',
      body: JSON.stringify({ optionIndex }),
    });
  },

  getAiMessages(): Promise<{ messages: ChatMessage[] }> {
    return request('/api/ai/messages');
  },

  clearAiMessages(): Promise<{ messages: ChatMessage[] }> {
    return request('/api/ai/messages', {
      method: 'DELETE',
    });
  },

  sendAiChat(payload: {
    message: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    activeRecipeTitle?: string;
    activeStepText?: string;
    fridgeIngredients?: string[];
  }): Promise<AiChatResponse> {
    return request('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
