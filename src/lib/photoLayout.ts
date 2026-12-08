/**
 * photoLayout (v29.2) — «умные строки»: раскладка фотографий в экспорте
 * по их родной ориентации, без растяжения и без кропа.
 *
 * Проблема (диагноз демо print-redesign-v4): альбом печати и standalone HTML
 * ставили все фото в одинаковые ячейки с `object-fit: cover` — вертикальные
 * снимки становились столбами, горизонтальные обрезались до половины. При
 * этом ширина/высота КАЖДОГО фото уже хранятся в записи (PhotoAttachment,
 * компрессор пишет их при загрузке, EXIF-поворот учтён) — ориентация известна
 * на этапе сборки экспорта, печатный движок телефона ничего не должен
 * «понимать»: раскладка пришивается в разметку точными миллиметрами.
 *
 * Алгоритм «Вариант A · умные строки» (одобрен по демо v4, стр. 2):
 *   ratio r = w / h;  landscape ≥ 1.08 · portrait ≤ 0.92 · иначе square
 *   строки: ландшафт — один на строку; портреты — парами (хвост — в пару
 *   к квадрату); квадрат — сам или в пару к портрету.
 *   высота строки h = (W − зазоры) / Σ(ratio), с потолком по типу строки
 *   (пара 54 мм, ландшафт 56 мм, одиночки 60–72 мм); если потолок сработал —
 *   строка уже всей ширины и центрируется.
 *   Рамка каждого фото = родной ratio снимка (aspect-ratio в атрибутах),
 *   `object-fit: cover` остаётся только страховкой от суб-пиксельных
 *   округлений печатного движка → ни один пиксель фото не обрезан.
 *
 * Один модуль обслуживает и печатный лист (PrintableTastingSheet), и
 * автономный HTML (buildStandaloneHtml) — PDF и файл выглядят одинаково.
 * Старые записи без width/height (миграции до слотовой модели) считаются
 * квадратом 1:1 — рамка честная, cover подгонит содержимое без искажений.
 */
import type { PhotoAttachment } from '@/types/tasting';

export type PhotoOrientation = 'landscape' | 'portrait' | 'square';

/** Ширина контента A4: 210 мм − 2×15 мм полей @page. */
export const CONTENT_MM = 180;
/** Зазор между кадрами в строке. */
export const GAP_MM = 4;

/** Потолки высоты строк (мм) — как в одобренном демо v4 «Вариант A». */
export const CAP_PAIR = 54; // пара портретов/квадратов
export const CAP_LANDSCAPE = 56; // одиночный ландшафт
export const CAP_PORTRAIT = 72; // одиночный портрет (хвост без пары)
export const CAP_SQUARE = 60; // одиночный квадрат
export const CAP_MANY = 48; // страховка для строк из 3+ кадров

/** Потолки высоты героя (мудборд/аверс) — демо: ландшафт 70 мм. */
export const HERO_CAP_LANDSCAPE = 70;
export const HERO_CAP_PORTRAIT = 112;
export const HERO_CAP_SQUARE = 96;

/** Ориентация по сохранённым размерам. Некорректные/старые записи → square. */
export function photoOrientation(width?: number | null, height?: number | null): PhotoOrientation {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 'square';
  const r = w / h;
  if (r >= 1.08) return 'landscape';
  if (r <= 0.92) return 'portrait';
  return 'square';
}

/** Родное соотношение сторон как числа (square-фолбэк для старых записей). */
export function photoRatio(width?: number | null, height?: number | null): number {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 1;
  return w / h;
}

/** Значение для CSS aspect-ratio в атрибутах кадра. */
export function aspectRatioAttr(width?: number | null, height?: number | null): string {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return '1 / 1';
  return `${w} / ${h}`;
}

export interface PhotoFrame {
  photo: PhotoAttachment;
  /** Точный размер кадра в миллиметрах (ratio рамки = ratio снимка). */
  wMm: number;
  hMm: number;
}

export interface PhotoRow {
  frames: PhotoFrame[];
  /** Высота строки (все кадры строки одной высоты). */
  hMm: number;
  /** true — строка заняла всю ширину контента; false — уже, центрируется. */
  full: boolean;
}

/** Кадр героя: родной ratio, высота ≤ потолка по ориентации, ширина ≤ контента. */
export function heroFrame(photo: PhotoAttachment): PhotoFrame {
  const r = photoRatio(photo.width, photo.height);
  const o = photoOrientation(photo.width, photo.height);
  const cap = o === 'landscape' ? HERO_CAP_LANDSCAPE : o === 'portrait' ? HERO_CAP_PORTRAIT : HERO_CAP_SQUARE;
  const hMm = Math.min(cap, CONTENT_MM / r);
  const wMm = hMm * r;
  return { photo, wMm: Math.round(wMm * 10) / 10, hMm: Math.round(hMm * 10) / 10 };
}

/**
 * Разложить альбом на «умные строки»: ландшафт — один, портреты — парами,
 * квадрат — сам или в пару к портрету. Высота строки = (W − зазоры)/Σratio
 * с потолком по типу строки; при срабатывании потолка строка уже всей
 * ширины и центрируется. Ряд не рвётся между страницами (break-inside
 * вешается на строку в CSS).
 */
export function layoutAlbum(photos: PhotoAttachment[]): PhotoRow[] {
  const rest = [...photos];
  const rows: PhotoRow[] = [];

  while (rest.length > 0) {
    const first = rest.shift() as PhotoAttachment;
    const o1 = photoOrientation(first.width, first.height);

    let pair: PhotoAttachment | null = null;
    if (o1 !== 'landscape') {
      // Партнёр: сначала той же ориентации, затем любой не-ландшафт.
      const same = rest.findIndex((p) => photoOrientation(p.width, p.height) === o1);
      const anyNonLandscape = rest.findIndex((p) => photoOrientation(p.width, p.height) !== 'landscape');
      const idx = same >= 0 ? same : anyNonLandscape;
      if (idx >= 0) pair = rest.splice(idx, 1)[0] ?? null;
    }

    const frames = pair ? [first, pair] : [first];
    const ratios = frames.map((p) => photoRatio(p.width, p.height));
    const sumR = ratios.reduce((a, b) => a + b, 0);

    const cap =
      frames.length >= 3
        ? CAP_MANY
        : pair
          ? CAP_PAIR
          : o1 === 'landscape'
            ? CAP_LANDSCAPE
            : o1 === 'portrait'
              ? CAP_PORTRAIT
              : CAP_SQUARE;

    const usable = CONTENT_MM - GAP_MM * (frames.length - 1);
    const hFull = usable / sumR;
    const hMm = Math.min(cap, hFull);
    const out: PhotoFrame[] = frames.map((p, i) => ({
      photo: p,
      wMm: Math.round(hMm * (ratios[i] ?? 1) * 10) / 10,
      hMm: Math.round(hMm * 10) / 10,
    }));

    rows.push({ frames: out, hMm: Math.round(hMm * 10) / 10, full: hFull <= cap });
  }

  return rows;
}
