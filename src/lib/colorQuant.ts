import { WINE_COLOR_META } from '@/lib/catalog';
import type { WineColor } from '@/types/wset';

/**
 * colorQuant — утилиты цвета и квантователь фотографий для «Палитры из фото» (№7)
 * и «Полосы цвета» (№2). Восстановлено из v25 и вынесено в чистый модуль:
 *   • hexToRgb/rgbToHex/mixHex/luminance/colorDist — hex ↔ rgb, интерполяция,
 *     яркость и расстояние;
 *   • extractPalette — загрузка снимка и 4-битная квантизация с сатурационным
 *     взвешиванием (важность = счёт × (0.1 + 0.9·sat^0.7)) — заметные цвета
 *     вина не тонут под серым фоном стола;
 *   • nearestWsetColor — привязка произвольного hex к категории WSET.
 */

/** hex-строка → [r,g,b]; принимает #abc и #aabbcc. */
export function hexToRgb(hex: string): [number, number, number] | null {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** rgb → hex-строка (#rrggbb). */
export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Линейная интерполяция двух hex-цветов: mix('#fff','#000',0.25). */
export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  if (!ca || !cb) return a;
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex(ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k);
}

/** Относительная яркость (BTU-веса) 0…1 — для контраста подписей на свотчах. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex) ?? [0, 0, 0];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Взвешенное евклидово расстояние (глаз чувствительнее к зелёному). */
export function colorDist(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
}

/* ── Квантователь снимка → палитра доминирующих цветов ───────────────────── */
const MIN_BUCKET = 6; // баки мельче — шум
const MIN_DIST = 46; // слияние похожих оттенков

async function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  return img;
}

export interface PaletteSwatch {
  hex: string;
  /** Доля веса свотча в палитре 0…1 (с сатурационным бонусом). */
  weight: number;
}

/**
 * Квантизация снимка: 96×96 → баки 4 бита на канал → средний цвет бака →
 * дедупликация похожих → топ-6 с весами. Синхронно не ждём ничего тяжёлого:
 * 96×96 = 9216 пикселей, копейки.
 */
export async function extractPalette(dataUrl: string, count = 6): Promise<PaletteSwatch[]> {
  const img = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas 2d unavailable');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue; // прозрачное — мимо
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const key = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4);
    const acc = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    acc.count += 1;
    acc.r += r;
    acc.g += g;
    acc.b += b;
    buckets.set(key, acc);
  }

  const ranked = [...buckets.values()]
    .filter((v) => v.count >= MIN_BUCKET)
    .map((v) => ({ rgb: [v.r / v.count, v.g / v.count, v.b / v.count] as [number, number, number], count: v.count }))
    .sort((a, b) => b.count - a.count);

  // Дедупликация похожих оттенков (иначе 6 соседних оттенков одного цвета)
  const distinct: { rgb: [number, number, number]; count: number }[] = [];
  for (const v of ranked) {
    if (!distinct.some((d) => colorDist(d.rgb, v.rgb) < MIN_DIST) && (distinct.push(v), distinct.length >= 14)) break;
  }

  // Сатурационное взвешивание: яркий цвет вина весит больше серого фона
  const weighted = distinct.map((v) => {
    const max = Math.max(...v.rgb);
    const min = Math.min(...v.rgb);
    const sat = max > 0 ? (max - min) / max : 0;
    return { ...v, weight: v.count * (0.1 + 0.9 * Math.pow(sat, 0.7)) };
  });
  weighted.sort((a, b) => b.weight - a.weight);

  const top = weighted.slice(0, count);
  const total = top.reduce((s, v) => s + v.weight, 0) || 1;
  return top.map((v) => ({ hex: rgbToHex(v.rgb[0], v.rgb[1], v.rgb[2]), weight: v.weight / total }));
}

/* ── Привязка hex к категории WSET ────────────────────────────────────────── */

/** Ближайшая категория WSET для произвольного hex (по расстоянию до ядра). */
export function nearestWsetColor(hex: string): WineColor | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  let best: WineColor | null = null;
  let bestDist = Infinity;
  for (const [key, meta] of Object.entries(WINE_COLOR_META)) {
    const core = hexToRgb(meta.hex.core);
    if (!core) continue;
    const d = colorDist(rgb, core);
    if (d < bestDist) {
      bestDist = d;
      best = key as WineColor;
    }
  }
  return best;
}
