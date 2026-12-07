/**
 * Нейминг цвета вина по HEX (v29) — «что это за цвет буквами».
 *
 * Ответ на запрос пользователя: рядом с HEX (#C98C3C) показывать
 * человекочитаемое имя оттенка («янтарный»). Работает ПОЛНОСТЬЮ офлайн,
 * без внешних API: цвет конвертируется в CIE-Lab и ищется ближайший
 * (ΔE CIE76) в курируемом словаре энологических оттенков. Словарь
 * покрывает всю винную хроматику — от водянисто-белого до тёмно-гранатового,
 * включая точные HEX всех чипов палитр каталога, поэтому выбор из чипов
 * всегда даёт каноническое имя, а произвольный цвет с фото/диска —
 * ближайшее «плюс-минус» имя (точность осознанно грубая, по договорённости).
 *
 * Имена — RU-ключи, EN берётся через T() из tr.ts (как весь каталог).
 */

/** Запись словаря: эталонный HEX + RU-имя (ключ локализации). */
export interface NamedWineColor {
  hex: string;
  name: string;
}

/**
 * Курируемый словарь. HEX подобраны под палитры каталога (чипы «Глаз»)
 * и расширены промежуточными ступенями для честного nearest-поиска:
 * произвольный цвет с диска или из фото-палитры попадает в разумное имя.
 */
export const NAMED_WINE_COLORS: readonly NamedWineColor[] = [
  /* белые и «к краю бокала» */
  { hex: '#fdfbf4', name: 'почти бесцветный' },
  { hex: '#f4f6e8', name: 'стально-водянистый' },
  { hex: '#f0f5d9', name: 'зеленоватый' },
  { hex: '#eef2c9', name: 'светло-зеленоватый' },
  { hex: '#e6eec0', name: 'лимонно-зелёный' },
  { hex: '#dce8a6', name: 'жёлто-зелёный' },
  { hex: '#f0e3a4', name: 'лимонный' },
  { hex: '#e7dfc9', name: 'бледно-соломенный' },
  { hex: '#e2c06f', name: 'золотистый' },
  { hex: '#ecd69a', name: 'светло-золотистый' },
  { hex: '#d9a95c', name: 'тёмно-золотистый' },
  { hex: '#c2a672', name: 'тёмно-соломенный' },
  { hex: '#c98c3c', name: 'янтарный' },
  { hex: '#a65223', name: 'медно-ржавый' },
  { hex: '#dd8a57', name: 'апельсиновый' },
  { hex: '#b8764b', name: 'чайный' },
  { hex: '#b3524a', name: 'терракотовый' },
  { hex: '#8f6231', name: 'коричневый' },
  { hex: '#5c2b1e', name: 'тёмно-коричневый' },
  /* розе */
  { hex: '#fae3e8', name: 'водянисто-розовый' },
  { hex: '#f6cdd8', name: 'светло-розовый' },
  { hex: '#f0b4c4', name: 'розовый' },
  { hex: '#d9aab3', name: 'светло-водянистый' },
  { hex: '#f4bb9e', name: 'светло-лососевый' },
  { hex: '#efa07c', name: 'лососевый' },
  { hex: '#e8aa92', name: 'луковая шелуха' },
  { hex: '#e8a377', name: 'медный' },
  /* красные */
  { hex: '#691e3c', name: 'пурпурный' },
  { hex: '#8a3050', name: 'пурпурно-розовый' },
  { hex: '#7a6c8a', name: 'серо-пурпурный' },
  { hex: '#58225c', name: 'фиолетовый' },
  { hex: '#8e1c32', name: 'рубиновый' },
  { hex: '#a83248', name: 'светло-рубиновый' },
  { hex: '#a83a5c', name: 'малиновый' },
  { hex: '#7c2245', name: 'вишнёвый' },
  { hex: '#8a2f39', name: 'гранатовый' },
  { hex: '#6d1425', name: 'тёмно-гранатовый' },
  { hex: '#4a1220', name: 'глубоко-тёмный' },
  { hex: '#9a4e2d', name: 'кирпичный' },
  { hex: '#b06a42', name: 'рыжеватый' },
  { hex: '#a0522d', name: 'медно-красный' },
];

/* ── CIE-Lab: честный перцептивный nearest вместо наивного RGB ───────────── */

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** HEX (#RGB/#RRGGBB/#RRGGBBAA) → [L, a, b] (D65, 2°). Битый ввод → null. */
function hexToLab(hex: string): [number, number, number] | null {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 8) h = h.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const r = srgbToLinear(parseInt(h.slice(0, 2), 16));
  const g = srgbToLinear(parseInt(h.slice(2, 4), 16));
  const b = srgbToLinear(parseInt(h.slice(4, 6), 16));
  /* sRGB → XYZ (D65) */
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;
  /* XYZ → Lab */
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const LAB_CACHE = NAMED_WINE_COLORS.map((c) => ({ ...c, lab: hexToLab(c.hex) as [number, number, number] }));

export interface WineColorNameResult {
  /** RU-имя оттенка (ключ T()). */
  name: string;
  /** ΔE CIE76 до эталона: < 10 — очень близко, больше — «плюс-минус». */
  delta: number;
}

/**
 * Ближайшее энологическое имя для произвольного HEX.
 * null — HEX не распарсился (пусто/мусор из бэкапа).
 */
export function wineColorName(hex: string | null | undefined): WineColorNameResult | null {
  if (!hex) return null;
  const lab = hexToLab(hex);
  if (!lab) return null;
  let best: WineColorNameResult | null = null;
  for (const c of LAB_CACHE) {
    const d = Math.sqrt((lab[0] - c.lab[0]) ** 2 + (lab[1] - c.lab[1]) ** 2 + (lab[2] - c.lab[2]) ** 2);
    if (best === null || d < best.delta) best = { name: c.name, delta: d };
  }
  return best;
}
