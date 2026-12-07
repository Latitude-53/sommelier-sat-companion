#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""shoot_v28.py — приёмка v28: «Цвет из фото бокала» (палитра вина только из
слота «Бокал», загрузка прямо в карточке «Глаз») и «Акцентные цвета картины»
(статистика пикселей мудборда в «Ассоциациях», тап копирует HEX).
Проверки: пустые состояния, загрузка → свотчи, тап → ядро, копирование HEX,
слотовая замена фото (вторая загрузка не плодит дубли), EN, @390 без скролла."""
import subprocess
import sys
import time
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SINGLE = ROOT / "dist-single" / "index.html"
OUT = ROOT / "scripts" / "_out"
OUT.mkdir(parents=True, exist_ok=True)

# Тест-снимки: бокал — янтарное вино ~70% кадра + контрастные детали (зелень,
# тень, блик), чтобы дедупликатор оттенков оставил 4+ различных свотча.
glass_img = Image.new("RGB", (900, 700), "#dcd8ce")
d = ImageDraw.Draw(glass_img)
d.ellipse((60, 20, 840, 680), fill="#b57a24", outline="#9c681e", width=10)
d.ellipse((150, 90, 750, 640), fill="#c88a2e")
d.ellipse((240, 160, 660, 570), fill="#d49738")
d.ellipse((330, 230, 570, 500), fill="#e0a94e")
d.rectangle((0, 620, 900, 700), fill="#4a6a3a")   # виноградная зелень на столе
d.polygon([(700, 0), (900, 0), (900, 200)], fill="#2c2620")  # тень угла
d.ellipse((180, 120, 260, 300), fill="#f2ede2")   # блик на стекле
glass_path = OUT / "v28_glass.jpg"
glass_img.save(glass_path, quality=88)

mood_img = Image.new("RGB", (900, 600), "#2a3550")
d = ImageDraw.Draw(mood_img)
d.rectangle((0, 300, 900, 380), fill="#e2703a")
d.rectangle((0, 380, 900, 460), fill="#c8543a")
d.rectangle((0, 460, 900, 560), fill="#8a3a4a")
d.ellipse((330, 210, 570, 380), fill="#f2b03c")
mood_path = OUT / "v28_moodboard.jpg"
mood_img.save(mood_path, quality=88)

PORT = 8133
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
        context = browser.new_context(viewport={"width": 1280, "height": 1500},
                                      permissions=["clipboard-read", "clipboard-write"])
        page = context.new_page()
        page.goto(f"http://localhost:{PORT}/", wait_until="networkidle")
        page.wait_for_timeout(700)

        page.locator('[aria-label="Interface language"] [role="radio"]', has_text="ru").click()
        page.wait_for_timeout(300)
        page.locator('[aria-label="Режим дегустации"] button').nth(1).click()
        page.wait_for_timeout(300)
        page.locator("button", has_text="Пресеты").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        page.get_by_text("Брют Шампань").first.click()
        page.wait_for_timeout(700)
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # ── ГЛАЗ: карточка «Цвет из фото бокала», пустое состояние ────────
        page.locator("button", has_text="Глаз").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        pal = page.get_by_text("Цвет из фото бокала").first.locator(
            "xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
        pal.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT / "v28_eye_empty.png"))
        check("empty state hint", pal.locator("text=Палитра вина соберётся только из снимка бокала").first.is_visible())
        check("single upload zone (только бокал)", pal.locator("input[type='file']").count() == 1)
        # этикетка/мудборд больше не подмешиваются: чипов-ролей нет
        check("no role chips", pal.locator("button", has_text="Этикетка").count() == 0)

        # Загрузка бокала ПРЯМО в карточке
        pal.locator("input[type='file']").set_input_files(str(glass_path))
        page.wait_for_timeout(1200)
        swatches = pal.locator("button[title^='#']")
        check("glass palette rendered", swatches.count() >= 3, f"swatches={swatches.count()}")
        page.screenshot(path=str(OUT / "v28_eye_palette.png"))

        first_hex = (swatches.first.get_attribute("title") or "").split(" ")[0]
        check("swatch title has hex", first_hex.startswith("#"), first_hex)

        # Тап по первому свотчу → ядро = HEX снимка
        swatches.first.click()
        page.wait_for_timeout(400)
        applied = page.locator("span.tnum", has_text=first_hex.upper())
        check("core hex updated from photo", applied.count() >= 1, first_hex.upper())

        # Слотовая замена: повторная загрузка не плодит дубли роли glass
        glass2 = OUT / "v28_glass2.jpg"
        Image.new("RGB", (800, 600), "#20242c").save(glass2, quality=85)
        pal.locator("input[type='file']").set_input_files(str(glass2))
        page.wait_for_timeout(1200)
        state = page.evaluate("JSON.parse(localStorage.getItem('sat-draft') || 'null')")
        # роль glass в сторе одна (проверяем через DOM: одна зона-источник)
        check("no duplicate glass in UI", pal.locator("img").count() == 1, f"imgs={pal.locator('img').count()}")

        # ── АССОЦИАЦИИ: «Акцентные цвета картины» ─────────────────────────
        page.locator("button", has_text="Ассоциации").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        mp = page.get_by_text("Акцентные цвета картины").first.locator(
            "xpath=ancestor::div[contains(@class,'rounded-xl')][1]")
        mp.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        check("mood palette empty state", mp.locator("text=статистика пикселей кадра соберёт акцентные цвета").first.is_visible())

        # input в PhotoDrop — сиблинг dashed-зоны, ищем в корне компонента
        mood_zone = page.locator("button", has_text="Ассоциативное фото").locator(
            "xpath=ancestor::div[contains(@class,'flex flex-col gap-1.5')][1]")
        mood_zone.locator("input[type='file']").set_input_files(str(mood_path))
        page.wait_for_timeout(1200)
        msw = mp.locator("button[title^='#']")
        check("moodboard accent swatches", msw.count() >= 4, f"swatches={msw.count()}")
        page.screenshot(path=str(OUT / "v28_media_palette.png"))

        # Тап по свотчу → «HEX скопирован»
        msw.first.click()
        page.wait_for_timeout(300)
        copied = mp.locator("text=HEX скопирован")
        check("copy feedback", copied.first.is_visible())

        # Свотчи внутри карточки (не вылезают)
        bad = 0
        for i in range(msw.count()):
            ok, _ = bbox_eq(mp, msw.nth(i))
            if not ok:
                bad += 1
        check(f"all {msw.count()} accent swatches inside card", bad == 0, f"outside={bad}")

        # ── EN-локализация ────────────────────────────────────────────────
        page.keyboard.press("Escape")
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(400)
        page.locator('[aria-label="Язык интерфейса"] [role="radio"]', has_text="en").click()
        page.wait_for_timeout(300)
        page.locator("button", has_text="Appearance").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        en_pal = page.get_by_text("Colour from the glass shot").first
        check("EN glass-palette title", en_pal.is_visible())

        # ── Узкий экран 390px ─────────────────────────────────────────────
        page.locator('[aria-label="Interface language"] [role="radio"]', has_text="ru").click()
        page.wait_for_timeout(300)
        page.set_viewport_size({"width": 390, "height": 900})
        page.wait_for_timeout(400)
        page.locator("button", has_text="Глаз").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        page.get_by_text("Цвет из фото бокала").first.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT / "v28_eye_narrow.png"))
        sw = page.evaluate("document.scrollingElement.scrollWidth")
        check("no horizontal scroll @390 eye", sw <= 390, f"scrollWidth={sw}")

        page.locator("button", has_text="Ассоциации").locator("visible=true").first.click()
        page.wait_for_timeout(400)
        sw = page.evaluate("document.scrollingElement.scrollWidth")
        check("no horizontal scroll @390 media", sw <= 390, f"scrollWidth={sw}")

        browser.close()
finally:
    server.terminate()

print("\n== RESULT ==")
if FAIL:
    print("FAILED:", *FAIL, sep="\n  - ")
    sys.exit(1)
print("ALL PASS")
