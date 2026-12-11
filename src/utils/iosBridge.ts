export type HapticStyle = 'light' | 'medium' | 'success' | 'warning' | 'error';

interface WKMessageHandler {
  postMessage: (message: unknown) => void;
}

interface BepMeoWindow extends Window {
  webkit?: {
    messageHandlers?: {
      iosApi?: WKMessageHandler;
      haptics?: WKMessageHandler;
      tts?: WKMessageHandler;
      reminder?: WKMessageHandler;
      theme?: WKMessageHandler;
    };
  };
  __bepMeoIosResolve?: (requestId: string, status: number, payload: unknown) => void;
}

export class IosBridgeError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'IosBridgeError';
    this.status = status;
    this.data = data;
  }
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  timerId: number;
}

const pendingRequests = new Map<string, PendingRequest>();
let requestCounter = 0;

function getBepMeoWindow(): BepMeoWindow | null {
  if (typeof window === 'undefined') return null;
  return window as BepMeoWindow;
}

function ensureResolverInstalled(win: BepMeoWindow): void {
  if (typeof win.__bepMeoIosResolve === 'function') return;

  win.__bepMeoIosResolve = (requestId: string, status: number, payload: unknown) => {
    const pending = pendingRequests.get(requestId);
    if (!pending) return;

    pendingRequests.delete(requestId);
    window.clearTimeout(pending.timerId);

    let parsedPayload = payload;
    if (typeof payload === 'string') {
      try {
        parsedPayload = payload ? JSON.parse(payload) : null;
      } catch {
        parsedPayload = payload;
      }
    }

    if (status >= 200 && status < 300) {
      pending.resolve(parsedPayload);
      return;
    }

    const message =
      parsedPayload &&
      typeof parsedPayload === 'object' &&
      'error' in parsedPayload &&
      typeof (parsedPayload as { error?: unknown }).error === 'string'
        ? (parsedPayload as { error: string }).error
        : `Yêu cầu iOS thất bại (HTTP ${status})`;

    pending.reject(new IosBridgeError(message, status, parsedPayload));
  };
}

export function isNativeIos(): boolean {
  const win = getBepMeoWindow();
  return Boolean(win?.webkit?.messageHandlers?.iosApi);
}

export function invokeIosApi<T>(
  method: string,
  path: string,
  body?: unknown,
  timeoutMs = 25000
): Promise<T> {
  const win = getBepMeoWindow();
  const handler = win?.webkit?.messageHandlers?.iosApi;
  if (!win || !handler) {
    return Promise.reject(new IosBridgeError('iOS native bridge không khả dụng.', 0));
  }

  ensureResolverInstalled(win);

  const requestId = `ios_${Date.now()}_${++requestCounter}`;

  return new Promise<T>((resolve, reject) => {
    const timerId = window.setTimeout(() => {
      if (!pendingRequests.has(requestId)) return;
      pendingRequests.delete(requestId);
      reject(new IosBridgeError('Hết thời gian chờ phản hồi từ dữ liệu iOS.', 408));
    }, timeoutMs);

    pendingRequests.set(requestId, {
      resolve: resolve as (value: unknown) => void,
      reject,
      timerId,
    });

    try {
      handler.postMessage({
        requestId,
        method: method.toUpperCase(),
        path,
        body: body === undefined ? null : body,
      });
    } catch (err) {
      pendingRequests.delete(requestId);
      window.clearTimeout(timerId);
      reject(
        new IosBridgeError(
          err instanceof Error ? err.message : 'Không thể gửi yêu cầu tới iOS.',
          0
        )
      );
    }
  });
}

export function triggerHaptic(style: HapticStyle = 'light'): void {
  try {
    const handler = getBepMeoWindow()?.webkit?.messageHandlers?.haptics;
    handler?.postMessage({ style });
  } catch {
    // Ignore haptic bridge errors
  }
}

export function nativeSpeak(
  text: string,
  options?: { rate?: number; language?: string }
): boolean {
  try {
    const handler = getBepMeoWindow()?.webkit?.messageHandlers?.tts;
    if (!handler) return false;
    handler.postMessage({
      action: 'speak',
      text,
      rate: options?.rate ?? 0.98,
      language: options?.language ?? 'vi-VN',
    });
    return true;
  } catch {
    return false;
  }
}

export function nativeStopSpeak(): boolean {
  try {
    const handler = getBepMeoWindow()?.webkit?.messageHandlers?.tts;
    if (!handler) return false;
    handler.postMessage({ action: 'stop' });
    return true;
  } catch {
    return false;
  }
}

export function syncIosDailyReminder(time: string | null): void {
  try {
    const handler = getBepMeoWindow()?.webkit?.messageHandlers?.reminder;
    if (!handler) return;
    if (time && /^\d{2}:\d{2}$/.test(time)) {
      handler.postMessage({ action: 'schedule', time });
    } else {
      handler.postMessage({ action: 'cancel' });
    }
  } catch {
    // Ignore notification reminder bridge errors
  }
}
