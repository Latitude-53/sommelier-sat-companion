#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""shoot_v27.py — визуальная приёмка v27: «Цвет: диск и срез» (кружок вернулся
в карточку полосы, общий HEX-визир на обеих поверхностях), data-noswipe на
пробующих поверхностях (диск/полоса/осциллограф/дуга), EN-локализация.
Программные проверки: радиальная проба диска (центр=ядро 100%, край=кайма 0%),
профильная проба полосы, сноска, отсутствие горизонтального скролла @390."""
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SINGLE = ROOT / "dist-single" / "index.html"
OUT = ROOT / "scripts" / "_out"
OUT.mkdir(parents=True, exist_ok=True)

PORT = 8132
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=str(SINGLE.parent),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.0)

from playwright.sync_api import sync_playwright  # noqa: E402

FAIL: list[str] = []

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

        # Пресет «Брют Шампань» (игристое: перляж + выбранные цвета)
        page.locator("button", has_text="Пресеты").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        page.get_by_text("Брют Шампань").first.click()
        page.wait_for_timeout(700)
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # ── ГЛАЗ: карточка «Цвет: диск и срез» ────────────────────────────
        page.locator("button", has_text="Глаз").locator("visible=true").first.click()
        page.wait_for_timeout(500)

        card = page.get_by_text("Цвет: диск и срез").first.locator(
            "xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
        card.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "v27_eye_desktop.png"))

        # диск присутствует и с подписью «вид сверху»
        disk_zone = card.locator("[data-noswipe]").nth(0)
        band_zone = card.locator("[data-noswipe]").nth(1)
        check("two noswipe probe zones (disk+band)", card.locator("[data-noswipe]").count() == 2)
        disk_svg = disk_zone.locator("svg")
        check("disk svg rendered", disk_svg.count() == 1)
        check("disk caption «вид сверху»", card.locator("text=вид сверху").first.is_visible())
        check("band caption «срез в профиль»", card.locator("text=срез в профиль").first.is_visible())
        check("footnote «модель смешения»", card.locator("text=модель смешения").first.is_visible())

        readout = card.locator("span.tnum", has_text="≈").first

        # РАДИАЛЬНАЯ ПРОБА ДИСКА: центр → ядро 100%, край → кайма 0%
        db = disk_zone.bounding_box()
        page.mouse.move(db["x"] + db["width"] / 2, db["y"] + db["height"] / 2)
        page.wait_for_timeout(200)
        txt = readout.inner_text()
        check("disk centre probe = core 100%", "100%" in txt, txt)
        page.screenshot(path=str(OUT / "v27_disk_hover.png"))

        page.mouse.move(db["x"] + db["width"] - 3, db["y"] + db["height"] / 2)
        page.wait_for_timeout(200)
        txt = readout.inner_text()
        check("disk edge probe = rim 0%", "0%" in txt, txt)

        # ПРОФИЛЬНАЯ ПРОБА ПОЛОСЫ: центр → 100%, левый край → 0%
        bb = band_zone.bounding_box()
        page.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
        page.wait_for_timeout(200)
        txt = readout.inner_text()
        check("band centre probe = 100%", "100%" in txt, txt)

        page.mouse.move(bb["x"] + 3, bb["y"] + bb["height"] / 2)
        page.wait_for_timeout(200)
        txt = readout.inner_text()
        check("band left edge probe = 0%", "0%" in txt, txt)
        page.screenshot(path=str(OUT / "v27_band_hover.png"))

        # Маркер визира на полосе не вылезает за карточку
        marker = card.locator("span[aria-hidden]").filter(
            has=page.locator("span[style*='box-shadow']")).first
        if marker.count():
            ok, d = bbox_eq(card, marker)
            check("band marker inside card", ok, d)

        # ── data-noswipe на осциллографе и дуге ───────────────────────────
        page.locator("button", has_text="Рот").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        scope_zone = page.locator("[data-noswipe]").filter(
            has=page.locator("svg[aria-label*='осциллограф' i], svg[aria-label*='Осциллограф']"))
        # осциллограф ищем по его контейнеру-карточке
        scope_card = page.locator("div", has_text="Хвост").filter(has=page.locator("svg")).last
        check("scope probe zone has noswipe", scope_card.locator("[data-noswipe]").count() == 1)

        # ── EN-локализация ────────────────────────────────────────────────
        page.keyboard.press("Escape")
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(500)
        # aria-label переключателя локализуется: RU → «Язык интерфейса», EN → «Interface language»
        page.locator('[aria-label="Язык интерфейса"] [role="radio"]', has_text="en").click()
        page.wait_for_timeout(300)
        page.locator("button", has_text="Appearance").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        en_card = page.get_by_text("Colour: disc & cross-section").first.locator(
            "xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
        en_card.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "v27_eye_en.png"))
        check("EN title", en_card.is_visible())
        check("EN captions", en_card.locator("text=top view").first.is_visible()
              and en_card.locator("text=cross-section").first.is_visible())
        check("EN footnote", en_card.locator("text=blending model").first.is_visible())

        # ── Узкий экран 390px ─────────────────────────────────────────────
        page.locator('[aria-label="Interface language"] [role="radio"]', has_text="ru").click()
        page.wait_for_timeout(300)
        page.set_viewport_size({"width": 390, "height": 900})
        page.wait_for_timeout(400)
        page.locator("button", has_text="Глаз").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        card_narrow = page.get_by_text("Цвет: диск и срез").first.locator(
            "xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
        card_narrow.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT / "v27_eye_narrow.png"))
        sw = page.evaluate("document.scrollingElement.scrollWidth")
        check("no horizontal scroll @390 eye", sw <= 390, f"scrollWidth={sw}")
        # карточка целиком на экране
        ok, d = bbox_eq(card_narrow.locator("xpath=.."), card_narrow)
        check("band card inside section @390", ok, d)

        browser.close()
finally:
    server.terminate()

print("\n== RESULT ==")
if FAIL:
    print("FAILED:", *FAIL, sep="\n  - ")
    sys.exit(1)
print("ALL PASS")
