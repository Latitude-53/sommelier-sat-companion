#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""shoot_v26.py — визуальная приёмка v26: полоса цвета + палитра из фото (без
пустого кармана справа), перляж 2+1 (чипы не режутся), осциллограф послевкусия
(шапка/шкала внутри рамки + сноска). Программные проверки: чипы и шапка scope
в границах карточки, палитра дотягивается до низа полосы."""
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SINGLE = ROOT / "dist-single" / "index.html"
OUT = ROOT / "scripts" / "_out"
OUT.mkdir(parents=True, exist_ok=True)

PORT = 8131
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=str(SINGLE.parent),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.0)

from playwright.sync_api import sync_playwright  # noqa: E402

FAIL: list[str] = []

def vis(text: str):
    """Первая ВИДИМАЯ кнопка с текстом (табы рендерятся в двух вариантах)."""
    return page_loc(text)

def page_loc(text: str):
    from playwright.sync_api import sync_playwright as _sp  # noqa: F401
    raise NotImplementedError

def check(name: str, ok: bool, detail: str = "") -> None:
    print(("PASS  " if ok else "FAIL  ") + name + (f"  [{detail}]" if detail else ""))
    if not ok:
        FAIL.append(name)

def bbox_eq(outer, inner, pad=1.0):
    o, i = outer.bounding_box(), inner.bounding_box()
    if not o or not i:
        return False, "no box"
    ok = (i["x"] >= o["x"] - pad and i["y"] >= o["y"] - pad
          and i["x"] + i["width"] <= o["x"] + o["width"] + pad
          and i["y"] + i["height"] <= o["y"] + o["height"] + pad)
    return ok, f"outer={o} inner={i}"

try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 1500})
        page.goto(f"http://localhost:{PORT}/", wait_until="networkidle")
        page.wait_for_timeout(700)

        # RU + Сомелье Pro
        page.locator('[aria-label="Interface language"] [role="radio"]', has_text="ru").click()
        page.wait_for_timeout(300)
        page.locator('[aria-label="Режим дегустации"] button').nth(1).click()
        page.wait_for_timeout(300)

        # Пресет «Брют Шампань» (игристое, перляж, цвет)
        page.locator("button", has_text="Пресеты").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        page.get_by_text("Брют Шампань").first.click()
        page.wait_for_timeout(700)
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # ── ГЛАЗ ──────────────────────────────────────────────────────────
        page.locator("button", has_text="Глаз").locator("visible=true").first.click()
        page.wait_for_timeout(500)

        band_card = page.locator("div", has_text="Полоса цвета").filter(has=page.locator("svg")).last
        palette_panel = page.locator('div[class*="border-dashed"]', has_text="Палитра из фото")
        band_card.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "v26_eye_desktop.png"))

        # Палитра-заглушка дотягивается до низа полосы (нет пустого кармана)
        pb, bb = palette_panel.bounding_box(), band_card.bounding_box()
        if pb and bb:
            check("palette stretches to band bottom", pb["y"] + pb["height"] >= bb["y"] + bb["height"] - 2,
                  f"palette_bottom={pb['y']+pb['height']:.0f} band_bottom={bb['y']+bb['height']:.0f}")
        else:
            check("band/palette visible", False)

        # ── Перляж: reproduced overflow state (Энергичный + Агрессивный) ──
        perlage_card = page.locator("h3", has_text="Перляж и мусс").locator(
            "xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
        perlage_card.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        chip_energy = page.locator("button", has_text="Энергичный").locator("visible=true").first
        chip_aggr = page.locator("button", has_text="Агрессивный").locator("visible=true").first
        chip_energy.click()
        page.wait_for_timeout(150)
        chip_aggr.click()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "v26_perlage.png"))
        ok1, d1 = bbox_eq(perlage_card, chip_energy)
        ok2, d2 = bbox_eq(perlage_card, chip_aggr)
        check("chip Энергичный inside card", ok1, d1)
        check("chip Агрессивный inside card", ok2, d2)
        # все чипы перляжа в карточке
        chips = perlage_card.locator("button")
        bad = 0
        for i in range(chips.count()):
            ok, _ = bbox_eq(perlage_card, chips.nth(i))
            if not ok:
                bad += 1
        check(f"all {chips.count()} perlage chips inside", bad == 0, f"outside={bad}")

        # ── РОТ: осциллограф ──────────────────────────────────────────────
        page.locator("button", has_text="Рот").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        page.locator("button", has_text="Долгое").locator("visible=true").first.click()          # длина 22 с
        page.wait_for_timeout(150)
        page.locator("button", has_text="Минеральный").locator("visible=true").first.click()     # акцент
        page.wait_for_timeout(150)
        page.locator("button", has_text="Высокая").locator("visible=true").first.click()         # интенсивность вкуса
        page.wait_for_timeout(300)
        scope_card = page.locator("div", has_text="Хвост").filter(
            has=page.locator("svg")).last
        scope_card.scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "v26_scope.png"))
        header_tail = scope_card.locator("span", has_text="Хвост").first
        ok, d = bbox_eq(scope_card, header_tail)
        check("scope header inside card", ok, d)
        footnote = scope_card.locator("text=Модель впечатления").first
        check("scope footnote present", footnote.count() > 0 or footnote.is_visible())
        scan_line = scope_card.locator("text=остаток").first
        ok, d = bbox_eq(scope_card, scan_line)
        check("scan readout inside card", ok, d)

        # ── Узкий экран 390px ─────────────────────────────────────────────
        page.set_viewport_size({"width": 390, "height": 900})
        page.wait_for_timeout(400)
        page.locator("button", has_text="Глаз").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        page.locator("button", has_text="Энергичный").locator("visible=true").first.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT / "v26_eye_narrow.png"))
        sw = page.evaluate("document.scrollingElement.scrollWidth")
        check("no horizontal scroll @390 eye", sw <= 390, f"scrollWidth={sw}")

        page.locator("button", has_text="Рот").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        scope_card.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "v26_scope_narrow.png"))
        sw = page.evaluate("document.scrollingElement.scrollWidth")
        check("no horizontal scroll @390 palate", sw <= 390, f"scrollWidth={sw}")

        browser.close()
finally:
    server.terminate()

print("\n== RESULT ==")
if FAIL:
    print("FAILED:", *FAIL, sep="\n  - ")
    sys.exit(1)
print("ALL PASS")
