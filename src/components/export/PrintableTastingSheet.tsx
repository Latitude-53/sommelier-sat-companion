/**
 * Печатная дегустационная карта формата A4 — «editorial» (v29).
 *
 * Перенос одобренного редизайна печати v1→v3 в приложение: живая шапка
 * (masthead) собирается из данных записи — kicker + номер записи, имя вина
 * крупным серифом, deck «винтаж — регион, страна», справа медаль Паркера
 * (при счёте, Pro) и штамп карточного фото «аверс · в шапке»; факт-лента
 * Тип / Сорта / Алкоголь / Дегустатор рождает колонку только при заполненном
 * поле. Страница 1 — только анализ: Глаз / Нос / Рот·SAT / Итог·BLIC и блок
 * «Образ · Гастрономия». Фото — ВТОРАЯ страница (break-before): мудборд-герой
 * + альбом с кадровкой по роли (object-position); нет фото — нет страницы 2.
 *
 * Палитра печати: цвет (гранат #8a2f39) или ч/б — проп `mono` (v29):
 * в монохроме акцент уходит в чернильный #1b1712, фото и диск обесцвечиваются.
 *
 * v29.1: под мудборд-героем — «Акцентные цвета картины» (v28-фича приложения):
 * 6 свотчей extractPalette с весами и HEX, честная сноска «статистика снимка,
 * а не вина». Расчёт — общий хук usePhotoPalette (кэш по id фото, без
 * дублирования с карточкой «Ассоциации»); в ч/б свотчи grayscale вместе с фото.
 *
 * v29.2 «умные строки»: фото больше не растягиваются и не режутся. Герой и
 * альбом стр. 2 раскладываются по родной ориентации снимка (width/height
 * из записи, фотоLayout.ts): герой — рамка родного ratio (ландшафт 70 мм,
 * портрет/квадрат — уже и выше, по центру); альбом — justified rows
 * (ландшафт один на строку, портреты парами, квадрат сам или в пару),
 * высота строки = (180 − зазоры)/Σratio с потолком, рамка = родной ratio,
 * cover — только страховка от округлений печатного движка. Один и тот же
 * фотоLayout обслуживает и standalone HTML — файл и печать совпадают.
 *
 * Пустые блоки сворачиваются в «—». Рендерится в .print-root (скрыт на экране,
 * показывается только при печати). `break-inside: avoid` на логических секциях.
 */
import type { TastingRecord, PhotoAttachment } from '@/types/tasting';
import type { PhotoRole } from '@/types/wset';
import type { Digest } from './digest';
import { SensoryBarsPrint } from '@/components/visualizers/SensoryBars';
import { descriptorMetaOf } from '@/engine/structuralProfile';
import { DiscSvg } from './ExportPassportCard';
import { useRecordNumber } from './useRecordNumber';
import { styleFullLabel } from '@/lib/catalog';
import { f1, ruDate } from '@/lib/passport';
import { wineColorName } from '@/lib/colorName';
import { luminance } from '@/lib/colorQuant';
import { usePhotoPalette } from '@/lib/usePhotoPalette';
import { heroFrame, layoutAlbum } from '@/lib/photoLayout';
import { PRINT_VERSION } from '@/lib/exportTheme';
import { T, getTrLang } from '@/lib/tr';

/** Короткие подписи ролей фото для капций альбома (полные — в каталоге). */
const PHOTO_CAPTIONS: Record<PhotoRole, string> = {
  label: 'аверс',
  'label-back': 'реверс',
  glass: 'бокал',
  cork: 'пробка',
  moodboard: 'мудборд',
  other: 'фото',
};

/** Кадровка миниатюр по роли (в зипке-образце v3: аверс чуть ниже, реверс — верх). */
const PHOTO_POS: Record<PhotoRole, string> = {
  label: '50% 42%',
  'label-back': '50% 16%',
  glass: '50% 45%',
  cork: '50% 50%',
  moodboard: '50% 45%',
  other: '50% 50%',
};

/** Семейства ароматов: подпись + приглушённый editorial-цвет имени в чипах. */
const FAMILY_PRINT: Record<string, [string, string]> = {
  fruit: ['Фрукты', '#a0522d'],
  floral: ['Цветы', '#b06a85'],
  herbal: ['Травы', '#6e7f4f'],
  spice: ['Специи', '#8a2f39'],
  oak: ['Дуб', '#8a6a3f'],
  ferment: ['Ферментация', '#7a6c8a'],
  mineral: ['Минералы', '#4f7f8a'],
  tertiary: ['Выдержка', '#6d4a3a'],
};

function SecHead({ n, title }: { n: string; title: string }) {
  return (
    <div className="p-sechead pb-avoid">
      <span className="p-sectitle">{title}</span>
      <span className="p-secrule" />
      <span className="p-secnum">{n}</span>
    </div>
  );
}

/** KV-строки editorial: i — подпись, b — значение. Длинные значения — во всю ширину. */
function KvRows({ pairs }: { pairs: [string, string][] }) {
  if (pairs.length === 0) return <p className="p-na">—</p>;
  return (
    <div className="p-kvgrid">
      {pairs.map(([k, v]) => (
        <div key={k} className={v.length > 44 ? 'p-kv p-kvw' : 'p-kv'}>
          <i>{T(k)}</i>
          <b>{T(v)}</b>
        </div>
      ))}
    </div>
  );
}

/** HEX + ближайшее энологическое имя: «#C98C3C · янтарный». */
function hexLabel(hex: string | null, fallback: string): string {
  const h = (hex ?? fallback).toUpperCase();
  const nm = wineColorName(hex ?? fallback);
  return nm ? `${h} · ${T(nm.name)}` : h;
}

/** Чипы ароматов по семействам (группировка данных записи). null — пусто. */
function aromaChips(record: TastingRecord): React.ReactNode {
  const entries = Object.entries(record.nose.aromas).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return null;
  const byFamily = new Map<string, string[]>();
  for (const [id, lvl] of entries) {
    const d = descriptorMetaOf(id, record);
    const key = d?.family ?? 'other';
    const list = byFamily.get(key) ?? [];
    list.push(`${d ? T(d.label) : id} ${'•'.repeat(lvl)}`);
    byFamily.set(key, list);
  }
  return (
    <div className="p-chips">
      {[...byFamily.entries()].map(([fam, items]) => {
        const [label, color] = FAMILY_PRINT[fam] ?? [T('Другое'), '#776d5c'];
        return (
          <span key={fam} className="p-fam">
            <b className="p-famname" style={{ color }}>{label}</b>
            {items.map((it, i) => (
              <i key={i}>{it}</i>
            ))}
          </span>
        );
      })}
    </div>
  );
}

export function PrintableTastingSheet({
  record,
  digest,
  mono,
}: {
  record: TastingRecord;
  digest: Digest;
  /** Ч/б-палитра печати (v29): гранат → чернила, фото и диск — grayscale. */
  mono: boolean;
}) {
  const d = digest;
  const isPro = record.mode === 'sommelier-pro';
  const recordNumber = useRecordNumber(record);
  const id = record.identity;

  /* ── Живая шапка ─────────────────────────────────────────────────────── */
  const score100 =
    isPro && record.conclusion.score100 !== null && Number.isFinite(Number(record.conclusion.score100))
      ? Math.round(Number(record.conclusion.score100))
      : null;
  const cardPhoto = record.cardPhotoId
    ? record.photos.find((p) => p.id === record.cardPhotoId && p.dataUrl.startsWith('data:image/')) ?? null
    : null;

  const recLine =
    recordNumber !== null
      ? `${T('запись')} № ${recordNumber} · ${ruDate(id.dateTasted)}`
      : T('черновик');

  const deck = [
    id.vintage.trim() || (id.name ? 'NV' : null),
    [id.region, id.country].filter(Boolean).join(', ') || null,
  ]
    .filter(Boolean)
    .join(' — ');

  const facts: [string, string][] = [];
  const typeLine = styleFullLabel(id);
  if (typeLine) facts.push([T('Тип'), T(typeLine)]);
  if (id.grapes) facts.push([T('Сорта'), T(id.grapes)]);
  if (id.abv !== null) facts.push([T('Алкоголь'), `${f1(id.abv)}%`]);
  if (id.taster) facts.push([T('Дегустатор'), id.taster]);

  /* ── Глаз: пары без дублирующей строки диска + подписи HEX под диском ── */
  const core = record.eye.coreHex ?? '#4a3b3b';
  const rim = record.eye.rimHex ?? core;
  const eyePairs = d.eye.filter(([k]) => k !== 'Диск (ядро/кайма)');

  /* ── Нос: чипы вместо строки «Ароматы» (если ароматы есть) ───────────── */
  const chips = aromaChips(record);
  const nosePairs = chips ? d.nose.filter(([k]) => k !== 'Ароматы') : d.nose;

  /* ── Стр. 2: герой (мудборд → карточное фото → первое) + альбом ──────── */
  const validPhotos = record.photos.filter((p) => p.dataUrl.startsWith('data:image/'));
  const moodboard = validPhotos.find((p) => p.role === 'moodboard') ?? null;
  const hero: PhotoAttachment | null = moodboard ?? cardPhoto ?? validPhotos[0] ?? null;
  const album = validPhotos.filter((p) => p.id !== hero?.id).slice(0, 8);
  const heroCap = record.media.image || d.title;
  /* v29.1: палитра строится ТОЛЬКО из мудборда (как №29 в приложении);
   * мудборд при наличии — всегда герой, стрип живёт под его капцией. */
  const mbPalette = usePhotoPalette(moodboard);
  /* v29.2: точные мм-рамки — герой по родному ratio, альбом «умными строками». */
  const heroF = hero ? heroFrame(hero) : null;
  const albumRows = layoutAlbum(album);

  const footVer = (
    <div className="p-footver">
      SAT Companion {PRINT_VERSION} · editorial · {ruDate(id.dateTasted) || '—'}
    </div>
  );
  const foot = (
    <footer className="p-foot">
      <div>{T('Учебный лист в духе WSET L3 SAT; не является официальным документом WSET.')}</div>
      {footVer}
    </footer>
  );

  return (
    <div className="p-sheet" lang={getTrLang()} data-mono={mono ? '1' : undefined}>
      {/* ── Живая шапка (masthead) ── */}
      <header className="p-mast pb-avoid">
        <div className="p-mkick">
          <span className="p-kicker">
            {T('Дегустационный лист')} · SAT 2021 · {T('Сомелье Pro')}
          </span>
          <span className="p-mrec">{recLine}</span>
        </div>
        <div className="p-mmain">
          <div className="p-mtitle">
            <h1 className="p-name">{d.title}</h1>
            {deck && <p className="p-deck">{deck}</p>}
          </div>
          {(score100 !== null || cardPhoto) && (
            <div className="p-mside">
              {score100 !== null && (
                <div className="p-medal">
                  <b>{score100}</b>
                  <i>
                    Parker
                    <br />
                    {T('из 100')}
                  </i>
                </div>
              )}
              {cardPhoto && (
                <figure className="p-stamp">
                  <img src={cardPhoto.dataUrl} alt="" style={{ objectPosition: '50% 14%' }} />
                  <figcaption>
                    {T('аверс')} · {T('в шапке')}
                  </figcaption>
                </figure>
              )}
            </div>
          )}
        </div>
        {facts.length > 0 && (
          <div className="p-factsbar">
            {facts.map(([k, v]) => (
              <div key={k} className="p-fcol">
                <i>{k}</i>
                <b>{v}</b>
              </div>
            ))}
          </div>
        )}
      </header>

      {/* ── 01 · Глаз ── */}
      <section className="p-sec">
        <SecHead n="01" title={T('Глаз')} />
        <div className="p-eyegrid pb-avoid">
          <div className="p-grow">
            <KvRows pairs={eyePairs} />
          </div>
          <div className="p-discw">
            <DiscSvg core={core} rim={rim} size={64} />
            <i>{hexLabel(record.eye.coreHex, core)}</i>
            <i>{hexLabel(record.eye.rimHex, rim)}</i>
          </div>
        </div>
      </section>

      {/* ── 02 · Нос ── */}
      <section className="p-sec">
        <SecHead n="02" title={T('Нос')} />
        <div className="pb-avoid">
          <KvRows pairs={nosePairs} />
          {chips}
        </div>
      </section>

      {/* ── 03 · Рот · SAT ── */}
      <section className="p-sec">
        <SecHead n="03" title={`${T('Рот')} · SAT`} />
        <div className="p-palgrid pb-avoid">
          <div className="p-bars">
            <SensoryBarsPrint axes={d.profile.axes} overrides={record.palateOverrides ?? {}} />
          </div>
          <div className="p-grow">
            <KvRows pairs={d.palate} />
          </div>
        </div>
      </section>

      {/* ── 04 · Итог · BLIC ── */}
      <section className="p-sec">
        <SecHead n="04" title={`${T('Итог')} · BLIC`} />
        <div className="pb-avoid">
          <KvRows pairs={d.conclusion} />
        </div>
      </section>

      {/* ── 05 · Образ · Гастрономия ── */}
      <section className="p-sec">
        <SecHead n="05" title={T('Образ · Гастрономия')} />
        <div className="p-assoc pb-avoid">
          {record.media.image || record.media.emojis.length > 0 || record.media.gastronomy.length > 0 || record.media.notes ? (
            <>
              {record.media.image && (
                <>
                  <div className="p-assockey">{T('Ассоциативный образ')}</div>
                  <p className="p-assoctext">{record.media.image}</p>
                </>
              )}
              {record.media.emojis.length > 0 && (
                <div className="p-emojirow">
                  {record.media.emojis.map((e, i) => (
                    <span key={i} className="p-emglyph">
                      {e}
                    </span>
                  ))}
                </div>
              )}
              {record.media.gastronomy.length > 0 && (
                <p className="p-gastro">
                  <i>{T('Гастрономия')}:</i> {record.media.gastronomy.join(' · ')}
                </p>
              )}
              {record.media.notes && (
                <p className="p-medianote">
                  <b>{T('Заметки')}:</b> {record.media.notes}
                </p>
              )}
            </>
          ) : (
            <p className="p-na">—</p>
          )}
        </div>
      </section>

      {foot}

      {/* ── Страница 2 · визуальная страница (только если есть фото) ── */}
      {validPhotos.length > 0 && (
        <div className="p-page2">
          <div className="p-mkick p-mkick2 pb-avoid">
            <span className="p-kicker">
              {T('Визуальная страница')} · {T('Мудборд и фотоальбом')}
            </span>
            <span className="p-mrec">{recLine}</span>
          </div>

          {hero && heroF && (
            <figure className="p-hero">
              {/* v29.2: рамка родного ratio, точные мм; cover — страховка от округлений. */}
              <div
                className="p-heroFr"
                style={{ width: `${heroF.wMm}mm`, height: `${heroF.hMm}mm` }}
              >
                <img
                  src={hero.dataUrl}
                  alt={T(PHOTO_CAPTIONS[hero.role])}
                  style={{ objectPosition: PHOTO_POS[hero.role] }}
                />
              </div>
              <figcaption className="p-herocap">
                <b>{heroCap}</b>
                <span>
                  {T(PHOTO_CAPTIONS[hero.role])}
                  {record.media.image ? ` · ${T('из ассоциативного образа')}` : ''}
                </span>
              </figcaption>
            </figure>
          )}

          {mbPalette && (
            <div className="p-palstrip pb-avoid">
              <div className="p-palkey">{T('Акцентные цвета картины')}</div>
              <div className="p-palrow">
                {mbPalette.map((sw) => {
                  const dark = luminance(sw.hex) < 0.55;
                  return (
                    <div key={sw.hex} className="p-palchip">
                      <span className="p-palswatch" style={{ background: sw.hex }}>
                        <b style={{ color: dark ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.62)' }}>
                          {Math.round(sw.weight * 100)}%
                        </b>
                      </span>
                      <i>{sw.hex.toUpperCase()}</i>
                    </div>
                  );
                })}
              </div>
              <p className="p-palnote">{T('Статистика снимка, а не вина: блики и баланс белого сдвигают оттенок.')}</p>
            </div>
          )}

          {album.length > 0 && (
            <section className="p-galsec">
              <SecHead n={String(album.length)} title={T('Фотоальбом')} />
              {/* v29.2: «умные строки» — ландшафт один, портреты парами,
                  рамка = родной ratio, ни один пиксель не обрезан. */}
              <div className="p-jrows">
                {albumRows.map((row, i) => (
                  <div key={i} className={`p-jrow pb-avoid${row.full ? ' p-jrow-full' : ''}`}>
                    {row.frames.map((f) => (
                      <figure key={f.photo.id} className="p-jfig">
                        <div
                          className="p-jfr"
                          style={{ width: `${f.wMm}mm`, height: `${f.hMm}mm` }}
                        >
                          <img
                            src={f.photo.dataUrl}
                            alt={T(PHOTO_CAPTIONS[f.photo.role])}
                            style={{ objectPosition: PHOTO_POS[f.photo.role] }}
                          />
                        </div>
                        <figcaption>{T(PHOTO_CAPTIONS[f.photo.role])}</figcaption>
                      </figure>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )}

          {foot}
        </div>
      )}
    </div>
  );
}
