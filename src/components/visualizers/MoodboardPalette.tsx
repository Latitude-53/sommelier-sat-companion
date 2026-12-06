import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { extractPalette, luminance, type PaletteSwatch } from '@/lib/colorQuant';
import { vibrate } from '@/lib/haptics';
import { T } from '@/lib/tr';
import type { PhotoAttachment } from '@/types/tasting';

/** Копирование в буфер с фолбэком execCommand (file:// и старые WebView). */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* фолбэк ниже */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * №29 «Акцентные цвета картины» (v28) — статистика пикселей ассоциативного
 * фото (мудборда): самые частые цвета кадра с бонусом заметным оттенкам —
 * палитра-настроение живёт рядом с фото и образом. Тап по свотчу копирует HEX.
 * Честная сноска: это статистика снимка, а не вина — блики и баланс белого
 * сдвигают цвет. Восстановлено/развито из идеи пользователя: «загрузи туда
 * фотку — и она берёт статистически самые частые цвета».
 */
export function MoodboardPalette({ photo }: { photo: PhotoAttachment | null }) {
  const [palette, setPalette] = useState<PaletteSwatch[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const cache = useRef(new Map<string, PaletteSwatch[]>());

  useEffect(() => {
    if (!photo) {
      setPalette(null);
      setFailed(false);
      setBusy(false);
      return;
    }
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
  }, [photo]);

  return (
    <div className="rounded-xl border border-hairline bg-cellar-deep/40 p-3 mt-3">
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <span className="text-[12px] font-semibold text-ink flex items-center gap-1.5">
          <Palette size={13} className="text-gold-soft" /> {T('Акцентные цвета картины')}
        </span>
        {copied && (
          <span className="text-[10.5px] text-sage-juicy flex items-center gap-1" aria-live="polite">
            <Check size={11} strokeWidth={3} /> {T('HEX скопирован')} · <b className="tnum">{copied.toUpperCase()}</b>
          </span>
        )}
      </div>

      {!photo && (
        <p className="text-[10.5px] text-ink-faint leading-snug">
          {T('Загрузите ассоциативное фото — статистика пикселей кадра соберёт акцентные цвета: тап по свотчу копирует HEX.')}
        </p>
      )}

      {photo && busy && <p className="text-[11px] text-ink-faint py-2 text-center">{T('Разбираю снимок…')}</p>}
      {photo && !busy && failed && (
        <p className="text-[11px] text-garnet py-2 text-center">{T('Не удалось разобрать снимок — попробуйте другое фото.')}</p>
      )}
      {photo && !busy && !failed && palette && (
        <>
          <div className="flex gap-1.5">
            {palette.map((sw) => {
              const dark = luminance(sw.hex) < 0.55;
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={`${sw.hex.toUpperCase()} · ${T('вес цвета в палитре — частота пикселей × заметность оттенка')}`}
                  aria-label={`${T('Копировать')} ${sw.hex.toUpperCase()}`}
                  onClick={() => {
                    vibrate(8);
                    void copyText(sw.hex).then(() => setCopied(sw.hex));
                  }}
                  className="relative flex-1 min-w-0 h-[44px] rounded-lg border border-black/40 transition-all active:scale-[0.96] overflow-hidden"
                  style={{ background: sw.hex }}
                >
                  <span className={`absolute left-1 top-0.5 text-[9.5px] tnum font-semibold ${dark ? 'text-white/80' : 'text-black/60'}`}>
                    {Math.round(sw.weight * 100)}%
                  </span>
                  <span className={`absolute inset-x-0 bottom-0.5 text-[9px] tnum text-center tracking-wide ${dark ? 'text-white/70' : 'text-black/55'}`}>
                    {sw.hex.slice(1).toUpperCase()}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[9.5px] text-ink-faint/75 leading-snug mt-1.5">
            ⓘ {T('Статистика снимка, а не вина: блики и баланс белого сдвигают оттенок.')}
          </p>
        </>
      )}
    </div>
  );
}
