import { useEffect, useRef, useState } from 'react';
import { extractPalette, type PaletteSwatch } from '@/lib/colorQuant';
import type { PhotoAttachment } from '@/types/tasting';

/**
 * usePhotoPalette (v29.1) — акцентные цвета снимка для экспортных поверхностей.
 *
 * Тот же extractPalette из colorQuant (96×96, сатурационное взвешивание), что
 * кормит «Акцентные цвета картины» в приложении — теперь и печатный лист v29.1
 * получает палитру под мудборд-героем. Кэш по id фото живёт на уровне модуля:
 * карточка и печать рендерятся в разных поддеревьях и не должны считать один
 * снимок дважды. Ошибка разбора (битый dataUrl, недоступный canvas) — честный
 * null: стрип просто не рендерится, экспорт не падает.
 */
const cache = new Map<string, PaletteSwatch[]>();

export function usePhotoPalette(photo: PhotoAttachment | null): PaletteSwatch[] | null {
  const [palette, setPalette] = useState<PaletteSwatch[] | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    if (!photo) {
      setPalette(null);
      return;
    }
    const cached = cache.get(photo.id);
    if (cached) {
      setPalette(cached);
      return;
    }
    let cancelled = false;
    extractPalette(photo.dataUrl)
      .then((sw) => {
        cache.set(photo.id, sw);
        if (!cancelled && mounted.current) {
          setPalette(sw);
        }
      })
      .catch(() => {
        if (!cancelled && mounted.current) {
          setPalette(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [photo]);

  useEffect(() => {
    return () => {
      mounted.current = false;
    };
  }, []);

  return palette;
}

/** Вне React (ExportModal → standalone-HTML): разовый расчёт с кэшем модуля. */
export function photoPaletteOf(photo: PhotoAttachment | null): Promise<PaletteSwatch[] | null> {
  if (!photo) return Promise.resolve(null);
  const cached = cache.get(photo.id);
  if (cached) return Promise.resolve(cached);
  return extractPalette(photo.dataUrl)
    .then((sw) => {
      cache.set(photo.id, sw);
      return sw;
    })
    .catch(() => null);
}
