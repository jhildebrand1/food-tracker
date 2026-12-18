import type { FoodCandidate } from '../types/models';

export interface OffRawProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  nutriments?: Record<string, number | string | undefined>;
}

function toNum(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function roundMacro(val: number | null): number {
  if (val === null || !Number.isFinite(val) || val < 0) return 0;
  return Math.round(val * 10) / 10;
}

export function normalizeOffProduct(
  raw: OffRawProduct,
  source: 'barcode' | 'search',
): FoodCandidate | null {
  const name = raw.product_name?.trim();
  if (!name) return null;

  const n = raw.nutriments ?? {};
  const kcalServing =
    toNum(n['energy-kcal_serving']) ??
    (toNum(n['energy_serving']) !== null
      ? (toNum(n['energy_serving']) as number) / 4.184
      : null);
  const kcal100 =
    toNum(n['energy-kcal_100g']) ??
    (toNum(n['energy_100g']) !== null
      ? (toNum(n['energy_100g']) as number) / 4.184
      : null);

  const hasServingMacros =
    kcalServing !== null ||
    toNum(n['proteins_serving']) !== null ||
    toNum(n['carbohydrates_serving']) !== null ||
    toNum(n['fat_serving']) !== null;

  const useServing = hasServingMacros && Boolean(raw.serving_size?.trim());

  const calories = Math.round(
    (useServing ? kcalServing : kcal100) ?? kcalServing ?? 0,
  );
  const proteinG = roundMacro(
    useServing
      ? toNum(n['proteins_serving'])
      : toNum(n['proteins_100g']) ?? toNum(n['proteins_serving']),
  );
  const carbsG = roundMacro(
    useServing
      ? toNum(n['carbohydrates_serving'])
      : toNum(n['carbohydrates_100g']) ?? toNum(n['carbohydrates_serving']),
  );
  const fatG = roundMacro(
    useServing
      ? toNum(n['fat_serving'])
      : toNum(n['fat_100g']) ?? toNum(n['fat_serving']),
  );

  const brand = raw.brands?.split(',')[0]?.trim();
  const displayName =
    brand && !name.toLowerCase().includes(brand.toLowerCase())
      ? `${brand} — ${name}`
      : name;

  const servingLabel = useServing
    ? raw.serving_size!.trim()
    : raw.serving_size?.trim() && hasServingMacros
      ? raw.serving_size.trim()
      : '100g';

  return {
    name: displayName,
    brand,
    servingLabel,
    calories: Math.max(0, calories),
    proteinG,
    carbsG,
    fatG,
    source,
    barcode: raw.code ? String(raw.code) : undefined,
  };
}

export async function lookupBarcode(
  barcode: string,
): Promise<FoodCandidate | null> {
  const clean = barcode.replace(/\s+/g, '').trim();
  if (!clean) return null;

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
    clean,
  )}.json?fields=code,product_name,brands,serving_size,nutriments`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Barcode lookup failed (${res.status}).`);
  }
  const data = (await res.json()) as {
    status?: number;
    product?: OffRawProduct;
  };
  if (data.status !== 1 || !data.product) return null;
  return normalizeOffProduct(
    { ...data.product, code: data.product.code || clean },
    'barcode',
  );
}

export async function searchOpenFoodFacts(
  query: string,
  signal?: AbortSignal,
): Promise<FoodCandidate[]> {
  const clean = query.trim();
  if (!clean) return [];

  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
    clean,
  )}&search_simple=1&action=process&json=1&page_size=12&fields=code,product_name,brands,serving_size,nutriments`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Food search failed (${res.status}).`);
  }
  const data = (await res.json()) as { products?: OffRawProduct[] };
  return (data.products ?? [])
    .map((p) => normalizeOffProduct(p, 'search'))
    .filter((item): item is FoodCandidate => item !== null && item.calories > 0);
}
