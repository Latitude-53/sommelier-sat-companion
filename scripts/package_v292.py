#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""package_v292.py — сборка релизных артефактов v29.2 в download/ (схема «пуша» v28+).

Я НЕ трогаю git: собирается зипка-зеркало рабочего дерева, пользователь
распаковывает её поверх своего клона (`unzip -o ... -d .`) и пушит сам.

  1) download/WSET3-Сомелье-Компаньон-v29.2.html    ← dist-single/index.html
  2) download/ФИНАЛ-v29.2/index.html                ← dist-single/index.html
     download/ФИНАЛ-v29.2/sommelier-sat-companion-pwa.zip ← содержимое dist/
  3) docs/index.html                                ← свежий single (Pages раздаёт /docs)
  4) download/sommelier-sat-companion-repo-v29.2-push.zip ← зеркало рабочего дерева
     EXCLUDE_DIRS  = {.git, node_modules, dist, dist-single, shots, agent-ctx, scripts/_out}
     EXCLUDE_FILES = {worklog.md}
     Самопроверка namelist: docs/index.html на месте и байт-в-байт равен билду;
     новый модуль v29.2 src/lib/photoLayout.ts в зипке; PRINT_VERSION = v29.2 в билде.
"""
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DL = ROOT.parent / "download"
FINAL = DL / "ФИНАЛ-v29.2"
PUSH_ZIP = DL / "sommelier-sat-companion-repo-v29.2-push.zip"

EXCLUDE_DIRS = {".git", "node_modules", "dist", "dist-single", "shots", "agent-ctx", "_out"}
EXCLUDE_FILES = {"worklog.md"}

single = ROOT / "dist-single" / "index.html"
assert single.exists() and single.stat().st_size > 1_000_000, "dist-single/index.html не собран"
built = single.read_bytes()
assert b"v29.2" in built, "в билде нет маркера v29.2 — пересобери после bump PRINT_VERSION"
assert b"p-jfr" in built and b"p-heroFr" in built, "в билде нет классов умных строк"

DL.mkdir(parents=True, exist_ok=True)
FINAL.mkdir(parents=True, exist_ok=True)
(DL / "WSET3-Сомелье-Компаньон-v29.2.html").write_bytes(built)
(FINAL / "index.html").write_bytes(built)

# PWA-зип: содержимое dist/ в корень зипа
pwa_zip = FINAL / "sommelier-sat-companion-pwa.zip"
dist = ROOT / "dist"
with zipfile.ZipFile(pwa_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for p in sorted(dist.rglob("*")):
        if p.is_file():
            zf.write(p, p.relative_to(dist).as_posix())

# Свежий docs/index.html в рабочем дереве (едет в зипку как есть)
(RT := ROOT / "docs").mkdir(exist_ok=True)
(ROOT / "docs" / "index.html").write_bytes(built)

# Зипка-зеркало рабочего дерева
with zipfile.ZipFile(PUSH_ZIP, "w", zipfile.ZIP_DEFLATED) as zf:
    for p in sorted(ROOT.rglob("*")):
        if p.is_file():
            rel = p.relative_to(ROOT)
            parts = set(rel.parts)
            if parts & EXCLUDE_DIRS:
                continue
            if rel.name in EXCLUDE_FILES:
                continue
            zf.write(p, rel.as_posix())

# Самопроверка
names = zipfile.ZipFile(PUSH_ZIP).namelist()
assert "docs/index.html" in names, "нет docs/index.html в зипке"
assert zipfile.ZipFile(PUSH_ZIP).read("docs/index.html") == built, "docs/index.html != билд"
assert not any(n.startswith((".git/", "node_modules/")) or "/dist/" in f"/{n}" for n in names), "мусор в зипке"
assert not any(n == "worklog.md" for n in names), "worklog.md попал в зипку"
assert "src/lib/photoLayout.ts" in names, "нет нового модуля v29.2 в зипке"
assert "src/lib/colorName.ts" in names and "src/lib/usePhotoPalette.ts" in names, "потеряны модули v29/v29.1"
src_sheet = zipfile.ZipFile(PUSH_ZIP).read("src/components/export/PrintableTastingSheet.tsx").decode("utf-8")
assert "layoutAlbum" in src_sheet and "heroFrame" in src_sheet, "PrintableTastingSheet не v29.2"
src_sa = zipfile.ZipFile(PUSH_ZIP).read("src/components/export/buildStandaloneHtml.ts").decode("utf-8")
assert "p-jrow" in src_sa and "p-album2" not in src_sa, "buildStandaloneHtml не v29.2"

print(f"single: {len(built)} B")
print(f"pwa zip: {pwa_zip.stat().st_size} B")
print(f"push zip: {PUSH_ZIP.stat().st_size} B, files={len(names)}")
print("docs/index.html: OK (байт-в-байт)")
print("v29.2-маркеры в билде и зипке: OK")
