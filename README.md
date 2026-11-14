# 🍷 Sommelier SAT Companion

**A tasting notebook that thinks in WSET.** Describe every bottle you drink in the language of the WSET® Level 3 Systematic Approach to Tasting — with a structural profile engine, an anomaly detector and a print shop that lays out your notes like a wine passport.

[![License: MIT](https://img.shields.io/badge/License-MIT-2b3d30.svg)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19-149eca.svg)](https://react.dev)
[![TypeScript strict](https://img.shields.io/badge/TS-strict-3178c6.svg)](tsconfig.json)
[![Offline PWA](https://img.shields.io/badge/PWA-offline--first-8dc78a.svg)](#-pwa)

**Demo (GitHub Pages):** `https://latitude-53.github.io/sommelier-sat-companion/` ·
**Single-file build:** [`docs/index.html`](docs/index.html) — download it, open it on a phone, it just works. No server, no account, no telemetry: your cellar lives in IndexedDB on your device.

---

## The story

I built this for myself. Not for an exam, not for a blog — my tasting notes were a mess: half-sentences in phone memos, three different notebooks, photos of labels lost somewhere in the gallery. I wanted one place where every bottle gets described *properly* — structured, honest, comparable months later.

The grammar I borrowed from the WSET Level 3 SAT, because it's the most honest one I know: no points, no "I liked it" — just what's actually in the glass. On top of it lives **Sommelier Lab Pro** — the free-play mode with a HEX color disc, acidity waveforms, a tannin texture matrix, a caudaliemeter (yes, a stopwatch for the finish) and a 100-point scale, if you miss points.

The workflow is deliberately tiny: **three taps** — *what's in the glass → where it's from → details* — and the wine has a passport. Eyes, nose, palate and the verdict (BLIC) come after, at your own pace.

## What's inside

- 🎓 **Two modes.** **WSET** — strict, exam-shaped: one color category, ABV caliber, BLIC without scores, and a «submission sheet» that honestly tells you how much of the SAT you actually filled. **Sommelier Lab Pro** — everything above plus the toys. Switching to WSET strips the Pro fields: SAT doesn't recognize them.
- 🧮 **A structural profile engine.** Six axes (0–10) computed from your answers — with full contribution tails, so every score can be explained down to "this came from the lime notes".
- 🕵️ **An anomaly detector.** Nine rules that catch logical contradictions — "high acidity but round texture?", "sweet with no fruit anchor?" — before you submit nonsense to yourself.
- 🖨 **A print shop, «Vitrina».** An A4 sheet laid out on one vertical axis with a wine card in three themes (Ivory / Burgundy / Terroir) and a blind **emboss stamp**. Optional stuff — photos, associations — goes to page 2, and page 2 only exists if there's something to show.
- 📦 **Exports that agree with each other.** Print/PDF, standalone HTML, TXT, Markdown, JSON backup — all built from one deterministic digest, so the print never disagrees with the TXT.
- 📷 **A cellar.** IndexedDB storage, compressed photos, full JSON backup/restore. Offline from day one, fonts included.

## Screenshots

| Passport (WSET) | Submission sheet |
|---|---|
| ![WSET passport](docs/screenshots/wset-passport.png) | ![Submission sheet](docs/screenshots/wset-submission-sheet.png) |

| Print «Vitrina»: Ivory | Burgundy | Terroir |
|---|---|---|
| ![Ivory](docs/screenshots/print-vitrina-ivory.png) | ![Burgundy](docs/screenshots/print-vitrina-burgundy.png) | ![Terroir](docs/screenshots/print-vitrina-terroir.png) |

*Mobile 390px:* ![Mobile export](docs/screenshots/mobile-390-export.png)

## How it thinks

No magic — sensory science and enological psychophysics you can argue with:

<details open>
<summary><b>📊 The mathematical engine under the hood</b></summary>

- **Non-Zero-Sum Aroma Wheel (Weber–Fechner Law):** Conventional tasting apps treat aromas as a zero-sum pie chart — finding secondary oak or tertiary leather unfairly dilutes the fruit score. Our engine uses a logarithmic receptor saturation model: a dominant note (e.g. cherry at level 3 in Sangiovese) secures a solid baseline ($P_F = 7.6/10$), and additional descriptors add cumulative complexity without penalizing the core.
- **No Descriptor Ceiling (v23):** Mark as many descriptors as your nose finds — the math converges instead of clipping: the Zipf tail decays geometrically (1 → ½ → ¼ → 0.1 → …), and $P_F$ rides a smooth asymptote at 10 ($9 + \tanh(x-9)$ above the knee) — anchors stay exact, the scale stays honest. Custom descriptors live in the same engine: they feed $P_F$, $\Phi_{\text{fresh}}$, entropy and the pyramid.
- **Parker-Calibrated 100-Point Scale (v23):** The WSET verdict locks the numeric slider into the canonical Robert Parker bands — 1:1: 50–59 unacceptable, 60–69 below average, 70–79 average/soundly made, 80–89 above average to very good, 90–95 outstanding, 96–100 extraordinary. Each corridor shows the official wording under the slider, so the score is never "Good = 96" nonsense.
- **"By Feel" Overrides (v24/v24.1):** The engine keeps its descriptor math, but every profile axis also accepts the taster's own 0–10 number: flip the «By feel» chip and drag the gold marker **directly on the original bar** (v24.1 — the alien native slider is gone; pointer-drag with `touch-none`, keyboard ←/→/Home/End via `role="slider"`). The bar shows your value, a thin tick shows the machine's calc, the panel shows the delta — and the passport math (ring, BLIC, score100) stays untouched: an honest "eye vs engine" comparison. Unassessed axes can be felt too (the machine stays silent, you don't).
- **Fruit Freshness Register ($\Phi_{\text{fresh}}$):** Dynamically partitions fruit descriptors into *Primary Fresh* vs. *Tertiary/Dense* (jam, prune, fig), determining whether the wine expresses crunchy youth or mellow maturity.
- **Shannon Entropy Complexity ($H$):** Measures polyphonic balance across aroma families rather than just counting checkboxes. A mono-varietal citrus bomb gets classified as *Mono-focus*, while multi-family balance achieves *Polyphonic Complexity*.
- **Parametric Aging Kinetics & The "Dumb Phase":** Computes continuous lifespan ($L$) via preservation forces (tannin shield, acid spine, sugar, alcohol). For collectible age-worthy wines (Barolo, Grand Cru Bordeaux), the spline dynamically carves out the **"Dumb Phase"** (the awkward closed period where primary fruit sleeps before tertiary glory emerges).
- **Dual-Score & Dual-Contour Radar:** Computes **Score Today** (reflecting youthful austerity discounts) $\longrightarrow$ **Zenith Potential at Peak** ($S_{\text{zenith}}$), accompanied by a dashed future radar overlay showing how acid and tannins will integrate over 8–10 years.
- **Computed Minerality:** Never asked directly — harvested from flint, slate, iodine, sea salt descriptors, and tasting text regexes.

</details>

## The card & the print shop

The sheet is built on one vertical axis: brand line → title → **wine card** → metadata → SAT sections → verdict pills. The wine card comes in three themes:

- **Ivory** — paper frame with a gold keyline, wine-color disc, diamond rule;
- **Burgundy** — bordeaux ribbon header, gold vintage, 2×2 facts grid, producer footer;
- **Terroir** — kraft paper, bold sans, ink stamp *«dégusté»*, dotted leaders.

The card carries an **emboss stamp (П4)**: a blind impression *«assembled · to cellar · date»* — no ink, just light and shadow. The standalone HTML export is assembled in the same system, so what you print is what you share.

## Try it

**Zero-install:** grab [`docs/index.html`](docs/index.html), send it to your phone, open it. It's a full offline app in one file.

**As a PWA:** serve the `dist/` build over HTTPS, install from the browser, get the Gothic passport-check icon on your home screen.

**From source:**

```bash
npm install
npm run dev          # dev server on :5173
npm run build        # typecheck + PWA build → dist/
npm run build:single # one self-contained HTML → dist-single/index.html
npm run icons        # regenerate PWA icons (dependency-free PNG rasterizer)
```

**GitHub Pages:** Settings → Pages → *Deploy from a branch* → `main` → `/docs`. Update: `npm run build:single && cp dist-single/index.html docs/index.html`.

## Security (fortified)

The app is fully offline by design, and the browser is now forced to agree:

- **CSP lockdown** — `default-src 'self'`, no external hosts, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `frame-src 'none'`. Nothing to load, nowhere to phone home.
- **Exported files are sandboxed too** — every standalone HTML report ships with its own CSP (`default-src 'none'`: inline styles + data-images only) and **contains zero scripts**.
- **Data-boundary sanitisation** — records restored from backups/IndexedDB pass through a normaliser: photo `src` accepts only whitelisted `data:image/*` base64, HEX colors are regex-whitelisted before entering SVG attributes, numeric fields are coerced.
- **Escaped string assembly** — HTML exports build through a strict escape helper (`& < > " '`), photo data-URLs validated against a strict format whitelist (SVG deliberately excluded — it can carry scripts).
- **Upload guards** — photos are checked for MIME type and size (30 MB cap) before decoding.
- **`npm audit`: 0 vulnerabilities** (prod + dev). No telemetry, no analytics, no network requests — there is nothing to breach.

## Roadmap

- 🕵️ **Blind Tasting Deduction Engine** — probabilistic varietal matching via vector cosine similarity (in research)
- ⚔️ **Side-by-Side Cellar Flights** — dual-radar comparison of two bottles
- 📸 **Social Media Card Generator** — 9:16 Stories / 4:5 Feed canvas export for Instagram & Telegram
- 🔍 Cellar search & multi-vintage filters

## 🇷🇺 Русская версия

<details>
<summary><b>Открыть README по-русски</b></summary>

**Сомелье SAT Компаньон** — блокнот дегустаций, который думает по WSET. Я сделал его для себя: заметки по винам жили в трёх блокнотах, мемах телефона и фотках этикеток, и ни одну дегустацию нельзя было честно сравнить с другой. Скелет — WSET Level 3 SAT, самая честная грамматика вкуса: без очков и «мне понравилось», только то, что в бокале. Сверху — режим **Sommelier Lab Pro**: диск цвета в HEX, формы кислотности, матрица танинов, каудалиемер и 100-балльная шкала.

**Три касания** — «что в бокале → откуда → детали» — и у вина есть паспорт. Дальше Глаз, Нос, Рот и вердикт BLIC в своём темпе. Всё хранится локально (IndexedDB), один HTML-файл работает офлайн.

**Два режима.** **WSET** — быстрый проход по вину: одна категория цвета, калибр ABV, строго BLIC, «Бланк к сдаче» честно показывает заполненность SAT. **Pro** — всё остальное. Переключение в WSET обнуляет Pro-поля (SAT их не признаёт).

**Математика профиля.** Шесть осей 0–10, каждая — формула над ответами SAT:

- **Кислотность** = база − маскировка сахаром (−0.5…−2.0) + форма волны (6 профилей).
- **Танины** = база + 0.5·(кислота ≥ med+) − сглаживание сахаром + текстура (−1.2…+1.2).
- **Тело** = база + сахар (0…+2) + алкоголь (−0.5…+1.5) + ножки + новый дуб.
- **Фруктовость** = ползунок − увядание + 0.5·(финиш ≥ 8 с).
- **Минеральность** — не спрашивается, а вычисляется: regex-маркеры (кремень/сланец/TDN/йод/соль) из колеса ароматов, финиша и свободного текста.
- **Ощущаемая сладость** = сахар − кислота сушит (до −1.6) − танины сушат (до −1.2).

Баланс (B из BLIC): «сладкое с ярким фруктовым якорем не штрафуется», «сахар без якоря» — дисбаланс (фрукты < 4 при полусладком+). У каждой оси — полный хвост вкладов, поэтому интерфейс всегда может показать, *почему* число — число.

**Печать «Витрина».** Лист на одной вертикальной оси: бренд → титул → визитка вина (Слоновая кость / Бургундия / Терруар) → мета → секции SAT → итог. На визитке — тиснение П4: слепой оттиск «собрано · в погреб · дата» без краски. Всё опциональное (фото, ассоциативный ряд) уходит на вторую страницу, и она появляется только если есть что показывать. Автономный HTML-экспорт собирается в той же системе.

**Сборка:**

```bash
npm install
npm run dev          # dev-сервер :5173
npm run build        # typecheck + PWA → dist/
npm run build:single # один HTML → dist-single/index.html
npm run icons        # перегенерация иконок (свой PNG-растеризатор)
```

**GitHub Pages:** Settings → Pages → ветка `main` → папка `/docs`.

</details>

## Disclaimer

WSET® and Systematic Approach to Tasting® are registered trademarks of the Wine & Spirit Education Trust. This project is an independent personal tool, not affiliated with and not endorsed by WSET Ltd. SAT structure is described to the extent available in open educational materials. Drink responsibly — 18+/21+ depending on your jurisdiction.

## License

[MIT](LICENSE) — use it, fork it, taste with it. 🍷
