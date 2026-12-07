#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""verify_v24.py — приёмка релиза v24/v24.1 («по ощущениям» + фикс гастрономии).

v24.1: редактор ощущений — прямо на оригинальном баре (drag по дорожке
+ клавиатура role="slider"), нативный <input type="range"> убран.

Части:
  A. Статика single-file (dist-single/index.html) — маркеры v23 + v24/v24.1
  B. PWA-билд (dist/)
  C. Рантайм (Playwright): EN-дефолт, пресет, колесо >10, Паркер,
     «по ощущениям» (чип → drag по бару → дельта → перcист → сброс),
     своя гастропара через форму, оба следа в экспорте,
     7 вкладок без кириллицы, RU-санити.
Каждая проверка печатает OK/FAIL; итог — ALL OK или список провалов.
"""
import json
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SINGLE = ROOT / "dist-single" / "index.html"
DIST = ROOT / "dist"
OUT = ROOT / "scripts" / "_out"

results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, info: str = "") -> None:
    results.append((name, ok, info))
    print(f"{'OK ' if ok else 'FAIL'} | {name}" + (f" | {info}" if info and not ok else ""))


CYR = re.compile(r"[\u0400-\u04FF]")

# ── A. Статика single-file ────────────────────────────────────────────────
html = SINGLE.read_text(encoding="utf-8")

check("A1 single-file существует и >1МБ", SINGLE.exists() and SINGLE.stat().st_size > 1_000_000, f"size={SINGLE.stat().st_size if SINGLE.exists() else 0}")
check("A2 CSP приложения (default-src 'self')", "default-src 'self'" in html)
check("A3 referrer no-referrer", 'content="no-referrer"' in html)
check("A4 CSP шаблона экспорта (default-src 'none')", "default-src 'none'" in html)
check("A5 charset utf-8", 'charset="UTF-8"' in html or "charset=utf-8" in html)
ext = re.findall(r'(?:src|href)="(https?://[^"]+)"', html)
check("A6 нет внешних src/href", len(ext) == 0, f"найдено: {ext[:3]}")
check("A7 маркер v22 localizePreset (Brut Champagne в EN_MAP)", "Brut Champagne" in html)
check("A8 маркер hex-белого списка (safeHex-regex)", "#[0-9a-fA-F]{3,8}" in html)
check("A9 маркер фото-лимита 30МБ", "30 * 1024 * 1024" in html or "лимит 30 МБ" in html)
check("A10 потолок снят: MAX_DESCRIPTORS отсутствует", "MAX_DESCRIPTORS" not in html)
check("A11 новый лимит — только свои теги в семействе", "10 custom descriptors per family" in html)
check("A12 Паркер: коридор 96–100 в EN_MAP", "Outstanding (96\u2013100)" in html)
check("A13 Паркер: канон 96–100 (extraordinary)", "worth a special effort" in html)
check("A14 мягкий потолок P_F: Math.tanh в бандле", "Math.tanh" in html)

# v24 «по ощущениям»: тип, действие, санитайзер-маркеры
check("A15 feel: 'By feel' в EN_MAP", "By feel" in html)
check("A16 feel: действие patch-palate-override", "patch-palate-override" in html)
check("A17 feel: поле palateOverrides в бандле", "palateOverrides" in html)
check("A18 feel: 'Reset feel values' (глобальный сброс)", "Reset feel values" in html)
check("A19 feel: EN-ключ 'vs calc' (дельта)", "vs calc" in html)
check("A20 gastro: кнопка gastro-add (фикс Enter-only)", "gastro-add" in html)

# v24.1: редактор на оригинальном баре — нативный слайдер убран
check("A21 feel: бар-редактор (feel-bar testid), нативный слайдер убран",
      "feel-bar-" in html and "feel-slider" not in html)
check("A22 feel: EN-ключ 'Drag right on the bar'", "Drag right on the bar" in html)

# ── B. PWA-билд ───────────────────────────────────────────────────────────
manifest_path = DIST / "manifest.webmanifest"
check("B1 manifest.webmanifest существует", manifest_path.exists())
if manifest_path.exists():
    mf = json.loads(manifest_path.read_text(encoding="utf-8"))
    icons = mf.get("icons", [])
    check("B2 3 иконки в манифесте", len(icons) == 3, f"icons={len(icons)}")
dist_index = (DIST / "index.html").read_text(encoding="utf-8")
check("B3 CSP и в PWA-билде", "default-src 'self'" in dist_index)
check("B4 sw.js существует", (DIST / "sw.js").exists())

# ── C. Рантайм ────────────────────────────────────────────────────────────
from playwright.sync_api import sync_playwright  # noqa: E402

PORT = 8124
server = subprocess.Popen(
    [sys.executable, "-m", "http.server", str(PORT)],
    cwd=str(SINGLE.parent),
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
time.sleep(1.0)

OUT.mkdir(parents=True, exist_ok=True)
page_errors: list[str] = []
console_errors: list[str] = []


def scan_cyrillic(page) -> str:
    """Весь видимый текст + SVG-текст; возвращает фрагменты с кириллицей."""
    parts = [page.evaluate("document.body.innerText")]
    svg_text = page.evaluate("Array.from(document.querySelectorAll('svg text')).map(t => t.textContent).join(' ')")
    parts.append(svg_text or "")
    joined = "\n".join(parts)
    hits = sorted({m.group(0) for m in CYR.finditer(joined)})
    return ", ".join(hits[:12])


try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.goto(f"http://localhost:{PORT}/", wait_until="networkidle")
        page.wait_for_timeout(700)

        check("C1 страница загрузилась", "Tasting Companion" in page.title())
        check("C2 EN — язык по умолчанию", page.evaluate("document.documentElement.lang") == "en")
        check("C3 0 page errors при старте", len(page_errors) == 0, "; ".join(page_errors[:2]))

        # Pro-режим: [aria-label='Tasting mode'] кнопки WSET | Sommelier Pro
        page.locator('[aria-label="Tasting mode"] button').nth(1).click()
        page.wait_for_timeout(300)

        # Пресеты: открыть модалку
        page.locator("button", has_text="Presets").first.click()
        page.wait_for_timeout(300)
        modal_txt = page.evaluate("document.body.innerText")
        check("C4 модалка пресетов EN: 'Brut Champagne'", "Brut Champagne" in modal_txt)
        check("C5 модалка пресетов без кириллицы", not CYR.search(modal_txt), scan_cyrillic(page))

        # Применить первый пресет
        page.get_by_text("Brut Champagne").first.click()
        page.wait_for_timeout(500)
        toast = page.evaluate("document.body.innerText")
        check("C6 тост EN: '…preset is applied'", "preset is applied" in toast and "Brut Champagne" in toast)
        check("C7 тост без кириллицы", not CYR.search(toast), scan_cyrillic(page))

        # Шаг 2 визарда: инпуты country/region/grapes
        page.locator('[aria-label="Passport steps"] button').nth(1).click()
        page.wait_for_timeout(300)
        country = page.locator('input[placeholder="e.g. Italy"]').input_value()
        region = page.locator('input[placeholder="e.g. Piedmont"]').input_value()
        grapes = page.locator('input[placeholder="e.g. Nebbiolo"]').input_value()
        check("C8 country='France'", country == "France", f"got={country!r}")
        check("C9 region='Champagne'", region == "Champagne", f"got={region!r}")
        check("C10 grapes EN", grapes == "Pinot Noir, Chardonnay, Meunier", f"got={grapes!r}")

        # ── v23: потолок 10 снят — добавляем дескрипторы сверх 10 ──
        page.locator("button", has_text="Nose").first.click()
        page.wait_for_timeout(400)
        page.locator('path[aria-label*="Fruit:"]').first.click()
        page.wait_for_timeout(400)
        for fruit_label in ["Lemon", "Grapefruit", "Pear", "Quince", "Apricot"]:
            chip = page.locator('button[aria-pressed="false"]', has_text=fruit_label).first
            if chip.count() > 0:
                chip.click()
                page.wait_for_timeout(150)
        wheel_aria = page.evaluate(
            "document.querySelector('[role=\"group\"][aria-label*=\"aroma wheel\"]').getAttribute('aria-label')"
        )
        check("C10b колесо приняло 11 дескрипторов", wheel_aria is not None and "11 descriptors" in wheel_aria, f"aria={wheel_aria!r}")
        body_now = page.evaluate("document.body.innerText")
        check("C10c вспышка общего лимита не показывается", "no more than 10 active" not in body_now and "Limit:" not in body_now)

        # ── v23: канон Паркера — Outstanding → 96–100, def 98, подсказка ──
        page.locator("button", has_text="Conclusion").first.click()
        page.wait_for_timeout(400)
        page.locator("button", has_text="Outstanding").first.click()
        page.wait_for_timeout(400)
        concl_txt = page.evaluate("document.body.innerText")
        check("C10d Паркер: подсказка 96–100 видна", "Parker 96\u2013100" in concl_txt and "extraordinary" in concl_txt.lower())

        # ── v24: «по ощущениям» — чип → слайдер → дельта на оси Fruit ──
        page.locator("button", has_text="Summary").first.click()
        page.wait_for_timeout(400)
        page.locator('[data-testid="feel-chip-fruit"]').click()
        page.wait_for_timeout(300)
        chip_txt = page.locator('[data-testid="feel-chip-fruit"]').inner_text()
        check("C10e чип включился: 'By feel' + цифра", "By feel" in chip_txt and re.search(r"\d\.\d", chip_txt) is not None, f"chip={chip_txt!r}")
        feel_val = page.locator('[data-testid="feel-value-fruit"]')
        check("C10f значение оси показано", feel_val.count() > 0)

        # v24.1: drag прямо по оригинальному бару до 80% ширины → 8.0
        bar = page.locator('[data-testid="feel-bar-fruit"]')
        box = bar.bounding_box()
        assert box is not None, "бар ощущения не найден"
        x = box["x"] + box["width"] * 0.8
        y = box["y"] + box["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x, y, steps=4)
        page.mouse.up()
        page.wait_for_timeout(300)
        check("C10g drag по бару: feel = 8.0", feel_val.inner_text().strip() == "8.0", f"got={feel_val.inner_text().strip()!r}")
        # Клавиатура на дорожке (role="slider"): → +0.1, ← −0.1
        bar.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(150)
        check("C10g2 стрелка →: feel = 8.1", feel_val.inner_text().strip() == "8.1", f"got={feel_val.inner_text().strip()!r}")
        page.keyboard.press("ArrowLeft")
        page.wait_for_timeout(150)
        check("C10g3 стрелка ←: feel = 8.0", feel_val.inner_text().strip() == "8.0", f"got={feel_val.inner_text().strip()!r}")
        summary_txt = page.evaluate("document.body.innerText")
        check("C10h строка 'calc' видна рядом", "calc" in summary_txt)
        check("C10i дельта 'vs calc' показана", "vs calc" in summary_txt)

        # ── v24: гастрономия — своя пара через явную форму ──
        page.locator("button", has_text="Associations").first.click()
        page.wait_for_timeout(400)
        page.locator('[data-testid="gastro-input"]').fill("Truffle fries")
        page.locator('[data-testid="gastro-add"]').click()
        page.wait_for_timeout(300)
        assoc_txt = page.evaluate("document.body.innerText")
        check("C10j своя пара добавлена (кнопка, не только Enter)", "Truffle fries" in assoc_txt)

        # Все 7 вкладок в EN — кириллицы нет
        tabs = ["Passport", "Appearance", "Nose", "Palate", "Conclusion", "Associations", "Summary"]
        cyr_tabs: list[str] = []
        for t_ in tabs:
            page.locator("button", has_text=t_).first.click()
            page.wait_for_timeout(250)
            hits = scan_cyrillic(page)
            if hits:
                cyr_tabs.append(f"{t_}: {hits}")
        check("C11 EN: 7 вкладок без кириллицы", len(cyr_tabs) == 0, " | ".join(cyr_tabs))

        # ── v24: персистентность после перезагрузки (IndexedDB draft) ──
        page.wait_for_timeout(1200)
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(700)
        page.locator('[aria-label="Tasting mode"] button').nth(1).click()
        page.wait_for_timeout(300)
        page.locator("button", has_text="Summary").first.click()
        page.wait_for_timeout(400)
        feel_after = page.locator('[data-testid="feel-value-fruit"]')
        check("C10k feel пережил перезагрузку = 8.0", feel_after.count() > 0 and feel_after.inner_text().strip() == "8.0",
              f"got={feel_after.inner_text().strip() if feel_after.count() > 0 else 'нет'!r}")
        page.locator("button", has_text="Associations").first.click()
        page.wait_for_timeout(400)
        assoc_after = page.evaluate("document.body.innerText")
        check("C10l своя пара пережила перезагрузку", "Truffle fries" in assoc_after)

        # Экспорт: standalone HTML с CSP + следы v24
        page.locator('[aria-label="Export"]').click()
        page.wait_for_timeout(400)
        page.locator("button", has_text="Standalone HTML").first.click()
        page.wait_for_timeout(300)
        with page.expect_download() as dl:
            page.locator("button", has_text="Download the HTML report").first.click()
        download = dl.value
        exp_path = OUT / download.suggested_filename
        download.save_as(str(exp_path))
        exp_html = exp_path.read_text(encoding="utf-8")
        check("C13 экспорт скачан (.html)", exp_path.suffix == ".html")
        check("C14 экспорт: CSP default-src 'none'", "default-src 'none'" in exp_html)
        check("C15 экспорт: referrer no-referrer", 'content="no-referrer"' in exp_html)
        check("C16 экспорт: нет <script", "<script" not in exp_html)
        check("C17 экспорт EN без кириллицы", not CYR.search(exp_html))
        check("C21 экспорт: обе цифры (calc) в осях", "(calc " in exp_html, "нет пары feel+calc")
        check("C22 экспорт: своя гастропара попала", "Truffle fries" in exp_html)

        page.keyboard.press("Escape")
        page.wait_for_timeout(350)

        # ── v24: глобальный сброс ощущений ──
        page.locator("button", has_text="Summary").first.click()
        page.wait_for_timeout(300)
        page.locator('[data-testid="feel-reset-all"]').click()
        page.wait_for_timeout(300)
        chip_after = page.locator('[data-testid="feel-chip-fruit"]').inner_text()
        check("C23 сброс всех ощущений работает", "By feel" in chip_after and re.search(r"\d\.\d", chip_after) is None, f"chip={chip_after!r}")

        # Погреб (модалка) в EN
        page.locator('[aria-label="Cellar"]').click()
        page.wait_for_timeout(400)
        hits = scan_cyrillic(page)
        check("C12 погреб EN без кириллицы", not hits, hits)
        page.keyboard.press("Escape")
        page.wait_for_timeout(350)

        # RU-санити
        page.locator('[aria-label="Interface language"] button', has_text="RU").click()
        page.wait_for_timeout(400)
        page.locator("button", has_text="Паспорт").first.click()
        page.wait_for_timeout(400)
        ru_txt = page.evaluate("document.body.innerText")
        check("C18 RU-режим жив ('Паспорт вина')", "Паспорт вина" in ru_txt)
        page.locator("button", has_text="Сводка").first.click()
        page.wait_for_timeout(400)
        ru_summary = page.evaluate("document.body.innerText")
        check("C24 RU: чип «По ощущениям» на месте", "По ощущениям" in ru_summary)

        check("C19 0 page errors за сессию", len(page_errors) == 0, "; ".join(page_errors[:3]))
        check("C20 0 console errors за сессию", len(console_errors) == 0, "; ".join(console_errors[:3]))

        browser.close()
finally:
    server.terminate()

failed = [n for n, ok, _ in results if not ok]
print("=" * 60)
print(f"ИТОГО: {len(results) - len(failed)}/{len(results)} OK")
if failed:
    print("ПРОВАЛЫ:", failed)
    sys.exit(1)
print("ALL OK")
