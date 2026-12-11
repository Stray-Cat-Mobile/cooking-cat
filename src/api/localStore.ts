import { buildSeedData, INITIAL_AI_WELCOME_MESSAGE } from '../data/seedDefaults';
import type {
  BootstrapResponse,
  ChatMessage,
  CookLogEntry,
  ExtendedUserSettings,
  IngredientOption,
  JournalEntry,
  MealPlanEntry,
  PeriodStats,
  QuizState,
  Recipe,
  ShoppingItem,
  SkillLesson,
  StatsSummary,
  UserSettings,
} from '../types';

const STORAGE_KEY = 'bep_meo_ios_preview_v1';

interface LocalStoreState {
  settings: ExtendedUserSettings;
  onboardingGoals: string[];
  recipes: Recipe[];
  fridgeIngredients: IngredientOption[];
  selectedIngredients: string[];
  favorites: string[];
  shoppingItems: ShoppingItem[];
  mealPlans: MealPlanEntry[];
  cookLogs: CookLogEntry[];
  journalEntries: JournalEntry[];
  skills: SkillLesson[];
  quizzes: QuizState[];
  aiMessages: ChatMessage[];
  statsResetAt: string | null;
}

export class LocalStoreError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status = 400, data?: unknown) {
    super(message);
    this.name = 'LocalStoreError';
    this.status = status;
    this.data = data;
  }
}

function createInitialState(): LocalStoreState {
  const seed = buildSeedData(new Date());
  return {
    settings: seed.settings,
    onboardingGoals: seed.onboardingGoals,
    recipes: seed.recipes,
    fridgeIngredients: seed.fridgeIngredients,
    selectedIngredients: seed.selectedIngredients,
    favorites: seed.favorites,
    shoppingItems: seed.shoppingItems,
    mealPlans: seed.mealPlans,
    cookLogs: seed.cookLogs.map(({ id, recipeId, recipeTitle, durationMinutes, ratingLabel, cookedAt }) => ({
      id,
      recipeId,
      recipeTitle,
      durationMinutes,
      ratingLabel,
      cookedAt,
    })),
    journalEntries: seed.journalEntries.map(
      ({ id, recipeId, title, image, timeLabel, cookedAt, durationMinutes, ratingLabel, note, tags }) => ({
        id,
        recipeId,
        title,
        image,
        timeLabel,
        cookedAt,
        durationMinutes,
        ratingLabel,
        note,
        tags,
      })
    ),
    skills: seed.skills,
    quizzes: seed.quizzes,
    aiMessages: seed.aiMessages,
    statsResetAt: null,
  };
}

let memoryState: LocalStoreState | null = null;

function loadState(): LocalStoreState {
  if (memoryState) return memoryState;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
        if (parsed && parsed.settings && Array.isArray(parsed.recipes)) {
          const fallback = createInitialState();
          memoryState = {
            ...fallback,
            ...parsed,
            settings: {
              ...fallback.settings,
              ...parsed.settings,
            },
          };
          return memoryState;
        }
      }
    } catch {
      // Fall back to fresh seed state
    }
  }

  memoryState = createInitialState();
  saveState(memoryState);
  return memoryState;
}

function saveState(state: LocalStoreState): void {
  memoryState = state;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function slugifyIngredient(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || `custom-${Date.now()}`;
}

function formatTodayTimeLabel(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `Hôm nay • ${hh}:${mm}`;
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function summarizeLogs(logs: CookLogEntry[]) {
  const dishes = logs.length;
  const minutes = logs.reduce((sum, l) => sum + Number(l.durationMinutes || 0), 0);
  const fastDishes = logs.filter((l) => Number(l.durationMinutes) <= 15).length;
  const fastSharePercent = dishes > 0 ? Math.round((fastDishes / dishes) * 100) : 0;
  return { dishes, minutes, fastDishes, fastSharePercent };
}

function computeStats(state: LocalStoreState, now = new Date()): StatsSummary {
  const allLogs = [...state.cookLogs].sort((a, b) =>
    b.cookedAt.localeCompare(a.cookedAt)
  );
  const statsResetAt = state.statsResetAt ? new Date(state.statsResetAt) : null;

  const cookCounts: Record<string, number> = {};
  for (const r of state.recipes) {
    cookCounts[r.id] = 0;
  }
  for (const log of allLogs) {
    cookCounts[log.recipeId] = (cookCounts[log.recipeId] ?? 0) + 1;
  }

  const todayBarIndex = (now.getDay() + 6) % 7;
  const weekStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - todayBarIndex,
    0,
    0,
    0,
    0
  );
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const prevWeekStart = new Date(weekStart);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);

  const weekLogs: CookLogEntry[] = [];
  const prevWeekLogs: CookLogEntry[] = [];
  const monthLogs: CookLogEntry[] = [];
  const weeklyBarCounts = [0, 0, 0, 0, 0, 0, 0];
  const monthWeekBars = [0, 0, 0, 0];
  const streakDateKeys = new Set<string>();

  for (const log of allLogs) {
    const dt = new Date(log.cookedAt);
    if (Number.isNaN(dt.getTime())) continue;

    if (!statsResetAt || dt >= statsResetAt) {
      streakDateKeys.add(toLocalDateKey(dt));
    }

    if (dt >= weekStart && dt < weekEnd) {
      weekLogs.push(log);
      const dayIdx = (dt.getDay() + 6) % 7;
      weeklyBarCounts[dayIdx] += 1;
    } else if (dt >= prevWeekStart && dt < weekStart) {
      prevWeekLogs.push(log);
    }

    if (dt >= monthStart && dt < nextMonthStart) {
      monthLogs.push(log);
      const weekBucket = Math.min(3, Math.floor((dt.getDate() - 1) / 7));
      monthWeekBars[weekBucket] += 1;
    }
  }

  let streakDays = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  if (!streakDateKeys.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (streakDateKeys.has(toLocalDateKey(cursor))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const allMonthBuckets: { year: number; month: number; label: string; count: number }[] = [];
  for (let offset = 3; offset >= 0; offset--) {
    const mDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    allMonthBuckets.push({
      year: mDate.getFullYear(),
      month: mDate.getMonth(),
      label: `T${mDate.getMonth() + 1}`,
      count: 0,
    });
  }
  for (const log of allLogs) {
    const dt = new Date(log.cookedAt);
    if (Number.isNaN(dt.getTime())) continue;
    const bucket = allMonthBuckets.find(
      (b) => b.year === dt.getFullYear() && b.month === dt.getMonth()
    );
    if (bucket) {
      bucket.count += 1;
    }
  }

  const weekSummary = summarizeLogs(weekLogs);
  const monthSummary = summarizeLogs(monthLogs);
  const allSummary = summarizeLogs(allLogs);

  const prevWeekCount = prevWeekLogs.length;
  const prevPeriodDiffPercent =
    prevWeekCount > 0
      ? Math.round(((weekSummary.dishes - prevWeekCount) / prevWeekCount) * 100)
      : weekSummary.dishes > 0
        ? 100
        : 0;

  const weekPeriod: PeriodStats = {
    ...weekSummary,
    bars: weeklyBarCounts,
    barLabels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    prevPeriodDiffPercent,
  };

  return {
    cookCounts,
    totalCookedMonth: monthSummary.dishes,
    totalCookedAll: allSummary.dishes,
    weeklyBarCounts,
    todayBarIndex,
    streakDays,
    savedMenusCount: state.mealPlans.length,
    plannedMenusCount: state.mealPlans.filter((p) => p.status === 'planned').length,
    currentMonthLabel: `Tháng ${now.getMonth() + 1}`,
    weeklyGoalTarget: 5,
    periods: {
      week: weekPeriod,
      month: {
        ...monthSummary,
        bars: monthWeekBars,
        barLabels: ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4'],
      },
      all: {
        ...allSummary,
        bars: allMonthBuckets.map((b) => b.count),
        barLabels: allMonthBuckets.map((b) => b.label),
      },
    },
  };
}

function buildOfflineCatReply(
  state: LocalStoreState,
  question: string,
  activeRecipeTitle?: string,
  activeStepText?: string,
  fridgeIngredients?: string[]
): string {
  const q = question.toLowerCase();
  const activeRecipe =
    state.recipes.find((r) => r.title === activeRecipeTitle) ??
    state.recipes.find((r) => r.id === state.settings.activeRecipeId) ??
    state.recipes[0];

  const selectedIds = new Set(state.selectedIngredients);
  const availableLabels =
    fridgeIngredients && fridgeIngredients.length > 0
      ? fridgeIngredients
      : state.fridgeIngredients.filter((f) => selectedIds.has(f.id)).map((f) => f.label);

  if (q.includes('nấu gì') || q.includes('tủ lạnh') || q.includes('gợi ý') || q.includes('hôm nay')) {
    const readyRecipes = state.recipes.filter((r) =>
      r.requiredIngredients.every((req) => selectedIds.has(req))
    );
    if (readyRecipes.length > 0) {
      const names = readyRecipes.slice(0, 3).map((r) => r.title).join(', ');
      return `Meo! Với ${availableLabels.slice(0, 4).join(', ')} trong tủ lạnh, bạn nấu ngay được: ${names}. Món nào cũng chỉ mất 10-15 phút thôi, chọn một món rồi mình cùng nấu nhé!`;
    }
    return `Meo! Tủ lạnh hiện có ${availableLabels.join(', ') || 'ít nguyên liệu'}. Bạn có thể thử ${state.recipes[0]?.title ?? 'Trứng cuộn kiểu Nhật'} hoặc thêm nguyên liệu mới ở màn hình chính để Mèo gợi ý chuẩn hơn nhé!`;
  }

  if (q.includes('thay') || q.includes('không có') || q.includes('thiếu')) {
    if (q.includes('mắm') || q.includes('nước mắm')) {
      return 'Meo! Nếu thiếu nước mắm, bạn thay bằng nước tương pha chút muối hoặc hạt nêm với tỉ lệ tương đương nhé. Món vẫn đậm đà và thơm dịu lắm!';
    }
    if (q.includes('hành')) {
      return 'Meo! Không có hành lá thì bạn dùng chút hành tím băm phi thơm hoặc bỏ qua bước rắc hành vẫn rất ngon nha. Nếu có tiêu xay thì rắc thêm một chút cho dậy mùi!';
    }
    if (q.includes('đậu')) {
      return 'Meo! Nếu hết đậu phụ, bạn có thể thay bằng trứng rán cắt miếng hoặc nấm đùi gà thái lát để sốt cà chua, vẫn cực kỳ đưa cơm đấy!';
    }
    if (q.includes('mật ong')) {
      return 'Meo! Không có mật ong thì bạn hòa 1 thìa đường nâu (hoặc đường thường) với 1 thìa nước tương và 1 thìa nước lọc, đun sệt ở lửa nhỏ là có ngay lớp sốt bóng đẹp!';
    }
    return `Meo! Với món ${activeRecipe?.title ?? 'đang nấu'}, bạn có thể linh hoạt thay gia vị mặn bằng hạt nêm/nước tương, hoặc bớt 1 loại rau nêm mà không ảnh hưởng vị chính đâu. Cứ nấu nhẹ nhàng theo khẩu vị của bạn nhé!`;
  }

  if (q.includes('cháy') || q.includes('lửa') || q.includes('rách') || q.includes('khô')) {
    return `Meo! Mẹo quan trọng nhất là giữ lửa nhỏ vừa khi áp chảo hay chiên trứng, đừng để chảo bốc khói quá nóng. ${activeRecipe?.catTip ?? 'Khi thấy mép vừa se vàng là mình lật hoặc cuộn nhẹ tay ngay nhé!'}`;
  }

  if (activeStepText) {
    return `Meo! Ở bước này của món ${activeRecipe?.title ?? 'hiện tại'}, bạn cứ làm từ từ ở lửa vừa nhé. ${activeRecipe?.catTip ?? 'Nếu cần căn giờ chuẩn, nhớ bật đồng hồ đếm ngược ngay trên màn hình nha!'}`;
  }

  return `Meo! Mình đang ở chế độ Bếp Offline cùng bạn đây. Với ${availableLabels.slice(0, 3).join(', ') || 'nguyên liệu sẵn có'}, bạn có thể nấu ${activeRecipe?.title ?? 'Trứng cuộn kiểu Nhật'} chỉ trong ${activeRecipe?.durationMinutes ?? 10} phút. Bạn muốn hỏi thêm về bước nào không?`;
}

async function callGeminiDirect(
  apiKey: string,
  message: string,
  history: Array<{ role: 'user' | 'model'; text: string }>,
  context: {
    activeRecipeTitle?: string;
    activeStepText?: string;
    fridgeIngredients?: string[];
  }
): Promise<string | null> {
  const contextParts: string[] = [];
  if (context.activeRecipeTitle) {
    contextParts.push(`Món người dùng đang xem/nấu: ${context.activeRecipeTitle}.`);
  }
  if (context.activeStepText) {
    contextParts.push(`Bước hiện tại: ${context.activeStepText}.`);
  }
  if (context.fridgeIngredients && context.fridgeIngredients.length > 0) {
    contextParts.push(`Nguyên liệu sẵn có trong tủ lạnh: ${context.fridgeIngredients.join(', ')}.`);
  }

  const systemInstruction = [
    'Bạn là Mèo Bếp Sakura dễ thương, ấm áp và kiên nhẫn, chuyên hướng dẫn người mới tập nấu cơm nhà.',
    'Hãy trả lời bằng tiếng Việt tự nhiên, gần gũi, rõ ràng, tối đa 2-4 câu ngắn gọn để người dùng dễ nghe khi tay đang bận nấu.',
    'Không dùng ký hiệu markdown phức tạp hay danh sách dài dòng. Đưa ra mẹo thực tế, an toàn và dễ thay thế nguyên liệu.',
    contextParts.length > 0 ? `Bối cảnh bếp hiện tại: ${contextParts.join(' ')}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const contents = [
    ...history.slice(-6).map((item) => ({
      role: item.role,
      parts: [{ text: item.text }],
    })),
    {
      role: 'user',
      parts: [{ text: message }],
    },
  ];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    }),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  const reply = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  return reply || null;
}

export async function handleLocalRequest<T>(
  method: string,
  pathWithQuery: string,
  body?: unknown
): Promise<T> {
  const upperMethod = method.toUpperCase();
  const [rawPath, queryString = ''] = pathWithQuery.split('?');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const query = new URLSearchParams(queryString);
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const state = loadState();

  // /api/health
  if (upperMethod === 'GET' && path === '/api/health') {
    return {
      ok: true,
      db: true,
      aiConfigured: Boolean(state.settings.geminiApiKey?.trim()),
    } as T;
  }

  // /api/bootstrap
  if (upperMethod === 'GET' && path === '/api/bootstrap') {
    const res: BootstrapResponse = {
      settings: state.settings,
      onboardingGoals: state.onboardingGoals,
      recipes: state.recipes,
      fridgeOptions: state.fridgeIngredients,
      selectedIngredients: state.selectedIngredients,
      favorites: state.favorites,
      shoppingItems: state.shoppingItems,
      mealPlans: state.mealPlans,
      journalEntries: state.journalEntries,
      skills: state.skills,
      quizzes: state.quizzes,
      quizAnsweredCorrect: state.quizzes.some((q) => q.answeredCorrect),
      stats: computeStats(state),
      chatMessages: state.aiMessages,
    };
    return res as T;
  }

  // /api/settings
  if (path === '/api/settings') {
    if (upperMethod === 'GET') {
      return { settings: state.settings } as T;
    }
    if (upperMethod === 'PATCH') {
      const current = state.settings;
      const nextUserName =
        typeof payload.userName === 'string' ? payload.userName.trim() : current.userName;
      if (!nextUserName) {
        throw new LocalStoreError('Tên người dùng không được để trống.', 400);
      }

      let nextDefaultServings = current.defaultServings;
      if (payload.defaultServings !== undefined) {
        const val = Number(payload.defaultServings);
        if (![1, 2, 4].includes(val)) {
          throw new LocalStoreError('Số khẩu phần mặc định phải là 1, 2 hoặc 4.', 400);
        }
        nextDefaultServings = val as 1 | 2 | 4;
      }

      let nextReminderTime = current.dailyReminderTime;
      if (typeof payload.dailyReminderTime === 'string') {
        if (!/^\d{2}:\d{2}$/.test(payload.dailyReminderTime)) {
          throw new LocalStoreError('Giờ nhắc nhở phải theo định dạng HH:MM.', 400);
        }
        nextReminderTime = payload.dailyReminderTime;
      }

      let nextActiveRecipeId = current.activeRecipeId;
      if (typeof payload.activeRecipeId === 'string' && payload.activeRecipeId.trim()) {
        const exists = state.recipes.find((r) => r.id === String(payload.activeRecipeId).trim());
        if (exists) nextActiveRecipeId = exists.id;
      }

      const nextSettings: ExtendedUserSettings = {
        ...current,
        userName: nextUserName,
        userTitle:
          typeof payload.userTitle === 'string'
            ? payload.userTitle.trim() || current.userTitle
            : current.userTitle,
        userBio:
          typeof payload.userBio === 'string' ? payload.userBio.trim() : current.userBio,
        darkMode: typeof payload.darkMode === 'boolean' ? payload.darkMode : current.darkMode,
        timerSound:
          typeof payload.timerSound === 'boolean' ? payload.timerSound : current.timerSound,
        voiceEnabled:
          typeof payload.voiceEnabled === 'boolean' ? payload.voiceEnabled : current.voiceEnabled,
        defaultServings: nextDefaultServings,
        dailyReminderTime: nextReminderTime,
        goals: Array.isArray(payload.goals)
          ? payload.goals.filter(
              (g): g is string => typeof g === 'string' && g.trim().length > 0
            )
          : current.goals,
        hasCompletedOnboarding:
          typeof payload.hasCompletedOnboarding === 'boolean'
            ? payload.hasCompletedOnboarding
            : current.hasCompletedOnboarding,
        activeRecipeId: nextActiveRecipeId,
        activeStepIndex:
          typeof payload.activeStepIndex === 'number' && payload.activeStepIndex >= 0
            ? Math.floor(payload.activeStepIndex)
            : current.activeStepIndex,
        geminiApiKey:
          typeof payload.geminiApiKey === 'string'
            ? payload.geminiApiKey.trim()
            : current.geminiApiKey,
      };

      state.settings = nextSettings;
      saveState(state);
      return { settings: nextSettings } as T;
    }
  }

  // /api/recipes
  if (upperMethod === 'GET' && path === '/api/recipes') {
    let recipes = [...state.recipes];
    const q = (query.get('q') ?? '').trim().toLowerCase();
    const category = (query.get('category') ?? '').trim();
    const ingredient = (query.get('ingredient') ?? '').trim();
    const favoritesOnly = query.get('favoritesOnly') === 'true';

    if (favoritesOnly) {
      const favSet = new Set(state.favorites);
      recipes = recipes.filter((r) => favSet.has(r.id));
    }
    if (category && category !== 'all') {
      recipes = recipes.filter((r) => r.categories.includes(category));
    }
    if (ingredient) {
      recipes = recipes.filter((r) => r.requiredIngredients.includes(ingredient));
    }
    if (q) {
      recipes = recipes.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.keywords.toLowerCase().includes(q) ||
          r.shortDesc.toLowerCase().includes(q)
      );
    }
    return { recipes } as T;
  }

  // /api/recipes/:id
  const recipeDetailMatch = path.match(/^\/api\/recipes\/([^/]+)$/);
  if (upperMethod === 'GET' && recipeDetailMatch) {
    const id = decodeURIComponent(recipeDetailMatch[1]);
    const recipe = state.recipes.find((r) => r.id === id);
    if (!recipe) {
      throw new LocalStoreError('Không tìm thấy công thức món ăn.', 404);
    }
    const stats = computeStats(state);
    return {
      recipe,
      isFavorite: state.favorites.includes(recipe.id),
      cookCount: stats.cookCounts[recipe.id] ?? 0,
    } as T;
  }

  // /api/favorites
  if (upperMethod === 'GET' && path === '/api/favorites') {
    return { favorites: state.favorites } as T;
  }

  // /api/favorites/:recipeId/toggle
  const favToggleMatch = path.match(/^\/api\/favorites\/([^/]+)\/toggle$/);
  if (upperMethod === 'POST' && favToggleMatch) {
    const recipeId = decodeURIComponent(favToggleMatch[1]);
    const recipe = state.recipes.find((r) => r.id === recipeId);
    if (!recipe) {
      throw new LocalStoreError('Không tìm thấy công thức món ăn.', 404);
    }
    const exists = state.favorites.includes(recipe.id);
    state.favorites = exists
      ? state.favorites.filter((id) => id !== recipe.id)
      : [...state.favorites, recipe.id];
    saveState(state);
    return {
      recipeId: recipe.id,
      isFavorite: !exists,
      favorites: state.favorites,
    } as T;
  }

  // /api/fridge
  if (path === '/api/fridge') {
    if (upperMethod === 'GET') {
      return {
        fridgeOptions: state.fridgeIngredients,
        selectedIngredients: state.selectedIngredients,
      } as T;
    }
    if (upperMethod === 'POST') {
      const label = typeof payload.label === 'string' ? payload.label.trim() : '';
      const selected = payload.selected !== false;
      if (!label) {
        throw new LocalStoreError('Vui lòng nhập tên nguyên liệu.', 400);
      }
      const existing = state.fridgeIngredients.find(
        (item) => item.label.toLowerCase() === label.toLowerCase()
      );
      if (existing) {
        if (selected && !state.selectedIngredients.includes(existing.id)) {
          state.selectedIngredients = [...state.selectedIngredients, existing.id];
          saveState(state);
        }
        return {
          item: existing,
          fridgeOptions: state.fridgeIngredients,
          selectedIngredients: state.selectedIngredients,
        } as T;
      }

      const baseId = slugifyIngredient(label);
      const id = state.fridgeIngredients.some((item) => item.id === baseId)
        ? `${baseId}-${Date.now()}`
        : baseId;
      const newItem: IngredientOption = { id, label, isCustom: true };
      state.fridgeIngredients = [...state.fridgeIngredients, newItem];
      if (selected) {
        state.selectedIngredients = [...state.selectedIngredients, id];
      }
      saveState(state);
      return {
        item: newItem,
        fridgeOptions: state.fridgeIngredients,
        selectedIngredients: state.selectedIngredients,
      } as T;
    }
  }

  // /api/fridge/:id/toggle
  const fridgeToggleMatch = path.match(/^\/api\/fridge\/([^/]+)\/toggle$/);
  if (upperMethod === 'POST' && fridgeToggleMatch) {
    const id = decodeURIComponent(fridgeToggleMatch[1]);
    const exists = state.fridgeIngredients.some((item) => item.id === id);
    if (!exists) {
      throw new LocalStoreError('Không tìm thấy nguyên liệu.', 404);
    }
    const isSelected = state.selectedIngredients.includes(id);
    state.selectedIngredients = isSelected
      ? state.selectedIngredients.filter((item) => item !== id)
      : [...state.selectedIngredients, id];
    saveState(state);
    return {
      id,
      selected: !isSelected,
      fridgeOptions: state.fridgeIngredients,
      selectedIngredients: state.selectedIngredients,
    } as T;
  }

  // /api/fridge/:id DELETE
  const fridgeDeleteMatch = path.match(/^\/api\/fridge\/([^/]+)$/);
  if (upperMethod === 'DELETE' && fridgeDeleteMatch) {
    const id = decodeURIComponent(fridgeDeleteMatch[1]);
    const target = state.fridgeIngredients.find((item) => item.id === id);
    if (!target) {
      throw new LocalStoreError('Không tìm thấy nguyên liệu.', 404);
    }
    if (!target.isCustom) {
      throw new LocalStoreError('Không thể xóa nguyên liệu mặc định của hệ thống.', 400);
    }
    state.fridgeIngredients = state.fridgeIngredients.filter((item) => item.id !== id);
    state.selectedIngredients = state.selectedIngredients.filter((item) => item !== id);
    saveState(state);
    return {
      fridgeOptions: state.fridgeIngredients,
      selectedIngredients: state.selectedIngredients,
    } as T;
  }

  // /api/stats
  if (upperMethod === 'GET' && path === '/api/stats') {
    return { stats: computeStats(state) } as T;
  }

  // /api/cook-logs
  if (upperMethod === 'POST' && path === '/api/cook-logs') {
    const recipeId = typeof payload.recipeId === 'string' ? payload.recipeId.trim() : '';
    const noteInput = typeof payload.note === 'string' ? payload.note.trim() : '';
    const ratingLabel: 'Ngon xuất sắc' | 'Vừa miệng' =
      payload.ratingLabel === 'Vừa miệng' ? 'Vừa miệng' : 'Ngon xuất sắc';

    const recipe = state.recipes.find((r) => r.id === recipeId);
    if (!recipe) {
      throw new LocalStoreError('Không tìm thấy công thức để ghi nhận.', 404);
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const timeLabel = formatTodayTimeLabel(now);
    const cookId = `cook-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const journalId = `j-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const tags: ('ngon' | 'nhanh')[] = [];
    if (ratingLabel === 'Ngon xuất sắc') tags.push('ngon');
    if (recipe.durationMinutes <= 15) tags.push('nhanh');

    const note =
      noteInput || `Vừa hoàn thành món ${recipe.title} theo hướng dẫn của Mèo Bếp Sakura!`;

    const cookLog: CookLogEntry = {
      id: cookId,
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      durationMinutes: recipe.durationMinutes,
      ratingLabel,
      cookedAt: nowIso,
    };

    const journalEntry: JournalEntry = {
      id: journalId,
      recipeId: recipe.id,
      title: recipe.title,
      image: recipe.image,
      timeLabel,
      cookedAt: nowIso,
      durationMinutes: recipe.durationMinutes,
      ratingLabel,
      note,
      tags,
    };

    state.cookLogs = [cookLog, ...state.cookLogs];
    state.journalEntries = [journalEntry, ...state.journalEntries];
    state.mealPlans = state.mealPlans.map((plan) =>
      plan.recipeId === recipe.id && plan.status === 'planned'
        ? { ...plan, status: 'completed', whenLabel: timeLabel }
        : plan
    );

    saveState(state);

    return {
      cookLog,
      journalEntry,
      mealPlans: state.mealPlans,
      journalEntries: state.journalEntries,
      stats: computeStats(state, now),
    } as T;
  }

  // /api/stats/reset
  if (upperMethod === 'POST' && path === '/api/stats/reset') {
    const now = new Date();
    const todayBarIndex = (now.getDay() + 6) % 7;
    const weekStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - todayBarIndex,
      0,
      0,
      0,
      0
    );
    const weekStartIso = weekStart.toISOString();
    state.cookLogs = state.cookLogs.filter((l) => l.cookedAt < weekStartIso);
    state.statsResetAt = now.toISOString();
    saveState(state);
    return { stats: computeStats(state, now) } as T;
  }

  // /api/meal-plans
  if (path === '/api/meal-plans') {
    if (upperMethod === 'GET') {
      const stats = computeStats(state);
      return {
        mealPlans: state.mealPlans,
        savedMenusCount: stats.savedMenusCount,
        plannedMenusCount: stats.plannedMenusCount,
      } as T;
    }
    if (upperMethod === 'POST') {
      const title = typeof payload.title === 'string' ? payload.title.trim() : '';
      const whenLabel = typeof payload.whenLabel === 'string' ? payload.whenLabel.trim() : '';
      const recipeId = typeof payload.recipeId === 'string' ? payload.recipeId.trim() : '';
      const durationMinutes = Number(payload.durationMinutes) || 15;
      const deduplicate = Boolean(payload.deduplicate);
      const metaLabel =
        typeof payload.metaLabel === 'string' && payload.metaLabel.trim()
          ? payload.metaLabel.trim()
          : `${durationMinutes} phút • Dự kiến`;

      if (!title || !whenLabel || !recipeId) {
        throw new LocalStoreError('Vui lòng điền đầy đủ thông tin thực đơn.', 400);
      }

      if (deduplicate) {
        const existing = state.mealPlans.find(
          (p) => p.recipeId === recipeId && p.whenLabel === whenLabel && p.status === 'planned'
        );
        if (existing) {
          const stats = computeStats(state);
          return {
            alreadyExists: true,
            mealPlan: existing,
            mealPlans: state.mealPlans,
            savedMenusCount: stats.savedMenusCount,
            plannedMenusCount: stats.plannedMenusCount,
          } as T;
        }
      }

      const newPlan: MealPlanEntry = {
        id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        whenLabel,
        title,
        metaLabel,
        status: 'planned',
        recipeId,
        durationMinutes,
      };
      state.mealPlans = [newPlan, ...state.mealPlans];
      saveState(state);
      const stats = computeStats(state);
      return {
        alreadyExists: false,
        mealPlan: newPlan,
        mealPlans: state.mealPlans,
        savedMenusCount: stats.savedMenusCount,
        plannedMenusCount: stats.plannedMenusCount,
      } as T;
    }
  }

  const mealPlanMatch = path.match(/^\/api\/meal-plans\/([^/]+)$/);
  if (mealPlanMatch) {
    const id = decodeURIComponent(mealPlanMatch[1]);
    const existing = state.mealPlans.find((p) => p.id === id);
    if (!existing) {
      throw new LocalStoreError('Không tìm thấy lịch bữa ăn.', 404);
    }

    if (upperMethod === 'PATCH') {
      const updated: MealPlanEntry = {
        ...existing,
        whenLabel:
          typeof payload.whenLabel === 'string' && payload.whenLabel.trim()
            ? payload.whenLabel.trim()
            : existing.whenLabel,
        title:
          typeof payload.title === 'string' && payload.title.trim()
            ? payload.title.trim()
            : existing.title,
        metaLabel:
          typeof payload.metaLabel === 'string' && payload.metaLabel.trim()
            ? payload.metaLabel.trim()
            : existing.metaLabel,
        status:
          payload.status === 'completed' || payload.status === 'planned'
            ? payload.status
            : existing.status,
        durationMinutes:
          typeof payload.durationMinutes === 'number' && payload.durationMinutes > 0
            ? Math.round(payload.durationMinutes)
            : existing.durationMinutes,
      };
      state.mealPlans = state.mealPlans.map((p) => (p.id === id ? updated : p));
      saveState(state);
      const stats = computeStats(state);
      return {
        mealPlan: updated,
        mealPlans: state.mealPlans,
        savedMenusCount: stats.savedMenusCount,
        plannedMenusCount: stats.plannedMenusCount,
      } as T;
    }

    if (upperMethod === 'DELETE') {
      state.mealPlans = state.mealPlans.filter((p) => p.id !== id);
      saveState(state);
      const stats = computeStats(state);
      return {
        mealPlans: state.mealPlans,
        savedMenusCount: stats.savedMenusCount,
        plannedMenusCount: stats.plannedMenusCount,
      } as T;
    }
  }

  // /api/shopping
  if (path === '/api/shopping') {
    if (upperMethod === 'GET') {
      return { shoppingItems: state.shoppingItems } as T;
    }
    if (upperMethod === 'POST') {
      const name = typeof payload.name === 'string' ? payload.name.trim() : '';
      const amount =
        typeof payload.amount === 'string' && payload.amount.trim()
          ? payload.amount.trim()
          : '1 phần';
      const group: 'fresh' | 'pantry' = payload.group === 'pantry' ? 'pantry' : 'fresh';
      const fridgeKey =
        typeof payload.fridgeKey === 'string' && payload.fridgeKey.trim()
          ? payload.fridgeKey.trim()
          : undefined;
      if (!name) {
        throw new LocalStoreError('Vui lòng nhập tên món cần mua.', 400);
      }
      const item: ShoppingItem = {
        id: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        amount,
        group,
        checked: false,
        ...(fridgeKey ? { fridgeKey } : {}),
      };
      state.shoppingItems = [...state.shoppingItems, item];
      saveState(state);
      return { item, shoppingItems: state.shoppingItems } as T;
    }
  }

  if (upperMethod === 'POST' && path === '/api/shopping/clear-checked') {
    const before = state.shoppingItems.length;
    state.shoppingItems = state.shoppingItems.filter((item) => !item.checked);
    const deletedCount = before - state.shoppingItems.length;
    saveState(state);
    return { deletedCount, shoppingItems: state.shoppingItems } as T;
  }

  if (upperMethod === 'POST' && path === '/api/shopping/sync-to-fridge') {
    const checkedItems = state.shoppingItems.filter((i) => i.checked);
    if (checkedItems.length === 0) {
      return {
        syncedCount: 0,
        fridgeOptions: state.fridgeIngredients,
        selectedIngredients: state.selectedIngredients,
        shoppingItems: state.shoppingItems,
      } as T;
    }

    const selectedSet = new Set(state.selectedIngredients);
    for (const item of checkedItems) {
      if (item.fridgeKey && state.fridgeIngredients.some((f) => f.id === item.fridgeKey)) {
        selectedSet.add(item.fridgeKey);
        continue;
      }
      const byLabel = state.fridgeIngredients.find(
        (f) => f.label.toLowerCase() === item.name.toLowerCase()
      );
      if (byLabel) {
        selectedSet.add(byLabel.id);
        item.fridgeKey = byLabel.id;
      } else {
        const baseId = slugifyIngredient(item.name);
        const id = state.fridgeIngredients.some((f) => f.id === baseId)
          ? `${baseId}-${Date.now()}`
          : baseId;
        state.fridgeIngredients = [
          ...state.fridgeIngredients,
          { id, label: item.name, isCustom: true },
        ];
        selectedSet.add(id);
        item.fridgeKey = id;
      }
    }
    state.selectedIngredients = Array.from(selectedSet);
    saveState(state);
    return {
      syncedCount: checkedItems.length,
      fridgeOptions: state.fridgeIngredients,
      selectedIngredients: state.selectedIngredients,
      shoppingItems: state.shoppingItems,
    } as T;
  }

  if (upperMethod === 'POST' && path === '/api/shopping/add-missing') {
    const recipeId = typeof payload.recipeId === 'string' ? payload.recipeId.trim() : '';
    const recipe = state.recipes.find((r) => r.id === recipeId);
    if (!recipe) {
      throw new LocalStoreError('Không tìm thấy công thức món ăn.', 404);
    }

    const selectedSet = new Set(state.selectedIngredients);
    const missing = recipe.ingredients.filter(
      (ing) => ing.fridgeKey && !selectedSet.has(ing.fridgeKey)
    );
    if (missing.length === 0) {
      return {
        missingCount: 0,
        addedCount: 0,
        shoppingItems: state.shoppingItems,
      } as T;
    }

    const existingNames = new Set(state.shoppingItems.map((s) => s.name.toLowerCase()));
    const existingFridgeKeys = new Set(
      state.shoppingItems.map((s) => s.fridgeKey).filter((k): k is string => Boolean(k))
    );

    let addedCount = 0;
    const added: ShoppingItem[] = [];
    missing.forEach((m, idx) => {
      if (
        existingNames.has(m.name.toLowerCase()) ||
        (m.fridgeKey && existingFridgeKeys.has(m.fridgeKey))
      ) {
        return;
      }
      added.push({
        id: `shop-missing-${Date.now()}-${idx}`,
        name: m.name,
        amount: `${m.amount} ${m.unit}`,
        group: 'fresh',
        checked: false,
        ...(m.fridgeKey ? { fridgeKey: m.fridgeKey } : {}),
      });
      addedCount += 1;
    });

    state.shoppingItems = [...state.shoppingItems, ...added];
    saveState(state);
    return {
      missingCount: missing.length,
      addedCount,
      shoppingItems: state.shoppingItems,
    } as T;
  }

  const shopToggleMatch = path.match(/^\/api\/shopping\/([^/]+)\/toggle$/);
  if (upperMethod === 'POST' && shopToggleMatch) {
    const id = decodeURIComponent(shopToggleMatch[1]);
    const existing = state.shoppingItems.find((s) => s.id === id);
    if (!existing) {
      throw new LocalStoreError('Không tìm thấy món trong giỏ đi chợ.', 404);
    }
    const updated = { ...existing, checked: !existing.checked };
    state.shoppingItems = state.shoppingItems.map((s) => (s.id === id ? updated : s));
    saveState(state);
    return { item: updated, shoppingItems: state.shoppingItems } as T;
  }

  const shopItemMatch = path.match(/^\/api\/shopping\/([^/]+)$/);
  if (shopItemMatch) {
    const id = decodeURIComponent(shopItemMatch[1]);
    const existing = state.shoppingItems.find((s) => s.id === id);
    if (!existing) {
      throw new LocalStoreError('Không tìm thấy món trong giỏ đi chợ.', 404);
    }

    if (upperMethod === 'PATCH') {
      const updated: ShoppingItem = {
        ...existing,
        name:
          typeof payload.name === 'string' && payload.name.trim()
            ? payload.name.trim()
            : existing.name,
        amount:
          typeof payload.amount === 'string' && payload.amount.trim()
            ? payload.amount.trim()
            : existing.amount,
        group:
          payload.group === 'fresh' || payload.group === 'pantry'
            ? payload.group
            : existing.group,
        checked: typeof payload.checked === 'boolean' ? payload.checked : existing.checked,
      };
      state.shoppingItems = state.shoppingItems.map((s) => (s.id === id ? updated : s));
      saveState(state);
      return { item: updated, shoppingItems: state.shoppingItems } as T;
    }

    if (upperMethod === 'DELETE') {
      state.shoppingItems = state.shoppingItems.filter((s) => s.id !== id);
      saveState(state);
      return { shoppingItems: state.shoppingItems } as T;
    }
  }

  // /api/journal
  if (path === '/api/journal') {
    if (upperMethod === 'GET') {
      let entries = [...state.journalEntries];
      const tag = query.get('tag');
      const q = (query.get('q') ?? '').trim().toLowerCase();
      if (tag === 'ngon' || tag === 'nhanh') {
        entries = entries.filter((e) => e.tags.includes(tag));
      }
      if (q) {
        entries = entries.filter(
          (e) => e.title.toLowerCase().includes(q) || e.note.toLowerCase().includes(q)
        );
      }
      return { journalEntries: entries } as T;
    }
    if (upperMethod === 'POST') {
      const recipeId =
        typeof payload.recipeId === 'string' ? payload.recipeId.trim() : 'tamagoyaki';
      const recipe = state.recipes.find((r) => r.id === recipeId);
      const note = typeof payload.note === 'string' ? payload.note.trim() : '';
      if (!note) {
        throw new LocalStoreError('Vui lòng nhập ghi chú nhật ký nấu ăn.', 400);
      }
      const durationMinutes = Number(payload.durationMinutes) || recipe?.durationMinutes || 15;
      const ratingLabel: 'Ngon xuất sắc' | 'Vừa miệng' =
        payload.ratingLabel === 'Vừa miệng' ? 'Vừa miệng' : 'Ngon xuất sắc';
      const now = new Date();
      const timeLabel =
        typeof payload.timeLabel === 'string' && payload.timeLabel.trim()
          ? payload.timeLabel.trim()
          : formatTodayTimeLabel(now);
      const tags: ('ngon' | 'nhanh')[] = Array.isArray(payload.tags)
        ? payload.tags.filter((t): t is 'ngon' | 'nhanh' => t === 'ngon' || t === 'nhanh')
        : [
            ...(ratingLabel === 'Ngon xuất sắc' ? (['ngon'] as const) : []),
            ...(durationMinutes <= 15 ? (['nhanh'] as const) : []),
          ];
      const entry: JournalEntry = {
        id: `j-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recipeId: recipe?.id ?? recipeId,
        title:
          typeof payload.title === 'string' && payload.title.trim()
            ? payload.title.trim()
            : recipe?.title || 'Món cơm nhà',
        image:
          typeof payload.image === 'string' && payload.image.trim()
            ? payload.image.trim()
            : recipe?.image || '',
        timeLabel,
        cookedAt: now.toISOString(),
        durationMinutes,
        ratingLabel,
        note,
        tags,
      };
      state.journalEntries = [entry, ...state.journalEntries];
      saveState(state);
      return { journalEntry: entry, journalEntries: state.journalEntries } as T;
    }
  }

  const journalMatch = path.match(/^\/api\/journal\/([^/]+)$/);
  if (journalMatch) {
    const id = decodeURIComponent(journalMatch[1]);
    const existing = state.journalEntries.find((j) => j.id === id);
    if (!existing) {
      throw new LocalStoreError('Không tìm thấy nhật ký món ăn.', 404);
    }

    if (upperMethod === 'PATCH') {
      const nextRating: 'Ngon xuất sắc' | 'Vừa miệng' =
        payload.ratingLabel === 'Ngon xuất sắc' || payload.ratingLabel === 'Vừa miệng'
          ? payload.ratingLabel
          : existing.ratingLabel;
      const nextNote =
        typeof payload.note === 'string' && payload.note.trim()
          ? payload.note.trim()
          : existing.note;
      const nextTags: ('ngon' | 'nhanh')[] = Array.isArray(payload.tags)
        ? payload.tags.filter((t): t is 'ngon' | 'nhanh' => t === 'ngon' || t === 'nhanh')
        : payload.ratingLabel !== undefined
          ? [
              ...(nextRating === 'Ngon xuất sắc' ? (['ngon'] as const) : []),
              ...(existing.durationMinutes <= 15 ? (['nhanh'] as const) : []),
            ]
          : existing.tags;

      const updated: JournalEntry = {
        ...existing,
        ratingLabel: nextRating,
        note: nextNote,
        tags: nextTags,
      };
      state.journalEntries = state.journalEntries.map((j) => (j.id === id ? updated : j));
      saveState(state);
      return { journalEntry: updated, journalEntries: state.journalEntries } as T;
    }

    if (upperMethod === 'DELETE') {
      state.journalEntries = state.journalEntries.filter((j) => j.id !== id);
      saveState(state);
      return { journalEntries: state.journalEntries } as T;
    }
  }

  // /api/skills
  if (upperMethod === 'GET' && path === '/api/skills') {
    return {
      skills: state.skills,
      quizzes: state.quizzes,
      quizAnsweredCorrect: state.quizzes.some((q) => q.answeredCorrect),
    } as T;
  }

  const skillToggleMatch = path.match(/^\/api\/skills\/([^/]+)\/toggle$/);
  if (upperMethod === 'POST' && skillToggleMatch) {
    const id = decodeURIComponent(skillToggleMatch[1]);
    const existing = state.skills.find((s) => s.id === id);
    if (!existing) {
      throw new LocalStoreError('Không tìm thấy bài học kỹ năng.', 404);
    }
    const updated = { ...existing, done: !existing.done };
    state.skills = state.skills.map((s) => (s.id === id ? updated : s));
    saveState(state);
    return { skill: updated, skills: state.skills } as T;
  }

  const skillPatchMatch = path.match(/^\/api\/skills\/([^/]+)$/);
  if (upperMethod === 'PATCH' && skillPatchMatch) {
    const id = decodeURIComponent(skillPatchMatch[1]);
    const existing = state.skills.find((s) => s.id === id);
    if (!existing) {
      throw new LocalStoreError('Không tìm thấy bài học kỹ năng.', 404);
    }
    const nextDone = typeof payload.done === 'boolean' ? payload.done : existing.done;
    const updated = { ...existing, done: nextDone };
    state.skills = state.skills.map((s) => (s.id === id ? updated : s));
    saveState(state);
    return { skill: updated, skills: state.skills } as T;
  }

  // /api/quizzes/:id/answer
  const quizAnswerMatch = path.match(/^\/api\/quizzes\/([^/]+)\/answer$/);
  if (upperMethod === 'POST' && quizAnswerMatch) {
    const id = decodeURIComponent(quizAnswerMatch[1]);
    const quiz = state.quizzes.find((q) => q.id === id);
    if (!quiz) {
      throw new LocalStoreError('Không tìm thấy câu hỏi kiểm tra.', 404);
    }
    const optionIndex = Number(payload.optionIndex);
    if (
      !Number.isInteger(optionIndex) ||
      optionIndex < 0 ||
      optionIndex >= quiz.options.length
    ) {
      throw new LocalStoreError('Lựa chọn câu trả lời không hợp lệ.', 400);
    }
    const isCorrect = Boolean(quiz.options[optionIndex].isCorrect);
    const updatedQuiz: QuizState = {
      ...quiz,
      selectedOptionIndex: optionIndex,
      answeredCorrect: isCorrect,
    };
    state.quizzes = state.quizzes.map((q) => (q.id === id ? updatedQuiz : q));
    saveState(state);
    return {
      quiz: updatedQuiz,
      isCorrect,
      feedback: isCorrect ? updatedQuiz.correctFeedback : updatedQuiz.wrongFeedback,
      quizAnsweredCorrect: state.quizzes.some((q) => q.answeredCorrect),
      quizzes: state.quizzes,
    } as T;
  }

  // /api/ai/messages
  if (path === '/api/ai/messages') {
    if (upperMethod === 'GET') {
      return { messages: state.aiMessages } as T;
    }
    if (upperMethod === 'DELETE') {
      state.aiMessages = [
        {
          id: `welcome-${Date.now()}`,
          role: 'model',
          text: INITIAL_AI_WELCOME_MESSAGE,
        },
      ];
      saveState(state);
      return { messages: state.aiMessages } as T;
    }
  }

  // /api/ai/chat
  if (upperMethod === 'POST' && path === '/api/ai/chat') {
    const message = typeof payload.message === 'string' ? payload.message.trim() : '';
    if (!message) {
      throw new LocalStoreError('Vui lòng nhập câu hỏi cho Mèo Bếp nhé!', 400);
    }

    const activeRecipeTitle =
      typeof payload.activeRecipeTitle === 'string' ? payload.activeRecipeTitle : undefined;
    const activeStepText =
      typeof payload.activeStepText === 'string' ? payload.activeStepText : undefined;
    const fridgeIngredients = Array.isArray(payload.fridgeIngredients)
      ? payload.fridgeIngredients.filter((x): x is string => typeof x === 'string')
      : undefined;

    const historySource = Array.isArray(payload.history)
      ? payload.history
      : state.aiMessages.filter((m) => !m.isError);
    const recentHistory = historySource
      .slice(-6)
      .filter(
        (item): item is { role: 'user' | 'model'; text: string } =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as { role?: unknown }).role === 'user' ||
            (item as { role?: unknown }).role === 'model') &&
          typeof (item as { text?: unknown }).text === 'string' &&
          (item as { text: string }).text.trim().length > 0
      );

    let reply: string | null = null;
    const apiKey = state.settings.geminiApiKey?.trim();
    if (apiKey) {
      try {
        reply = await callGeminiDirect(apiKey, message, recentHistory, {
          activeRecipeTitle,
          activeStepText,
          fridgeIngredients,
        });
      } catch {
        reply = null;
      }
    }

    if (!reply) {
      reply = buildOfflineCatReply(
        state,
        message,
        activeRecipeTitle,
        activeStepText,
        fridgeIngredients
      );
    }

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      role: 'user',
      text: message,
    };
    const modelMessage: ChatMessage = {
      id: `m-${Date.now() + 1}-${Math.random().toString(36).slice(2, 5)}`,
      role: 'model',
      text: reply,
    };

    state.aiMessages = [...state.aiMessages, userMessage, modelMessage];
    saveState(state);

    return {
      reply,
      userMessage,
      modelMessage,
      messages: state.aiMessages,
    } as T;
  }

  throw new LocalStoreError('API endpoint not found', 404);
}
