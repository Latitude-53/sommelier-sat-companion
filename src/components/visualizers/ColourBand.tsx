import { useId, useState } from 'react';
import { WINE_COLOR_META } from '@/lib/catalog';
import { mixHex } from '@/lib/colorQuant';
import { InteractiveDisc } from '@/components/visualizers/InteractiveDisc';
import { T } from '@/lib/tr';
import type { WineColor } from '@/types/wset';

/** Доля радиуса/полосы, занимаемая каймой — тот же словарь, что у диска. */
const RIM_FRACTION: Record<'none' | 'narrow' | 'medium' | 'wide', number> = {
  none: 0.05,
  narrow: 0.11,
  medium: 0.18,
  wide: 0.27,
};

const BAND_W = 200; // viewBox ширина
const BAND_H = 28; // viewBox высота

/** Радиус кружка в viewBox диска (круг r=47 в сетке 100) — для радиальной пробы. */
const DISK_R_NORM = 0.94;

/**
 * HEX-визир полосы: позиция x (0…1) → смешение кайма/ядро.
 * Крайние зоны (кайма) держат цвет каймы, к центру — доля ядра растёт.
 */
function probeHex(x: number, core: string, rim: string, rimFraction: number): { hex: string; k: number } {
  const d = Math.abs(0.5 - x) * 2; // 0 в центре, 1 у края
  if (d >= 1 - 2 * rimFraction) return { hex: rim.toUpperCase(), k: 0 };
  const k = 1 - d / (1 - 2 * rimFraction);
  return { hex: mixHex(rim, core, k).toUpperCase(), k };
}

/**
 * №2 «Цвет: диск и срез» — два ракурса одного вина:
 * диск — вид сверху (как оценивают цвет, наклонившись над бокалом),
 * полоса — срез в профиль (кайма у стенок, ядро в центре).
 * Наведение/тап на любую поверхность — общий визир с HEX-пробой:
 * на диске проба радиальная (центр = ядро → край = кайма), на полосе — профильная.
 * Восстановлено из v25/v26 + диск возвращён по запросу («кружок то мы потеряли»).
 */
export function ColourBand({
  coreHex,
  rimHex,
  color,
  rimWidth = null,
}: {
  coreHex: string | null;
  rimHex: string | null;
  color: WineColor | null;
  /** Ширина каймы (Pro-режим); null — мягкий переход по умолчанию. */
  rimWidth?: 'none' | 'narrow' | 'medium' | 'wide' | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradId = `band-grad-${uid}`;
  const sheenId = `band-sheen-${uid}`;
  const [x, setX] = useState(0.5);
  /** Активная проба диска: позиция маркера (%) + нормированный радиус; null — визир на полосе. */
  const [diskPos, setDiskPos] = useState<{ x: number; y: number; r: number } | null>(null);

  const meta = color ? WINE_COLOR_META[color] : null;
  const core = coreHex ?? meta?.hex.core ?? null;
  const rim = rimHex ?? meta?.hex.rim ?? null;
  const rimFraction = rimWidth ? RIM_FRACTION[rimWidth] : 0.15;
  const alive = core !== null;

  const track = (clientX: number, el: HTMLElement): void => {
    const rect = el.getBoundingClientRect();
    setX(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)));
    setDiskPos(null);
  };

  const diskTrack = (clientX: number, clientY: number, el: HTMLElement): void => {
    const rect = el.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const dx = cx - rect.width / 2;
    const dy = cy - rect.height / 2;
    const dist = Math.hypot(dx, dy);
    const maxDist = (rect.width / 2) * DISK_R_NORM;
    const f = dist > maxDist && dist > 0 ? maxDist / dist : 1; // маркер прижимаем к кружку
    setDiskPos({
      x: ((rect.width / 2 + dx * f) / rect.width) * 100,
      y: ((rect.height / 2 + dy * f) / rect.height) * 100,
      r: Math.min(1, dist / maxDist),
    });
  };

  if (!alive) {
    return (
      <div className="rounded-xl border border-dashed border-hairline/80 px-4 py-5 text-center">
        <p className="text-[11px] uppercase tracking-widest text-ink-faint">{T('Цвет: диск и срез')}</p>
        <p className="text-[11.5px] text-ink-faint mt-1 leading-snug">
          {T('Оживёт после выбора цвета ядра: вид сверху — диск, срез в профиль — кайма по краям, ядро в центре.')}
        </p>
      </div>
    );
  }

  const rimColor = rim ?? core;
  const bandProbe = probeHex(x, core, rimColor, rimFraction);
  // Активная проба: на диске — радиальная (центр = ядро → край = кайма), иначе профильная.
  const active = diskPos
    ? {
        hex: mixHex(rimColor, core, diskPos.r <= 1 - rimFraction ? 1 : Math.max(0, (1 - diskPos.r) / rimFraction)).toUpperCase(),
        k: diskPos.r <= 1 - rimFraction ? 1 : Math.max(0, (1 - diskPos.r) / rimFraction),
      }
    : bandProbe;

  return (
    <div className="rounded-xl border border-hairline bg-cellar-deep/40 p-3">
      <div className="flex items-baseline justify-between gap-2 mb-2.5 flex-wrap">
        <span className="text-[13px] font-semibold text-ink">{T('Цвет: диск и срез')}</span>
        <span className="text-[11px] text-ink-faint">{T('вид сверху + срез в профиль · наведите — визир HEX')}</span>
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        {/* Диск — вид сверху: как цвет видят, наклонившись над бокалом */}
        <div className="w-[104px] sm:w-[116px] shrink-0">
          <div
            className="relative cursor-crosshair select-none"
            data-noswipe
            onMouseMove={(e) => diskTrack(e.clientX, e.clientY, e.currentTarget)}
            onTouchStart={(e) => {
              const tch = e.touches[0];
              if (tch) diskTrack(tch.clientX, tch.clientY, e.currentTarget);
            }}
            onTouchMove={(e) => {
              const tch = e.touches[0];
              if (tch) diskTrack(tch.clientX, tch.clientY, e.currentTarget);
            }}
          >
            <InteractiveDisc
              coreHex={coreHex}
              rimHex={rimHex}
              color={color}
              rimWidth={rimWidth}
              size={112}
              legend={false}
              className="block w-full h-auto"
            />
            {diskPos && (
              <span
                aria-hidden
                className="pointer-events-none absolute"
                style={{ left: `${diskPos.x}%`, top: `${diskPos.y}%`, transform: 'translate(-50%,-50%)' }}
              >
                <span
                  className="block w-[9px] h-[9px] rounded-full border border-black/50"
                  style={{ background: active.hex, boxShadow: `0 0 6px ${active.hex}88` }}
                />
              </span>
            )}
          </div>
          <p className="text-center text-[8.5px] uppercase tracking-[0.16em] text-ink-faint mt-1.5">{T('вид сверху')}</p>
        </div>

        {/* Полоса — срез в профиль: кайма по краям, ядро в центре */}
        <div className="flex-1 min-w-0">
          <div
            className="relative cursor-crosshair select-none rounded-lg overflow-hidden"
            data-noswipe
            onMouseMove={(e) => track(e.clientX, e.currentTarget)}
            onTouchStart={(e) => {
              const tch = e.touches[0];
              if (tch) track(tch.clientX, e.currentTarget);
            }}
            onTouchMove={(e) => {
              const tch = e.touches[0];
              if (tch) track(tch.clientX, e.currentTarget);
            }}
          >
            <svg
              viewBox={`0 0 ${BAND_W} ${BAND_H}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={T('Полоса цвета: градиент кайма — ядро — кайма')}
              className="block w-full h-14"
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor={rimColor} />
                  <stop offset={rimFraction} stopColor={rimColor} />
                  <stop offset="0.5" stopColor={core} />
                  <stop offset={1 - rimFraction} stopColor={rimColor} />
                  <stop offset="1" stopColor={rimColor} />
                </linearGradient>
                <linearGradient id={sheenId} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#ffffff" stopOpacity="0.26" />
                  <stop offset="0.42" stopColor="#ffffff" stopOpacity="0.04" />
                  <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.18" />
                  <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <rect x="0" y="0" width={BAND_W} height={BAND_H} fill={`url(#${gradId})`} />
              <rect x="0" y="0" width={BAND_W} height={BAND_H} fill={`url(#${sheenId})`} />
              {/* мениск: две светлые линии у верхней кромки — читается «стенка бокала» */}
              <line x1="0" y1="2.5" x2={BAND_W} y2="2.5" stroke="#ffffff" strokeOpacity="0.3" strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
              <line x1="0" y1="4.4" x2={BAND_W} y2="4.4" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
              <line x1={x * BAND_W} y1="0" x2={x * BAND_W} y2={BAND_H} stroke="#f6efe3" strokeOpacity="0.65" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
            </svg>
            <span
              aria-hidden
              className="pointer-events-none absolute"
              style={{ left: `${x * 100}%`, top: '50%', transform: 'translate(-50%,-50%)' }}
            >
              <span
                className="block w-[9px] h-[9px] rounded-full border border-black/50"
                style={{ background: bandProbe.hex, boxShadow: `0 0 6px ${bandProbe.hex}88` }}
              />
            </span>
          </div>
          <p className="text-center text-[8.5px] uppercase tracking-[0.16em] text-ink-faint mt-1.5">{T('срез в профиль')}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 mt-2 flex-wrap">
        <span className="tnum flex items-center gap-1.5 text-[10.5px] text-ink-faint">
          <span aria-hidden className="w-2.5 h-2.5 rounded-full border border-black/40" style={{ background: rimColor }} />
          {T('кайма')} <b className="text-ink-dim">{rimColor.toUpperCase()}</b>
        </span>
        <span className="tnum text-[11px] text-ink-dim">
          ≈ <b className="text-gold-soft font-semibold">{active.hex}</b> · {T('ядро')}{' '}
          <b className="text-gold-soft font-semibold">{Math.round(active.k * 100)}%</b>
        </span>
        <span className="tnum flex items-center gap-1.5 text-[10.5px] text-ink-faint">
          <b className="text-ink-dim">{core.toUpperCase()}</b> {T('ядро')}
          <span aria-hidden className="w-2.5 h-2.5 rounded-full border border-black/40" style={{ background: core }} />
        </span>
      </div>

      {color && (
        <p className="text-[10.5px] text-ink-faint mt-1.5 leading-snug">
          {T('категория WSET')}: <b className="text-gold-soft">{T(WINE_COLOR_META[color].label)}</b>
          {rimWidth && (
            <>
              {' · '}
              {T('кайма')} {rimFraction === RIM_FRACTION.none ? '—' : `${Math.round(rimFraction * 100)}%`}
            </>
          )}
        </p>
      )}

      <p className="text-[9.5px] text-ink-faint/75 text-center leading-snug mt-1.5">
        ⓘ {T('Визир — модель смешения каймы и ядра, а не пипетка с фото.')}
      </p>
    </div>
  );
}
