#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""shoot_v24.py — скриншоты визуальной приёмки v24 (RU): чипы «по ощущениям» + гастро-форма."""
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SINGLE = ROOT / "dist-single" / "index.html"
OUT = ROOT / "scripts" / "_out"
OUT.mkdir(parents=True, exist_ok=True)

PORT = 8125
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

        # Нос: накидать фруктовых дескрипторов, чтобы ось Фруктовость ожила
        page.locator("button", has_text="Nose").first.click()
        page.wait_for_timeout(400)
        page.locator('path[aria-label*="Fruit:"]').first.click()
        page.wait_for_timeout(300)
        for fruit_label in ["Lemon", "Grapefruit", "Pear", "Quince"]:
            chip = page.locator('button[aria-pressed="false"]', has_text=fruit_label).first
            if chip.count() > 0:
                chip.click()
                page.wait_for_timeout(120)

        # Сводка: чипы «по ощущениям» на Fruit/Minerality, слайдеры
        page.locator("button", has_text="Summary").first.click()
        page.wait_for_timeout(500)
        for key, val in [("fruit", "8.0"), ("minerality", "2.0")]:
            page.locator(f'[data-testid="feel-chip-{key}"]').click()
            page.wait_for_timeout(200)
            page.evaluate(
                """([key, val]) => {
                  const el = document.querySelector(`[data-testid="feel-slider-${key}"]`);
                  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                  setter.call(el, val);
                  el.dispatchEvent(new Event('input', { bubbles: true }));
                }""",
                [key, val],
            )
            page.wait_for_timeout(200)

        # Теперь RU — экран должен остаться корректным с чужим языком
        page.locator('[aria-label="Interface language"] button', has_text="RU").click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "v24-summary-feel-ru.png"), full_page=False)

        # Ассоциации: своя пара через форму
        page.locator("button", has_text="Ассоциации").first.click()
        page.wait_for_timeout(400)
        page.locator('[data-testid="gastro-input"]').fill("Каре ягнёнка в травах")
        page.locator('[data-testid="gastro-add"]').click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "v24-gastro-ru.png"), full_page=False)
        browser.close()
finally:
    server.terminate()
print("shots done")
