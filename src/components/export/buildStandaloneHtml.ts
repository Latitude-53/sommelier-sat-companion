/**
 * Автономный HTML-экспорт (v29) — тот же editorial-лист, что и window.print():
 * живая шапка из данных записи, секции 01–05 по журнальной сетке, HEX цвета
 * с именем оттенка, вторая страница для фото (мудборд-герой + альбом).
 * Бонус автономного файла: «Полная заметка (TXT)» и визитка в выбранной
 * теме (v19 «Витрина»: Слоновая кость / Бургундия / Терруар) в конце отчёта.
 *
 * Инлайновые стили, сенсорная лента профиля, сжатые фото data-URL.
 * Открывается офлайн в любом браузере; при печати честно разбивается на A4.
 *
 * v29.2 «умные строки»: герой и альбом стр. 2 раскладываются общим с печатью
 * модулем photoLayout.ts по родной ориентации снимков (width/height записи):
 * рамка каждого кадра = родной ratio (ширина в мм + aspect-ratio в атрибутах),
 * `object-fit: cover` — только страховка от округлений; ни одно фото не
 * растягивается и не обрезается. Контент-ширина листа 680px = 180 мм =
 * ширине контента A4-печатного листа — файл и печать совпадают.
 */
import type { TastingRecord, PalateOverrides, PhotoAttachment } from '@/types/tasting';
import type { PhotoRole } from '@/types/wset';
import { T, getTrLang } from '@/lib/tr';
import { descriptorMetaOf } from '@/engine/structuralProfile';
import type { ProfileAxis } from '@/engine/structuralProfile';
import type { Digest } from './digest';
import { buildTxt } from './serializers';
import { styleFullLabel } from '@/lib/catalog';
import { TYPE_WORDS, STYLE_TRIO, IDLE_TRIO, f1, ruDate, typeOf, type StyleTrio } from '@/lib/passport';
import { wineColorName } from '@/lib/colorName';
import { luminance } from '@/lib/colorQuant';
import type { PaletteSwatch } from '@/lib/colorQuant';
import { heroFrame, layoutAlbum, aspectRatioAttr } from '@/lib/photoLayout';
import { PRINT_VERSION, type CardThemeId } from '@/lib/exportTheme';

/* v22 hardening: + одинарная кавычка — полное закрытие атрибутного контекста
 * (все интерполяции в двойных кавычках, но защита не полагается на дисциплину). */
function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* v22 hardening: HEX-цвет валидируется белым списком до попадания в SVG-атрибут.
 * Ядро/кайма летят в fill="..." без esc — злая запись из бэкапа (тот же
 * threat-model, что и у фото-белого списка M4) не должна вырваться из атрибута. */
const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
function safeHex(v: unknown, fallback: string): string {
  return typeof v === 'string' && HEX_RE.test(v) ? v : fallback;
}

/* M4 (аудит v12): фото попадают в экспорт только в строгом формате
 * data:image/<png|jpeg|jpg|webp|gif>;base64 — белый список гарантирует,
 * что злая запись из бэкапа не может вырваться из атрибута src и внедрить
 * HTML/JS в автономный файл. svg+xml сознательно исключён: SVG умеет нести
 * скрипты. Компрессор выдаёт только webp/jpeg — легитимные фото проходят. */
const DATA_URL_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;

/** Валидирует формат dataUrl и санитизирует кавычки (вторая линия обороны). */
function safePhotoSrc(dataUrl: string): string | null {
  if (typeof dataUrl !== 'string' || !DATA_URL_RE.test(dataUrl)) return null;
  return dataUrl.replace(/["'\\]/g, '');
}

/** Короткая дата «24·09·26» для штампов. */
function shortDate(iso: string): string {
  const p = iso.split('-');
  return p.length === 3 ? `${p[2]}·${p[1]}·${(p[0] ?? '').slice(2)}` : esc(iso);
}

/* ── Editorial-хелперы (один-в-один с печатным листом v29) ───────────────── */

const PHOTO_CAPTIONS: Record<PhotoRole, string> = {
  label: 'аверс',
  'label-back': 'реверс',
  glass: 'бокал',
  cork: 'пробка',
  moodboard: 'мудборд',
  other: 'фото',
};

const PHOTO_POS: Record<PhotoRole, string> = {
  label: '50% 42%',
  'label-back': '50% 16%',
  glass: '50% 45%',
  cork: '50% 50%',
  moodboard: '50% 45%',
  other: '50% 50%',
};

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

function kvRows(pairs: [string, string][]): string {
  if (pairs.length === 0) return '<p class="na">—</p>';
  return `<div class="kvgrid">${pairs
    .map(([k, v]) => `<div class="${v.length > 44 ? 'kv kvw' : 'kv'}"><i>${esc(T(k))}</i><b>${esc(T(v))}</b></div>`)
    .join('')}</div>`;
}

/** HEX + ближайшее имя оттенка («#C98C3C · янтарный»). */
function hexNameLine(word: string, hex: string | null, fallback: string): string {
  const h = (hex ?? fallback).toUpperCase();
  const nm = wineColorName(hex ?? fallback);
  return nm ? `${word} ${h} · ${esc(T(nm.name))}` : `${word} ${esc(h)}`;
}

function aromaChipsHtml(record: TastingRecord): string {
  const entries = Object.entries(record.nose.aromas).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return '';
  const fams = new Map<string, string[]>();
  for (const [id, lvl] of entries) {
    const d = descriptorMetaOf(id, record);
    const key = d?.family ?? 'other';
    const list = fams.get(key) ?? [];
    list.push(`${d ? esc(T(d.label)) : esc(id)} ${'•'.repeat(lvl)}`);
    fams.set(key, list);
  }
  return `<div class="chips">${[...fams.entries()]
    .map(([fam, items]) => {
      const [label, color] = FAMILY_PRINT[fam] ?? ['Другое', '#776d5c'];
      return `<span class="fam"><b class="famname" style="color:${color}">${esc(T(label))}</b>${items
        .map((it) => `<i>${it}</i>`)
        .join('')}</span>`;
    })
    .join('')}</div>`;
}

/** Сенсорная лента строкой: бары по всем осям, отсутствие данных —
 *  честные пунктирные прочерки «н/о» на своих строках. */
function sensoryBarsHtml(allAxes: ProfileAxis[], overrides: PalateOverrides): string {
  const row = (a: ProfileAxis): string => {
    const label = esc(T(a.label));
    const feel = overrides[a.key];
    const hasFeel = typeof feel === 'number';
    if (a.contributions.length === 0 && !hasFeel) {
      return `<div class="brow brow-na"><span class="bl">${label}</span><span class="btrack-na"></span><span class="bna">${esc(T('н/о'))}</span></div>`;
    }
    const shown = hasFeel ? (feel as number) : a.value;
    const val = Math.max(0, Math.min(10, shown));
    const tick = hasFeel && a.contributions.length > 0
      ? `<span class="btick" style="left:calc(${(Math.max(0, Math.min(10, a.value)) * 10).toFixed(1)}% - 1px)"></span>`
      : '';
    const valCell = hasFeel && a.contributions.length > 0
      ? `<b>${val.toFixed(1)}</b><i>${esc(T('расчёт'))} ${a.value.toFixed(1)}</i>`
      : val.toFixed(1);
    return `<div class="brow"><span class="bl">${label}</span><span class="btrack"><span class="bfill" style="width:${(val * 10).toFixed(1)}%"></span><span class="bticks"></span>${tick}</span><span class="bval">${valCell}</span></div>`;
  };
  const legend = Object.keys(overrides).length > 0
    ? `<p class="bars-legend">${esc(T('жирная цифра — по ощущениям, риска — расчёт движка'))}</p>`
    : '';
  return `<div class="bars">${allAxes.map(row).join('')}${legend}</div>`;
}

function discSvgBig(record: TastingRecord, size = 110): string {
  const style: StyleTrio = record.identity.style ? STYLE_TRIO[record.identity.style] ?? IDLE_TRIO : IDLE_TRIO;
  const core = safeHex(record.eye.coreHex, style.trio[1] ?? '#4a3b3b');
  const rim = safeHex(record.eye.rimHex, style.trio[0] ?? core);
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="${rim}"/>
    <circle cx="50" cy="50" r="38" fill="${core}"/>
    <circle cx="50" cy="50" r="43.5" fill="none" stroke="${rim}" stroke-width="6" stroke-opacity="0.65"/>
    <circle cx="50" cy="50" r="47" fill="none" stroke="#00000022" stroke-width="1"/>
  </svg>`;
}

/* ── Визитка «Витрина» (строковая версия для автономного файла) ─────────── */

function embossHtml(record: TastingRecord): string {
  return `<div class="ec-emboss" aria-hidden="true"><span>${esc(T('собрано'))}</span><i></i><span>${esc(T('в погреб'))}</span><em>${shortDate(record.identity.dateTasted)}</em></div>`;
}

function discSvg(record: TastingRecord, size = 34): string {
  const style: StyleTrio = record.identity.style ? STYLE_TRIO[record.identity.style] ?? IDLE_TRIO : IDLE_TRIO;
  const core = safeHex(record.eye.coreHex, style.trio[1] ?? '#7a2e35');
  const rim = safeHex(record.eye.rimHex, style.trio[0] ?? core);
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="${rim}"/>
    <circle cx="50" cy="50" r="38" fill="${core}"/>
    <circle cx="50" cy="50" r="43.5" fill="none" stroke="${rim}" stroke-width="6" stroke-opacity="0.6"/>
  </svg>`;
}

function exportCardHtml(record: TastingRecord, theme: CardThemeId, recordNumber: number | null): string {
  const id = record.identity;
  const t = typeOf(id);
  const style: StyleTrio = id.style ? STYLE_TRIO[id.style] ?? IDLE_TRIO : IDLE_TRIO;
  const vintageYear = /^\d{4}$/.test(id.vintage.trim()) ? esc(id.vintage.trim()) : '';
  const typeLine = esc([T(TYPE_WORDS[t]), id.style ? T(style.w) : ''].filter(Boolean).join(' '));
  const cy = esc([id.region, id.country].filter(Boolean).join(' · '));
  const abvShown = id.abv !== null ? f1(id.abv) : null;
  const no = recordNumber !== null ? `${esc(T('запись'))} № ${recordNumber}` : esc(T('черновик'));
  const date = esc(ruDate(id.dateTasted));
  const nm = esc(id.name) || esc(T('Название вина'));

  if (theme === 'burgundy') {
    return `<div class="ec-card ec-burgundy">
      <div class="ec-band"><div class="ec-nm">${nm}</div>${vintageYear ? `<div class="ec-year">${vintageYear}</div>` : ''}</div>
      <div class="ec-grid">
        <div class="ec-cell"><u>${esc(T('регион'))}</u><s>${cy || '—'}</s></div>
        <div class="ec-cell"><u>${esc(T('сорт'))}</u><s>${esc(id.grapes) || '—'}</s></div>
        <div class="ec-cell"><u>${esc(T('алкоголь'))}</u><s>${abvShown ? `${abvShown}%` : '—'}</s></div>
        <div class="ec-cell"><u>${esc(T('дегустация'))}</u><s>${date}</s></div>
      </div>
      <div class="ec-prod">${esc(id.producer) || esc(T('производитель'))} · ${no}</div>
      ${embossHtml(record)}
    </div>`;
  }

  if (theme === 'terroir') {
    return `<div class="ec-card ec-terroir">
      <div class="ec-inkstamp">${esc(T('дегустировано'))}<br>${shortDate(record.identity.dateTasted)}</div>
      <div class="ecc">
        <div class="ec-nm">${nm}</div>
        <div class="ec-tp">${typeLine}</div>
        <div class="ec-rg">${cy || esc(T('страна · регион'))}${vintageYear ? ` · ${vintageYear}` : ''}</div>
        <div class="ec-leaddot"></div>
        <div class="ec-mt">${esc([id.grapes || T('сорт'), abvShown ? `${abvShown}%` : null].filter(Boolean).join(' — '))}</div>
      </div>
      ${embossHtml(record)}
    </div>`;
  }

  /* ivory */
  return `<div class="ec-card ec-ivory">
    <div class="ecc">
      <div class="ec-cap">${esc(T('паспорт вина'))}</div>
      ${discSvg(record)}
      <div class="ec-nm">${nm}</div>
      <div class="ec-tp">${typeLine}${vintageYear ? ` · ${vintageYear}` : ''}</div>
      <div class="ec-rule"></div>
      <div class="ec-rg">${cy || esc(T('страна · регион'))}</div>
      <div class="ec-gr">${esc(id.grapes) || esc(T('сорт'))}</div>
      <div class="ec-mt">${[abvShown ? `${abvShown}%` : null, date, no].filter((x): x is string => x !== null).map(esc).join(' · ')}</div>
    </div>
    ${embossHtml(record)}
  </div>`;
}

/* ── Общие стили визитки (копия печатных токенов из index.css) ──────────── */

const CARD_CSS = `
  .ec-card{position:relative;width:100%;max-width:440px;aspect-ratio:85/55;border-radius:5px;overflow:hidden;
    box-shadow:0 6px 22px rgba(0,0,0,.26);margin:0 auto;font-family:Georgia,'Times New Roman',serif;text-align:center}
  .ecc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:5.5% 9%}
  .ec-cap{font-size:9px;letter-spacing:.3em;text-transform:uppercase;position:absolute;top:8.5%;opacity:.7}
  .ec-nm{font-size:25px;font-weight:600;letter-spacing:.06em;line-height:1.1}
  .ec-tp{font-size:9.5px;letter-spacing:.24em;text-transform:uppercase;margin-top:4px}
  .ec-rule{height:0;width:30%;border-top:1px solid #b08d3f;margin:7px auto 0;position:relative}
  .ec-rule:after{content:"";position:absolute;left:50%;top:50%;width:5px;height:5px;transform:translate(-50%,-50%) rotate(45deg);background:#b08d3f}
  .ec-rg{font-size:12.5px;font-style:italic;margin-top:3px}
  .ec-gr{font-size:10.5px;margin-top:2px;color:#5c5140}
  .ec-mt{font-size:8.5px;letter-spacing:.18em;text-transform:uppercase;margin-top:6px;color:#7a6c4e}
  .ec-ivory{background:#f4eedc;color:#33291d;border:1px solid #d9cdb0;outline:1px solid #b08d3f;outline-offset:-9px}
  .ec-ivory .ec-tp{color:#7a6c4e}
  .ec-burgundy{background:#fbf8f1;color:#2b241a}
  .ec-band{position:absolute;top:0;left:0;right:0;height:44%;background:linear-gradient(160deg,#8a3a40,#7a2e35 60%,#5f1f26);
    display:flex;flex-direction:column;align-items:center;justify-content:center;color:#f4eedc}
  .ec-band .ec-nm{letter-spacing:.06em}
  .ec-year{font-size:21px;font-weight:600;color:#e5c179;margin-top:2px}
  .ec-grid{position:absolute;top:46%;left:8%;right:8%;bottom:16%;display:grid;grid-template-columns:1fr 1fr;gap:0 8%}
  .ec-cell{border-bottom:1px solid #e2d9c4;padding:5% 0 3%;display:flex;flex-direction:column;justify-content:flex-end;text-align:center}
  .ec-cell u{font-size:7px;letter-spacing:.2em;text-transform:uppercase;text-decoration:none;color:#9a8d70}
  .ec-cell s{text-decoration:none;font-size:11px;margin-top:2px}
  .ec-prod{position:absolute;bottom:5.5%;left:8%;right:8%;text-align:center;font-size:8px;letter-spacing:.26em;text-transform:uppercase;color:#7a6c4e}
  .ec-terroir{background:#d9c6a3;color:#3a2f20;font-family:-apple-system,'Segoe UI',Arial,sans-serif}
  .ec-terroir .ecc{padding:5.5% 22% 5.5% 9%}
  .ec-terroir .ec-nm{font-weight:800;letter-spacing:-.01em;font-size:23px}
  .ec-terroir .ec-rg{font-style:italic;font-family:Georgia,serif;font-size:13px}
  .ec-inkstamp{position:absolute;right:6%;top:12%;width:22%;aspect-ratio:1;border:1.6px solid #8a4a2e;border-radius:50%;
    display:flex;align-items:center;justify-content:center;text-align:center;transform:rotate(-12deg);color:#8a4a2e;
    font-size:6.5px;letter-spacing:.12em;text-transform:uppercase;line-height:1.35;
    box-shadow:inset 0 0 0 2px #d9c6a3,inset 0 0 0 3px #8a4a2e;opacity:.85}
  .ec-leaddot{border-bottom:1px dotted #8a6a48;width:46%;margin:8px auto 0}
  .ec-emboss{position:absolute;right:4.5%;bottom:6%;width:62px;height:62px;border-radius:50%;
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    color:rgba(0,0,0,.30);font-size:6.5px;letter-spacing:.14em;text-transform:uppercase;text-align:center;transform:rotate(-8deg);
    box-shadow:-2px -2px 4px rgba(0,0,0,.16),2px 2px 4px rgba(255,255,255,.9),inset 2px 2px 5px rgba(0,0,0,.12),inset -2px -2px 5px rgba(255,255,255,.8)}
  .ec-emboss:before{content:"";position:absolute;inset:7px;border-radius:50%;border:1px solid rgba(0,0,0,.10)}
  .ec-emboss i{width:16px;height:1px;background:rgba(0,0,0,.18);margin:2px 0}
  .ec-emboss em{font-style:normal;letter-spacing:.08em;margin-top:1px;color:rgba(0,0,0,.22)}
`;

/* ── Editorial CSS (зеркало печатного листа v29 из index.css) ────────────── */

const SHEET_CSS = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin:0; background:#e9e3d6; color:#1b1712; font-family:'Bookman Old Style','URW Bookman',Charter,'Bitstream Charter',Georgia,'Times New Roman',serif; }
  .sheet { --pe-accent:#8a2f39; --pe-ink:#1b1712; --pe-dim:#776d5c; --pe-hair:#ccc4b4;
    max-width:760px; margin:26px auto; background:#fffefb; padding:36px 40px 30px;
    box-shadow:0 8px 44px rgba(0,0,0,.16); border-top:6px solid #8a2f39;
    font-size:13px; line-height:1.42; color:#1b1712; }
  .sheet * { font-variant-numeric: tabular-nums; }
  .p-mast { padding-bottom:12px; border-bottom:2px solid var(--pe-ink); }
  .p-mkick { display:flex; justify-content:space-between; align-items:baseline; gap:16px; padding-bottom:6px;
    border-bottom:1px solid var(--pe-hair); margin-bottom:12px; }
  .p-kicker { font-size:10px; letter-spacing:.26em; text-transform:uppercase; color:var(--pe-accent); }
  .p-mrec { font-size:11px; color:var(--pe-dim); letter-spacing:.06em; white-space:nowrap; }
  .p-mmain { display:flex; gap:22px; align-items:center; }
  .p-mtitle { flex:1; min-width:0; }
  .p-name { font-size:30px; font-weight:700; line-height:1.08; margin:0 0 4px; letter-spacing:.005em; }
  .p-name::first-letter { color:var(--pe-accent); }
  .p-deck { font-style:italic; color:var(--pe-dim); margin:0; font-size:13px; }
  .p-mside { display:flex; gap:12px; align-items:center; flex:none; }
  .p-medal { position:relative; width:64px; height:64px; border-radius:50%; border:1.4px solid var(--pe-accent);
    display:flex; flex-direction:column; align-items:center; justify-content:center; flex:none; }
  .p-medal:before { content:""; position:absolute; inset:3px; border-radius:50%; border:1px dashed var(--pe-accent); opacity:.5; }
  .p-medal b { font-size:20px; line-height:1; color:var(--pe-accent); font-weight:700; }
  .p-medal i { font-style:normal; font-size:6px; letter-spacing:.14em; text-transform:uppercase; color:var(--pe-dim);
    text-align:center; line-height:1.5; }
  .p-stamp { width:58px; margin:0; flex:none; }
  .p-stamp img { width:58px; height:72px; object-fit:cover; display:block; border:1px solid var(--pe-hair); border-radius:2px; }
  .p-stamp figcaption { font-size:7px; letter-spacing:.08em; text-transform:uppercase; color:var(--pe-dim);
    text-align:center; margin-top:3px; white-space:nowrap; }
  .p-factsbar { display:flex; margin-top:12px; border-top:1px solid var(--pe-hair); padding-top:7px; }
  .p-fcol { flex:1; min-width:0; padding:0 10px; border-left:1px solid var(--pe-hair); }
  .p-fcol:first-child { border-left:none; padding-left:0; }
  .p-fcol i { display:block; font-style:normal; font-size:7.5px; letter-spacing:.2em; text-transform:uppercase;
    color:var(--pe-accent); font-weight:700; margin-bottom:3px; }
  .p-fcol b { font-weight:600; font-size:12.5px; line-height:1.25; display:block; }
  .p-sec { margin-bottom:12px; }
  .p-sechead { display:flex; align-items:baseline; gap:10px; margin:16px 0 7px; }
  .p-sectitle { font-size:11px; letter-spacing:.2em; text-transform:uppercase; color:var(--pe-accent);
    font-weight:700; white-space:nowrap; }
  .p-secrule { flex:1; border-top:1px solid var(--pe-hair); position:relative; top:-3px; }
  .p-secnum { font-size:10px; color:var(--pe-dim); letter-spacing:.08em; }
  .kvgrid { display:grid; grid-template-columns:1fr 1fr; gap:3px 22px; }
  .kv { display:flex; gap:8px; align-items:baseline; min-width:0; }
  .kv i { font-style:normal; font-size:11px; color:var(--pe-dim); white-space:nowrap; }
  .kv b { font-weight:600; font-size:13px; min-width:0; }
  .kvw { grid-column:1 / -1; }
  .na { color:#9a937f; }
  .p-eyegrid { display:flex; gap:26px; align-items:center; }
  .p-eyegrid .grow { flex:1; min-width:260px; }
  .p-discw { flex:none; text-align:center; }
  .p-discw i { display:block; font-style:normal; font-size:9.5px; color:var(--pe-dim); margin-top:3px;
    letter-spacing:.04em; white-space:nowrap; }
  .chips { display:flex; flex-wrap:wrap; gap:4px 16px; margin-top:9px; }
  .fam { display:inline-flex; align-items:baseline; gap:6px; font-size:11.5px; }
  .famname { font-weight:700; }
  .fam i { font-style:normal; color:var(--pe-dim); }
  .fam i:before { content:"·"; margin-right:5px; color:var(--pe-accent); }
  .p-palgrid { display:flex; gap:26px; align-items:flex-start; }
  .bars { flex:none; width:300px; }
  .brow { display:grid; grid-template-columns:118px 1fr 58px; gap:10px; align-items:center; padding:4px 0; }
  .bl { font-size:11.5px; color:#55504a; font-weight:600; }
  .btrack { position:relative; display:block; height:9px; border-radius:999px; background:#f3efe6; border:1px solid #b9b2a0; }
  .bfill { position:absolute; top:0; bottom:0; left:0; border-radius:999px; background:#1b1712; opacity:.82; }
  .bticks { position:absolute; inset:0; border-radius:999px; background:repeating-linear-gradient(90deg, rgba(29,26,21,.10) 0 1px, transparent 1px 10%); }
  .bval { font-size:11.5px; font-weight:400; text-align:right; line-height:1.2; }
  .bval b { font-size:12.5px; font-weight:700; }
  .bval i { display:block; font-style:normal; font-weight:400; font-size:9px; color:#9a937f; }
  .btick { position:absolute; top:-2px; bottom:-2px; width:2px; border-radius:1px; background:#1b1712; opacity:.55; }
  .bars-legend { font-size:9px; color:#9a937f; margin:4px 0 0; }
  .brow-na .bl { color:#9a937f; font-weight:500; }
  .btrack-na { display:block; height:9px; border-radius:999px; border:1px dashed #cfc7b2; }
  .bna { font-size:10.5px; color:#9a937f; font-style:italic; text-align:right; }
  .p-assoc { border-left:2px solid var(--pe-accent); padding-left:14px; }
  .p-assockey { font-size:9px; letter-spacing:.2em; text-transform:uppercase; color:var(--pe-accent); font-weight:700; margin-bottom:3px; }
  .p-assoctext { font-style:italic; font-size:14px; line-height:1.4; margin:0; }
  .p-emojirow { display:flex; gap:9px; margin-top:9px; font-size:15px; line-height:1; }
  .p-gastro { margin:9px 0 0; font-size:12.5px; }
  .p-gastro i { font-style:normal; font-size:9px; letter-spacing:.12em; text-transform:uppercase; color:var(--pe-dim); margin-right:4px; }
  .p-medianote { margin:9px 0 0; font-size:12px; color:var(--pe-dim); border-top:1px solid var(--pe-hair); padding-top:7px; }
  .p-medianote b { color:var(--pe-ink); font-weight:600; }
  .p-foot { margin-top:20px; border-top:1px solid var(--pe-hair); padding-top:8px; font-size:10px; color:var(--pe-dim);
    display:flex; justify-content:space-between; gap:16px; flex-wrap:wrap; text-align:left; }
  .p-page2 { margin-top:26px; }
  .p-hero { margin:0 0 12px; }
  /* v29.2: рамка героя родного ratio — ширина в мм + aspect-ratio в атрибутах,
     по центру; max-width:100% — экранная страховка узких окон (в печати
     контент ровно 180 мм, рамка не сжимается). */
  .p-heroFr { margin:0 auto; max-width:100%; overflow:hidden; border:1px solid var(--pe-hair); border-radius:3px; }
  .p-heroFr img { width:100%; height:100%; object-fit:cover; display:block; }
  .p-herocap { display:flex; justify-content:space-between; align-items:baseline; gap:18px; margin-top:7px; }
  .p-herocap b { font-style:italic; font-weight:400; font-size:16px; }
  .p-herocap span { font-size:9px; color:var(--pe-dim); letter-spacing:.12em; text-transform:uppercase; white-space:nowrap; }
  .p-galsec { margin-top:20px; }
  /* v29.2: «умные строки» — как в печатном листе: ландшафт один на строку,
     портреты парами, квадрат сам или в пару; высота строки = (180 − зазоры)/
     Σratio с потолком; рамка = родной ratio снимка; ни один пиксель не обрезан. */
  .p-jrows { margin-top:8px; }
  .p-jrow { display:flex; justify-content:center; gap:4mm; margin:0 0 6px; }
  .p-jfig { margin:0; }
  .p-jfr { max-width:100%; overflow:hidden; border:1px solid var(--pe-hair); border-radius:2px; }
  .p-jfr img { width:100%; height:100%; object-fit:cover; display:block; }
  .p-jfig figcaption { font-size:8.5px; color:var(--pe-dim); letter-spacing:.1em; text-transform:uppercase;
    text-align:center; margin-top:5px; }
  .p-palstrip { margin-top:14px; }
  .p-palkey { font-size:9px; letter-spacing:.2em; text-transform:uppercase; color:var(--pe-accent); font-weight:700; margin-bottom:5px; }
  .p-palrow { display:flex; gap:7px; }
  .p-palchip { flex:1; min-width:0; }
  .p-palswatch { position:relative; display:block; height:34px; border-radius:3px; border:1px solid rgba(0,0,0,.35); }
  .p-palswatch b { position:absolute; left:4px; top:1px; font-size:8px; font-weight:700; }
  .p-palchip i { display:block; font-style:normal; font-size:8.5px; color:var(--pe-dim); margin-top:3px;
    text-align:center; letter-spacing:.03em; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .p-palnote { font-size:8.5px; color:#9a937f; margin:4px 0 0; }
  pre.notes { text-align:left; font:12px/1.5 ui-monospace,monospace; background:#faf7f2; padding:14px; border:1px solid var(--pe-hair);
    white-space:pre-wrap; border-radius:6px; }
  .vwrap { display:flex; justify-content:center; margin:10px 0 4px; }
${CARD_CSS}
  @media print {
    body { background:#fff; }
    .sheet { box-shadow:none; margin:0; max-width:none; padding:0; border-top:none; }
    .p-sechead, .kvgrid, .p-eyegrid, .p-palgrid, .p-assoc, .p-hero, .p-jrow, .p-factsbar, .brow, .p-palstrip { break-inside:avoid; page-break-inside:avoid; }
    .p-page2 { break-before:page; page-break-before:always; margin-top:0; }
    @page { size:A4 portrait; margin:12mm 15mm; }
  }
`;

/* ── Сборка файла ────────────────────────────────────────────────────────── */

export function buildStandaloneHtml(
  record: TastingRecord,
  d: Digest,
  theme: CardThemeId,
  recordNumber: number | null,
  /* v29.1: акцентные цвета картины (extractPalette мудборда) — считает
   * ExportModal через photoPaletteOf() ДО сборки строки: сборка остаётся
   * синхронной и без DOM. null (нет мудборда/сбой) — стрипа просто нет. */
  mbPalette: PaletteSwatch[] | null = null,
): string {
  const isPro = record.mode === 'sommelier-pro';
  const id = record.identity;

  /* ── живая шапка ── */
  const score100 =
    isPro && record.conclusion.score100 !== null && Number.isFinite(Number(record.conclusion.score100))
      ? Math.round(Number(record.conclusion.score100))
      : null;
  const cardPhoto = record.cardPhotoId
    ? record.photos.find((p) => p.id === record.cardPhotoId && p.dataUrl.startsWith('data:image/')) ?? null
    : null;
  const recLine = recordNumber !== null ? `${T('запись')} № ${recordNumber} · ${ruDate(id.dateTasted)}` : T('черновик');
  const deck = [
    id.vintage.trim() || (id.name ? 'NV' : null),
    [id.region, id.country].filter(Boolean).join(', ') || null,
  ]
    .filter(Boolean)
    .join(' — ');
  const facts: [string, string][] = [];
  const typeLineFull = styleFullLabel(id);
  if (typeLineFull) facts.push([T('Тип'), T(typeLineFull)]);
  if (id.grapes) facts.push([T('Сорта'), T(id.grapes)]);
  if (id.abv !== null) facts.push([T('Алкоголь'), `${f1(id.abv)}%`]);
  if (id.taster) facts.push([T('Дегустатор'), id.taster]);

  const masthead = `
  <header class="p-mast">
    <div class="p-mkick">
      <span class="p-kicker">${esc(T('Дегустационный лист'))} · SAT 2021 · ${esc(T('Сомелье Pro'))}</span>
      <span class="p-mrec">${esc(recLine)}</span>
    </div>
    <div class="p-mmain">
      <div class="p-mtitle">
        <h1 class="p-name">${esc(d.title)}</h1>
        ${deck ? `<p class="p-deck">${esc(deck)}</p>` : ''}
      </div>
      ${(score100 !== null || cardPhoto) ? `<div class="p-mside">
        ${score100 !== null ? `<div class="p-medal"><b>${score100}</b><i>Parker<br>${esc(T('из 100'))}</i></div>` : ''}
        ${cardPhoto ? `<figure class="p-stamp"><img src="${safePhotoSrc(cardPhoto.dataUrl)}" alt="" style="object-position:50% 14%"><figcaption>${esc(T('аверс'))} · ${esc(T('в шапке'))}</figcaption></figure>` : ''}
      </div>` : ''}
    </div>
    ${facts.length > 0 ? `<div class="p-factsbar">${facts.map(([k, v]) => `<div class="p-fcol"><i>${esc(k)}</i><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
  </header>`;

  /* ── Глаз ── */
  const core = safeHex(record.eye.coreHex, '#4a3b3b');
  const rim = safeHex(record.eye.rimHex, core);
  const eyePairs = d.eye.filter(([k]) => k !== 'Диск (ядро/кайма)');
  const eyeHtml = `
  <section><div class="p-sechead"><span class="p-sectitle">${esc(T('Глаз'))}</span><span class="p-secrule"></span><span class="p-secnum">01</span></div>
    <div class="p-eyegrid">
      <div class="grow">${kvRows(eyePairs)}</div>
      <div class="p-discw">${discSvgBig(record, 64)}
        <i>${hexNameLine(T('ядро'), record.eye.coreHex, core)}</i>
        <i>${hexNameLine(T('кайма'), record.eye.rimHex, rim)}</i>
      </div>
    </div></section>`;

  /* ── Нос ── */
  const chips = aromaChipsHtml(record);
  const nosePairs = chips ? d.nose.filter(([k]) => k !== 'Ароматы') : d.nose;
  const noseHtml = `
  <section><div class="p-sechead"><span class="p-sectitle">${esc(T('Нос'))}</span><span class="p-secrule"></span><span class="p-secnum">02</span></div>
    ${kvRows(nosePairs)}${chips}</section>`;

  /* ── Рот · SAT ── */
  const palateHtml = `
  <section><div class="p-sechead"><span class="p-sectitle">${esc(T('Рот'))} · SAT</span><span class="p-secrule"></span><span class="p-secnum">03</span></div>
    <div class="p-palgrid">
      ${sensoryBarsHtml(d.profile.axes, record.palateOverrides ?? {})}
      <div style="flex:1;min-width:260px">${kvRows(d.palate)}</div>
    </div></section>`;

  /* ── Итог · BLIC ── */
  const conclHtml = `
  <section><div class="p-sechead"><span class="p-sectitle">${esc(T('Итог'))} · BLIC</span><span class="p-secrule"></span><span class="p-secnum">04</span></div>
    ${kvRows(d.conclusion)}</section>`;

  /* ── Образ · Гастрономия ── */
  const hasMedia = record.media.image || record.media.emojis.length > 0 || record.media.gastronomy.length > 0 || record.media.notes;
  const mediaHtml = `
  <section><div class="p-sechead"><span class="p-sectitle">${esc(T('Образ · Гастрономия'))}</span><span class="p-secrule"></span><span class="p-secnum">05</span></div>
    <div class="p-assoc">
      ${hasMedia ? `
      ${record.media.image ? `<div class="p-assockey">${esc(T('Ассоциативный образ'))}</div><p class="p-assoctext">${esc(record.media.image)}</p>` : ''}
      ${record.media.emojis.length > 0 ? `<div class="p-emojirow">${record.media.emojis.map((e) => `<span>${esc(e)}</span>`).join('')}</div>` : ''}
      ${record.media.gastronomy.length > 0 ? `<p class="p-gastro"><i>${esc(T('Гастрономия'))}:</i> ${esc(record.media.gastronomy.join(' · '))}</p>` : ''}
      ${record.media.notes ? `<p class="p-medianote"><b>${esc(T('Заметки'))}:</b> ${esc(record.media.notes)}</p>` : ''}` : '<p class="na">—</p>'}
    </div></section>`;

  /* ── Стр. 2: визуальная страница ── */
  const validPhotos = record.photos
    .filter((p) => p.dataUrl.startsWith('data:image/'))
    .map((p) => ({ p, src: safePhotoSrc(p.dataUrl) }))
    .filter((x): x is { p: PhotoAttachment; src: string } => x.src !== null)
    .slice(0, 8);
  const moodboard = validPhotos.find((x) => x.p.role === 'moodboard') ?? null;
  const hero = moodboard ?? (cardPhoto ? { p: cardPhoto, src: safePhotoSrc(cardPhoto.dataUrl) ?? '' } : null) ?? validPhotos[0] ?? null;
  const album = validPhotos.filter((x) => x.p.id !== hero?.p.id);
  const heroCap = record.media.image || d.title;
  /* v29.2: точные мм-рамки — герой по родному ratio, альбом «умными строками».
   * Общий модуль с печатным листом — файл и печать совпадают. */
  const heroF = hero ? heroFrame(hero.p) : null;
  const albumRows = layoutAlbum(album.map((x) => x.p));
  const srcById = new Map(album.map((x) => [x.p.id, x.src] as const));

  const page2 = validPhotos.length > 0
    ? `<div class="p-page2">
        <div class="p-mkick">
          <span class="p-kicker">${esc(T('Визуальная страница'))} · ${esc(T('Мудборд и фотоальбом'))}</span>
          <span class="p-mrec">${esc(recLine)}</span>
        </div>
        ${hero && heroF ? `<figure class="p-hero">
          <div class="p-heroFr" style="width:${heroF.wMm}mm;aspect-ratio:${aspectRatioAttr(hero.p.width, hero.p.height)}">
            <img src="${hero.src}" alt="${esc(T(PHOTO_CAPTIONS[hero.p.role]))}" style="object-position:${PHOTO_POS[hero.p.role]}">
          </div>
          <figcaption class="p-herocap"><b>${esc(heroCap)}</b><span>${esc(T(PHOTO_CAPTIONS[hero.p.role]))}${record.media.image ? ` · ${esc(T('из ассоциативного образа'))}` : ''}</span></figcaption>
        </figure>` : ''}
        ${mbPalette && mbPalette.length > 0 ? `<div class="p-palstrip">
          <div class="p-palkey">${esc(T('Акцентные цвета картины'))}</div>
          <div class="p-palrow">${mbPalette
            .map((sw) => {
              const dark = luminance(sw.hex) < 0.55;
              return `<div class="p-palchip"><span class="p-palswatch" style="background:${safeHex(sw.hex, '#776d5c')}"><b style="color:${dark ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.62)'}">${Math.round(sw.weight * 100)}%</b></span><i>${esc(sw.hex.toUpperCase())}</i></div>`;
            })
            .join('')}</div>
          <p class="p-palnote">${esc(T('Статистика снимка, а не вина: блики и баланс белого сдвигают оттенок.'))}</p>
        </div>` : ''}
        ${album.length > 0 ? `<div class="p-galsec">
          <div class="p-sechead"><span class="p-sectitle">${esc(T('Фотоальбом'))}</span><span class="p-secrule"></span><span class="p-secnum">${album.length}</span></div>
          <div class="p-jrows">${albumRows
            .map(
              (row) => `<div class="p-jrow">${row.frames
                .map(
                  (f) => `<figure class="p-jfig"><div class="p-jfr" style="width:${f.wMm}mm;aspect-ratio:${aspectRatioAttr(f.photo.width, f.photo.height)}"><img src="${srcById.get(f.photo.id) ?? ''}" alt="${esc(T(PHOTO_CAPTIONS[f.photo.role]))}" style="object-position:${PHOTO_POS[f.photo.role]}"></div><figcaption>${esc(T(PHOTO_CAPTIONS[f.photo.role]))}</figcaption></figure>`,
                )
                .join('')}</div>`,
            )
            .join('')}</div>
        </div>` : ''}
      </div>`
    : '';

  const foot = `
  <footer class="p-foot">
    <span>${esc(T('Учебный лист в духе WSET L3 SAT; не является официальным документом WSET.'))}</span>
    <span>SAT Companion ${PRINT_VERSION} · editorial · ${esc(ruDate(id.dateTasted) || '—')}</span>
  </footer>`;

  return `<!doctype html>
<html lang="${getTrLang()}">
<head>
<meta charset="utf-8"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"/>
<meta name="referrer" content="no-referrer"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc(d.title)} — ${esc(T('Дегустационная карта'))}</title>
<style>${SHEET_CSS}</style>
</head>
<body>
<div class="sheet">
  ${masthead}
  ${eyeHtml}
  ${noseHtml}
  ${palateHtml}
  ${conclHtml}
  ${mediaHtml}
  ${foot}
  ${page2}
  <h2 class="p-sechead"><span class="p-sectitle">${esc(T('Полная заметка (TXT)'))}</span><span class="p-secrule"></span></h2>
  <pre class="notes">${esc(buildTxt(record, d))}</pre>
  <div class="p-sechead"><span class="p-sectitle">${esc(T('Визитка'))}</span><span class="p-secrule"></span></div>
  <div class="vwrap">${exportCardHtml(record, theme, recordNumber)}</div>
</div>
</body>
</html>`;
}

/** Триггер скачивания файла из строки. */
export function downloadFile(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Безопасное имя файла по вину. */
export function fileSlug(record: TastingRecord): string {
  const base = [record.identity.producer, record.identity.name, record.identity.vintage]
    .filter(Boolean)
    .join('-')
    .replace(/[^\p{L}\p{N}-]+/gu, '_')
    .slice(0, 60);
  return base || 'degustaciya';
}
