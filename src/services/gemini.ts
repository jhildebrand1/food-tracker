import type { GeminiDraftItem } from '../types/models';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export interface GeminiEstimateRequest {
  apiKey: string;
  text: string;
  imageBase64?: string;
  imageMimeType?: string;
  previousItems?: GeminiDraftItem[];
  refinementNote?: string;
  model?: string;
}

interface RawGeminiItem {
  name?: unknown;
  servingLabel?: unknown;
  calories?: unknown;
  proteinG?: unknown;
  carbsG?: unknown;
  fatG?: unknown;
  assumptions?: unknown;
}

function cleanNum(val: unknown, decimals = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

export function parseGeminiFoodResponse(rawText: string): GeminiDraftItem[] {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(withoutFences);
  } catch {
    const jsonMatch = withoutFences.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error('Gemini returned an unexpected non-JSON response.');
    }
    parsed = JSON.parse(jsonMatch[0]);
  }

  const rawItems: RawGeminiItem[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { items?: unknown }).items)
      ? ((parsed as { items: RawGeminiItem[] }).items)
      : [];

  if (rawItems.length === 0) {
    throw new Error('Gemini could not identify any food items from your input.');
  }

  return rawItems.map((item, idx) => ({
    tempId: `gemini-${Date.now()}-${idx}`,
    selected: true,
    name: String(item.name || `Food Item ${idx + 1}`).trim(),
    servingLabel: String(item.servingLabel || '1 serving').trim(),
    calories: cleanNum(item.calories, 0),
    proteinG: cleanNum(item.proteinG, 1),
    carbsG: cleanNum(item.carbsG, 1),
    fatG: cleanNum(item.fatG, 1),
    assumptions: item.assumptions ? String(item.assumptions).trim() : undefined,
    source: 'gemini',
  }));
}

export async function estimateFoodWithGemini(
  req: GeminiEstimateRequest,
): Promise<GeminiDraftItem[]> {
  const apiKey = req.apiKey.trim();
  if (!apiKey) {
    throw new Error(
      'No Gemini API key configured. Add your free Google AI Studio key in Settings.',
    );
  }

  const model = req.model || DEFAULT_GEMINI_MODEL;
  const parts: Array<Record<string, unknown>> = [];

  const instructions = [
    'You are a precise nutrition estimator.',
    'Analyze the food description and/or image (meal photo or nutrition label) and estimate calories and macros.',
    'Rules:',
    '1. If the user describes multiple distinct items (e.g. "2 eggs, toast with butter, and black coffee"), split them into separate items in the `items` array.',
    '2. If it is a single combined dish (e.g. "chicken burrito bowl") or a single packaged item, keep it as 1 item.',
    '3. Keep names concise and readable. Put portion details in `servingLabel`.',
    '4. Return realistic nutrition estimates: `calories` (integer kcal), `proteinG` (grams), `carbsG` (grams), `fatG` (grams), and brief `assumptions` (e.g. "assumed 1 tbsp butter").',
    '5. Respond ONLY with valid JSON: {"items":[{"name":string,"servingLabel":string,"calories":number,"proteinG":number,"carbsG":number,"fatG":number,"assumptions":string}]}',
  ].join('\n');

  let userPrompt = instructions;
  if (req.text.trim()) {
    userPrompt += `\n\nFood description:\n${req.text.trim()}`;
  } else if (req.imageBase64) {
    userPrompt +=
      '\n\nEstimate all visible food items (or read the nutrition label) in the attached photo.';
  }

  if (req.previousItems && req.previousItems.length > 0 && req.refinementNote?.trim()) {
    userPrompt += `\n\nPrevious estimate JSON:\n${JSON.stringify({
      items: req.previousItems.map((i) => ({
        name: i.name,
        servingLabel: i.servingLabel,
        calories: i.calories,
        proteinG: i.proteinG,
        carbsG: i.carbsG,
        fatG: i.fatG,
      })),
    })}`;
    userPrompt += `\n\nUser correction/refinement:\n${req.refinementNote.trim()}\nUpdate the items JSON accordingly.`;
  }

  parts.push({ text: userPrompt });

  if (req.imageBase64) {
    parts.push({
      inline_data: {
        mime_type: req.imageMimeType || 'image/jpeg',
        data: req.imageBase64,
      },
    });
  }

  const res = await fetch(
    `${GEMINI_BASE}/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    },
  );

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(
      errPayload?.error?.message ||
        `Gemini API request failed (${res.status}). Check your API key in Settings.`,
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const textOut =
    data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!textOut) {
    throw new Error('Gemini returned an empty response.');
  }

  return parseGeminiFoodResponse(textOut);
}

export async function testGeminiApiKey(apiKey: string): Promise<boolean> {
  const clean = apiKey.trim();
  if (!clean) return false;
  const res = await fetch(
    `${GEMINI_BASE}/models?key=${encodeURIComponent(clean)}&pageSize=1`,
  );
  return res.ok;
}
