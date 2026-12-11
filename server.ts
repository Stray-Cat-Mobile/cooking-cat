import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const {
      message,
      history = [],
      activeRecipeTitle,
      activeStepText,
      fridgeIngredients = [],
    } = req.body ?? {};

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Vui lòng nhập câu hỏi cho Mèo Bếp nhé!' });
      return;
    }

    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chưa tìm thấy GEMINI_API_KEY trên máy chủ. Hãy kiểm tra phần Settings > Secrets trong AI Studio.',
      });
      return;
    }

    const contextParts: string[] = [];
    if (activeRecipeTitle) {
      contextParts.push(`Món người dùng đang xem/nấu: ${activeRecipeTitle}.`);
    }
    if (activeStepText) {
      contextParts.push(`Bước hiện tại: ${activeStepText}.`);
    }
    if (Array.isArray(fridgeIngredients) && fridgeIngredients.length > 0) {
      contextParts.push(`Nguyên liệu sẵn có trong tủ lạnh: ${fridgeIngredients.join(', ')}.`);
    }

    const systemInstruction = [
      'Bạn là Mèo Bếp Sakura dễ thương, ấm áp và kiên nhẫn, chuyên hướng dẫn người mới tập nấu cơm nhà.',
      'Hãy trả lời bằng tiếng Việt tự nhiên, gần gũi, rõ ràng, tối đa 2-4 câu ngắn gọn để người dùng dễ nghe khi tay đang bận nấu.',
      'Không dùng ký hiệu markdown phức tạp hay danh sách dài dòng. Đưa ra mẹo thực tế, an toàn và dễ thay thế nguyên liệu.',
      contextParts.length > 0 ? `Bối cảnh bếp hiện tại: ${contextParts.join(' ')}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const recentHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .filter(
            (item): item is { role: 'user' | 'model'; text: string } =>
              item &&
              (item.role === 'user' || item.role === 'model') &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
      : [];

    const contents = [
      ...recentHistory.map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      })),
      {
        role: 'user',
        parts: [{ text: message.trim() }],
      },
    ];

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Mèo Bếp chưa nghĩ ra câu trả lời, bạn thử hỏi lại nhé!' });
      return;
    }

    res.json({ reply });
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string };
    const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
    const rawMsg = errorObj?.message || 'Lỗi kết nối Gemini API';

    if (status === 403 || status === 400 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
      res.status(status).json({
        error: 'API key chưa hợp lệ hoặc thiếu quyền truy cập. Vui lòng kiểm tra trong Settings > Secrets.',
      });
      return;
    }
    if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'Mèo Bếp đang hơi quá tải một chút, bạn đợi vài giây rồi thử lại nhé!',
      });
      return;
    }

    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: 'Không thể kết nối tới Mèo Bếp AI lúc này. Vui lòng thử lại sau.',
    });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Bep Meo Sakura server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
