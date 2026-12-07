import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { PhotoDrop } from '@/components/common/PhotoDrop';
import { extractPalette, luminance, type PaletteSwatch } from '@/lib/colorQuant';
import { vibrate } from '@/lib/haptics';
import { T } from '@/lib/tr';
import type { PhotoAttachment } from '@/types/tasting';

/**
 * №7 «Цвет из фото бокала» — палитра вина строится ТОЛЬКО из снимка бокала
 * (слот «Бокал» фотоальбома паспорта). Загрузка — прямо здесь, в карточке:
 * снимок падает в альбом с ролью glass и одновременно кормит палитру.
 * Тап по свотчу переносит цвет в ядро или кайму (категория WSET пересчитается
 * в родителе через nearestWsetColor). Честная сноска: фото врёт (баланс белого,
 * блики) — палитра якорь памяти, не вердикт. v28 по запросу: «только с него
 * брать цвет» — этикетка/мудборд/пробка больше не подмешиваются.
 */
export function PaletteFromPhoto({
  photos,
  coreHex,
  rimHex,
  onApply,
  onAddPhoto,
  onRemovePhoto,
}: {
  photos: PhotoAttachment[];
  coreHex: string | null;
  rimHex: string | null;
  onApply: (target: 'core' | 'rim', hex: string) => void;
  onAddPhoto: (photo: { dataUrl: string; width: number; height: number; sizeKb: number }) => void;
  onRemovePhoto: (photoId: string) => void;
}) {
  const [target, setTarget] = useState<'core' | 'rim'>('core');
  const [palette, setPalette] = useState<PaletteSwatch[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cache = useRef(new Map<string, PaletteSwatch[]>());

  // Только бокал: «только с него брать цвет» — остальные роли игнорируем.
  const glass = photos.find((p) => p.role === 'glass') ?? null;
  const photoId = glass?.id ?? null;

  useEffect(() => {
    if (!photoId) {
      setPalette(null);
      setFailed(false);
      setBusy(false);
      return;
    }
    const photo = glass;
    if (!photo) return;
    let cancelled = false;
    const cached = cache.current.get(photo.id);
    if (cached) {
      setPalette(cached);
      setFailed(false);
      setBusy(false);
      return;
    }
    setBusy(true);
    setFailed(false);
    extractPalette(photo.dataUrl)
      .then((sw) => {
        if (!cancelled) {
          cache.current.set(photo.id, sw);
          setPalette(sw);
          setBusy(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPalette(null);
          setFailed(true);
          setBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [photoId, glass]);

  return (
    <div className="rounded-xl border border-hairline bg-cellar-deep/40 p-3 flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
        <span className="text-[13px] font-semibold text-ink flex items-center gap-1.5">
          <Palette size={14} className="text-gold-soft" /> {T('Цвет из фото бокала')}
        </span>
        {glass && (
          <div
            className="flex items-center gap-1 rounded-xl border border-hairline bg-surface p-0.5"
            role="group"
            aria-label={T('Куда применить цвет')}
          >
            {(['core', 'rim'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={target === t}
                onClick={() => {
                  vibrate(5);
                  setTarget(t);
                }}
                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] transition-all active:scale-[0.96] ${
                  target === t ? 'bg-gold/15 text-gold-soft font-semibold' : 'text-ink-dim hover:text-ink'
                }`}
              >
                {T(t === 'core' ? 'Ядро' : 'Кайма')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Источник один и всегда виден: бокал грузится прямо здесь и падает в альбом */}
      <PhotoDrop
        src={glass?.dataUrl ?? null}
        label={T('Загрузить фото бокала')}
        role={T('единственный источник цвета вина')}
        variant="compact"
        onPhoto={(p) => onAddPhoto(p)}
        onRemove={() => {
          if (glass) onRemovePhoto(glass.id);
        }}
      />

      {!glass && (
        <p className="text-[10.5px] text-ink-faint mt-2 leading-snug">
          {T('Палитра вина соберётся только из снимка бокала: тап по свотчу переносит цвет в ядро или кайму.')}
        </p>
      )}

      {glass && busy && <p className="text-[11px] text-ink-faint py-3 text-center">{T('Разбираю снимок…')}</p>}
      {glass && !busy && failed && (
        <p className="text-[11px] text-garnet py-2 text-center">{T('Не удалось разобрать снимок — попробуйте другое фото.')}</p>
      )}
      {glass && !busy && !failed && palette && (
        <div className="flex gap-1.5 mt-2.5">
          {palette.map((sw) => {
            const isCore = coreHex?.toLowerCase() === sw.hex.toLowerCase();
            const isRim = rimHex?.toLowerCase() === sw.hex.toLowerCase();
            const applied = isCore || isRim;
            const dark = luminance(sw.hex) < 0.55;
            return (
              <button
                key={sw.hex}
                type="button"
                title={`${sw.hex.toUpperCase()} · ${Math.round(sw.weight * 100)}%`}
                aria-label={`${T('Применить цвет')} ${sw.hex.toUpperCase()}`}
                onClick={() => {
                  vibrate(8);
                  onApply(target, sw.hex);
                }}
                className="relative flex-1 min-w-0 h-[54px] rounded-lg border transition-all active:scale-[0.96] overflow-hidden"
                style={{
                  background: sw.hex,
                  borderColor: applied ? '#e5c179' : 'rgba(0,0,0,0.4)',
                  boxShadow: applied ? '0 0 0 1px rgba(229,193,121,0.6), 0 0 14px rgba(229,193,121,0.25)' : undefined,
                }}
              >
                <span className={`absolute left-1 top-0.5 text-[9.5px] tnum font-semibold ${dark ? 'text-white/80' : 'text-black/60'}`}>
                  {Math.round(sw.weight * 100)}%
                </span>
                {applied && (
                  <span className={`absolute right-0.5 top-0.5 ${dark ? 'text-white/90' : 'text-black/70'}`}>
                    <Check size={11} strokeWidth={3} />
                  </span>
                )}
                <span className={`absolute inset-x-0 bottom-0.5 text-[9px] tnum text-center tracking-wide ${dark ? 'text-white/70' : 'text-black/55'}`}>
                  {sw.hex.slice(1).toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {glass && (
        <p className="text-[10.5px] text-ink-faint mt-2 leading-snug">
          {T('тап по свотчу → ')}{T(target === 'core' ? 'ядро' : 'кайма')}{T(', категория WSET пересчитается сама')}.
          {' '}
          <span className="text-ink-faint/80">
            ⚠︎ {T('Фото врёт: блики и баланс белого искажают цвет — палитра для памяти, а не для вердикта.')}
          </span>
        </p>
      )}
    </div>
  );
}
