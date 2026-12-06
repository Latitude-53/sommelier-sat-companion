import { useId, useState } from 'react';
import { FINISH_OPTS } from '@/lib/catalog';
import { T } from '@/lib/tr';
import type { FinishAccent, SatFinish, SatIntensity } from '@/types/wset';

/**
 * №16 «Осциллограф послевкусия» — затухающая волна эха глотка.
 * Длина хвоста: каудалиеметр (замер) либо оценка по шкале WSET (секунды из
 * каталога). Амплитуда — от интенсивности вкуса, текстура волны — от
 * доминирующего акцента финиша. Восстановлено из v25 и ужесточено:
 * header/time-scale не вылезают за рамку на узких экранах, внизу — честная
 * сноска «модель впечатления, а не лабораторный замер».
 */

/** Порог слышимости: амплитуда ниже — волну уже «не слышно». */
const EPS = 0.06;
const SAMPLES = 160;
const PAD_X = 10; // поля по X в единицах viewBox
const TOP = 5; // отступ сверху
const H = 55; // высота кривой
const BOTTOM = TOP + H + 6; // базовая линия (закрывается областью)
const W = 220; // viewBox ширина
const SVG_H = 78; // viewBox высота
const GRID_LINES = [4, 7, 11, 16]; // вертикальные границы полос WSET

/** Текстура волны по акценту финиша: частота, дрожь, цвета, подпись. */
const ACCENT_WAVES: Record<FinishAccent, { f: number; h: number; light: string; base: string; caption: string }> = {
  acid: { f: 2.6, h: 0.26, light: '#f2e7a8', base: '#e5c179', caption: 'Кислотное звено' },
  tannin: { f: 3.3, h: 0.32, light: '#e8c4b8', base: '#cf8f7e', caption: 'Танинный гул' },
  fruit: { f: 1.3, h: 0.14, light: '#f5dfae', base: '#e0a96d', caption: 'Фруктовый шлейф' },
  oak: { f: 2, h: 0.2, light: '#ecd9a8', base: '#cf9d55', caption: 'Дубовый пульс' },
  mineral: { f: 1.8, h: 0.1, light: '#cfe0d4', base: '#9fb8a8', caption: 'Минеральный холодок' },
};

const DEFAULT_WAVE = { f: 2, h: 0.18, light: '#f5df9e', base: '#e5c179', caption: 'Чистое затухание' };

/** Пик амплитуды от интенсивности вкуса. */
const FLAVOUR_AMP: Record<SatIntensity, number> = { low: 0.5, 'medium-': 0.65, medium: 0.8, 'medium+': 0.9, pronounced: 1 };

/** Полосы времени WSET: до скольких секунд и какая категория длины. */
const TIME_BANDS: { to: number; label: string; finish: SatFinish }[] = [
  { to: 4, label: 'до 4', finish: 'short' },
  { to: 7, label: '4–6', finish: 'medium-' },
  { to: 11, label: '7–10', finish: 'medium' },
  { to: 16, label: '11–15', finish: 'medium+' },
  { to: Infinity, label: '16+', finish: 'long' },
];

export function AftertasteScope({
  finish,
  caudalieSeconds,
  accent,
  flavourIntensity,
}: {
  finish: SatFinish | null;
  caudalieSeconds: number | null;
  accent: FinishAccent | null;
  flavourIntensity: SatIntensity | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [scan, setScan] = useState(20); // позиция сканера, %

  // Хвост: честный замер каудалиеметром либо оценка шкалы (секунды каталога)
  const measured = caudalieSeconds !== null && caudalieSeconds > 0;
  const tail = measured
    ? (caudalieSeconds as number)
    : finish
      ? FINISH_OPTS.find((o) => o.value === finish)?.seconds ?? null
      : null;

  const wave = (accent && ACCENT_WAVES[accent]) || DEFAULT_WAVE;
  const amp = flavourIntensity ? FLAVOUR_AMP[flavourIntensity] ?? 0.78 : 0.78;

  const total = Math.max(30, (tail ?? 0) + 2); // длительность модели, с
  const lambda = tail ? Math.log(amp / EPS) / tail : 3; // скорость затухания
  const envelope = (t: number): number => amp * Math.exp(-lambda * t);
  const value = (t: number): number => {
    if (!tail) return 0.02;
    return Math.max(0, envelope(t) * (1 + wave.h * Math.sin(2 * Math.PI * wave.f * t)));
  };

  const xOf = (t: number): number => PAD_X + (t / total) * (W - PAD_X * 2);
  const yOf = (a: number): number => TOP + (1 - Math.min(1, a)) * H;

  const pts: string[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = (i / SAMPLES) * total;
    pts.push(`${xOf(t).toFixed(1)},${yOf(value(t)).toFixed(1)}`);
  }
  const line = `M${pts.join(' L')}`;
  const area = `${line} L${xOf(total).toFixed(1)},${BOTTOM} L${xOf(0).toFixed(1)},${BOTTOM} Z`;

  const laserGrad = `fin-laser-${uid}`;
  const areaGrad = `fin-area-${uid}`;

  const scanT = (scan / 100) * total;
  const residual = Math.round((value(scanT) / amp) * 100);

  const track = (clientX: number, el: HTMLElement): void => {
    const rect = el.getBoundingClientRect();
    setScan(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)));
  };

  const bandIdx = tail ? (tail < 4 ? 0 : tail < 7 ? 1 : tail < 11 ? 2 : tail < 16 ? 3 : 4) : null;
  const wsetBand = tail ? FINISH_OPTS.find((o) => o.value === TIME_BANDS[bandIdx ?? 0]?.finish)?.label ?? null : null;
  const waveKey = `${tail ?? 0}|${accent ?? 'x'}|${amp}|${Math.round(total)}`;

  return (
    <div className="relative overflow-hidden rounded-xl border border-gold/30 bg-[#080d0a] shadow-cellar">
      {/* Шапка: подпись слева, хвост и WSET справа; обе строки умеют переноситься */}
      <div className="flex items-center justify-between gap-x-3 gap-y-0.5 flex-wrap px-3 pt-2.5 pb-2 border-b border-hairline/60">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-gold-soft animate-pulse shrink-0" aria-hidden />
          <span className="font-bold text-ink uppercase tracking-wider text-[11px] truncate">
            {T(tail ? wave.caption : 'Осциллограф послевкусия')}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5 min-w-0 tnum text-[11px] text-ink-faint">
          <span className="whitespace-nowrap">
            {T('Хвост')} ≈{' '}
            <b className="text-gold-soft font-semibold">{tail ? `${tail} ${T('с')}` : '—'}</b>
            {tail && (
              <span className="ml-1.5 text-[9.5px] uppercase tracking-[0.07em] text-ink-faint">
                {T(measured ? 'каудалиеметр' : 'оценка по шкале')}
              </span>
            )}
          </span>
          {wsetBand && (
            <span className="whitespace-nowrap">
              {T('WSET')}: <b className="text-gold-soft font-semibold">{T(wsetBand)}</b>
            </span>
          )}
        </div>
      </div>

      {/* Волна + сканер */}
      <div
        className="relative cursor-crosshair select-none"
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
          viewBox={`0 0 ${W} ${SVG_H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={T('Осциллограф послевкусия: затухающая волна')}
          className="block w-full h-[92px]"
        >
          <defs>
            <linearGradient id={laserGrad} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={wave.light} />
              <stop offset="0.55" stopColor={wave.base} />
              <stop offset="1" stopColor={wave.base} stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id={areaGrad} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={wave.base} stopOpacity={tail ? 0.22 : 0.05} />
              <stop offset="0.8" stopColor={wave.base} stopOpacity="0.02" />
              <stop offset="1" stopColor={wave.base} stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* горизонталь 30%/70% — «рабочий диапазон» */}
          {[TOP + H * 0.3, TOP + H * 0.7].map((y) => (
            <line key={y} x1={PAD_X} y1={y} x2={W - PAD_X} y2={y} stroke="#1b2a20" strokeWidth="0.6" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          ))}
          {/* порог слышимости */}
          <line x1={PAD_X} y1={yOf(EPS)} x2={W - PAD_X} y2={yOf(EPS)} stroke="#2b3d30" strokeWidth="0.7" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          {/* границы полос WSET */}
          {GRID_LINES.filter((t) => t < total).map((t) => (
            <line key={t} x1={xOf(t)} y1={TOP} x2={xOf(t)} y2={BOTTOM} stroke="#2b3d30" strokeWidth="0.8" strokeDasharray="1.5 3" vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={PAD_X} y1={BOTTOM} x2={W - PAD_X} y2={BOTTOM} stroke="#3a5243" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
          <path d={area} fill={`url(#${areaGrad})`} />
          {tail && (
            <path
              d={line}
              fill="none"
              stroke={wave.base}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.22"
              vectorEffect="non-scaling-stroke"
              className="scope-laser-aura"
              aria-hidden
              key={`aura-${waveKey}`}
            />
          )}
          <path
            d={line}
            fill="none"
            stroke={tail ? `url(#${laserGrad})` : '#4a5c4d'}
            strokeWidth={tail ? 2.8 : 1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            className={tail ? 'scope-draw' : undefined}
            key={`laser-${waveKey}`}
          />
          {/* хвостовой маркер: порог слышимости достигнут */}
          {tail && tail < total && (
            <line
              x1={xOf(tail)}
              y1={yOf(EPS) - 1}
              x2={xOf(tail)}
              y2={BOTTOM}
              stroke={wave.light}
              strokeOpacity="0.5"
              strokeWidth="0.8"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {/* точка сканера поверх SVG */}
        <span
          aria-hidden
          className="pointer-events-none absolute z-10"
          style={{
            left: `${((PAD_X + (scan / 100) * (W - PAD_X * 2)) / W) * 100}%`,
            top: `${(yOf(value(scanT)) / SVG_H) * 100}%`,
            transform: 'translate(-50%,-50%)',
          }}
        >
          <span
            className="block w-[9px] h-[9px] rounded-full"
            style={{ background: wave.light, filter: `drop-shadow(0 0 5px ${wave.base})` }}
          />
        </span>
      </div>

      {/* Показание сканера */}
      <p className="tnum text-[10px] text-ink-faint text-center leading-snug px-3 mt-1.5 min-h-[14px]">
        {tail ? (
          <>
            + {scanT.toFixed(1).replace('.', ',')} {T('с')} · {T('остаток')} <b className="text-gold-soft">{residual}%</b>
            {residual <= 6 ? ` · ${T('ниже порога слышимости')}` : ''}
          </>
        ) : (
          T('Выберите длину послевкусия — или замерьте каудалиеметром: волна нарисует эхо глотка.')
        )}
      </p>

      {/* Полосы времени WSET: равные колонки — подписи не вылезают */}
      <div className="grid grid-cols-5 gap-px mt-1 px-3 pb-3 pt-1.5 border-t border-hairline/40">
        {TIME_BANDS.map((b, i) => {
          const active = bandIdx === i;
          return (
            <div key={b.finish} className={`p-1 rounded text-center min-w-0 transition-colors ${active ? 'bg-gold/10' : ''}`}>
              <span className={`block text-[9.5px] font-bold uppercase tracking-wider truncate ${active ? 'text-gold-soft' : 'text-ink-faint opacity-75'}`}>
                {T(FINISH_OPTS.find((o) => o.value === b.finish)?.label ?? '')}
              </span>
              <span className="block text-[9px] leading-none mt-0.5 tnum text-ink-faint">{T(b.label)}</span>
            </div>
          );
        })}
      </div>

      {/* Сноска-честность: модель калибрует глаз, а не заменяет секундомер */}
      <p className="text-[9.5px] text-ink-faint/75 text-center leading-snug px-3 pb-2.5">
        ⓘ {T('Модель впечатления, а не лабораторный замер: кривая калибрует глаз, секунды доверяй каудалиеметру.')}
      </p>
    </div>
  );
}
