#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""shoot_v241.py — скриншот визуальной приёмки v24.1: бар-редактор «по ощущениям»
прямо на оригинальной шкале (RU). Золотая метка + риска расчёта + дельта."""
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SINGLE = ROOT / "dist-single" / "index.html"
OUT = ROOT / "scripts" / "_out"
OUT.mkdir(parents=True, exist_ok=True)

PORT = 8126
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=str(SINGLE.parent),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.0)

from playwright.sync_api import sync_playwright  # noqa: E402

try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 1400})
        page.goto(f"http://localhost:{PORT}/", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.locator('[aria-label="Tasting mode"] button').nth(1).click()
        page.wait_for_timeout(300)
        page.locator("button", has_text="Presets").first.click()
        page.wait_for_timeout(300)
        page.get_by_text("Brut Champagne").first.click()
        page.wait_for_timeout(600)

        page.locator("button", has_text="Summary").first.click()
        page.wait_for_timeout(500)

        # Открыть режим редактирования на оси Фруктовость и перетащить метку
        page.locator('[data-testid="feel-chip-fruit"]').click()
        page.wait_for_timeout(300)
        bar = page.locator('[data-testid="feel-bar-fruit"]')
        box = bar.bounding_box()
        x = box["x"] + box["width"] * 0.72
        y = box["y"] + box["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x, y, steps=4)
        page.mouse.up()
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "v241_bar_editor.png"), clip={"x": 300, "y": 0, "width": 980, "height": 900})

        browser.close()
        print("saved", OUT / "v241_bar_editor.png")
finally:
    server.terminate()
