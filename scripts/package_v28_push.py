#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""package_v28_push.py — зипка для РУЧНОГО пуша пользователем.

Отличие от package_v28.py: repo-зип строится из РАБОЧЕГО ДЕРЕВА (а не из
git archive + оверлей), т.е. это точное зеркало репо «как есть», готовое
к распаковке поверх клона:  unzip -o repo.zip -d .  →  git add -A → push.

  - исключаем то же, что .gitignore (node_modules, dist, dist-single,
    shots, worklog.md, *.log и мусор) + .git;
  - docs/index.html обновляем свежим single-билдом — это и есть
    GitHub Pages (репо раздаёт Pages из /docs, там сейчас v24.1);
  - попутно освежаем download/WSET3-…-v28.html и download/ФИНАЛ-v28/.
"""
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DL = ROOT.parent / "download"
FINAL = DL / "ФИНАЛ-v28"

single = ROOT / "dist-single" / "index.html"
assert single.exists() and single.stat().st_size > 1_000_000, "dist-single/index.html не собран"
single_bytes = single.read_bytes()

# 1) Свежий билд → канонические артефакты download/
(DL / "WSET3-Сомелье-Компаньон-v28.html").write_bytes(single_bytes)
FINAL.mkdir(parents=True, exist_ok=True)
(FINAL / "index.html").write_bytes(single_bytes)

# 2) Свежий билд → docs/index.html (GitHub Pages)
docs_index = ROOT / "docs" / "index.html"
docs_index.write_bytes(single_bytes)

# 3) Зипка-зеркало рабочего дерева
EXCLUDE_DIRS = {".git", "node_modules", "dist", "dist-single", "shots",
                "agent-ctx", "scripts/_out"}
EXCLUDE_FILES = {"worklog.md"}
EXCLUDE_SUFFIX = (".log", ".png.tmp")

now = time.localtime()[:6]
zip_path = DL / "sommelier-sat-companion-repo-v28-push.zip"
count = 0
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
    for p in sorted(ROOT.rglob("*")):
        rel = p.relative_to(ROOT)
        parts = rel.parts
        if p.is_dir():
            if parts and (parts[0] in EXCLUDE_DIRS or "/".join(parts[:2]) in EXCLUDE_DIRS):
                # целиком пропускаем исключённые деревья: обходимchildren не пойдёт,
                # rglob и так вернёт их — фильтруем на уровне файлов ниже
                pass
            continue
        if any(part in EXCLUDE_DIRS for part in parts[:-1]):
            continue
        if any("/".join(parts[:i + 1]) in EXCLUDE_DIRS for i in range(len(parts) - 1)):
            continue
        if rel.as_posix() in EXCLUDE_FILES or rel.name.startswith(".DS_Store") \
           or rel.name == "Thumbs.db" or rel.name.endswith(EXCLUDE_SUFFIX):
            continue
        data = p.read_bytes()
        # docs/index.html из свежего билда (на случай гонки с шагом 2 — уже записан)
        if rel.as_posix() == "docs/index.html":
            data = single_bytes
        zi = zipfile.ZipInfo(rel.as_posix(), date_time=now)
        zi.external_attr = 0o644 << 16
        zf.writestr(zi, data)
        count += 1
with zipfile.ZipFile(zip_path, "a") as zf:
    zf.comment = b"v28 push-overlay: working tree mirror + fresh docs/index.html (Pages from /docs)"

# 4) Самопроверка зипки
names = zipfile.ZipFile(zip_path).namelist()
assert "docs/index.html" in names, "нет docs/index.html!"
assert ".gitignore" in names, "нет .gitignore!"
assert not any(n.startswith("node_modules/") for n in names), "просочился node_modules!"
assert not any(n.startswith("shots/") for n in names), "просочился shots/!"
assert not any(n.startswith("dist/") for n in names), "просочился dist/!"
docs_size = zipfile.ZipFile(zip_path).getinfo("docs/index.html").file_size
assert docs_size == len(single_bytes), f"docs/index.html в зипке несвежий: {docs_size}"

print(f"single build: {len(single_bytes)} B")
print(f"repo zip: {zip_path.stat().st_size} B, files={count}, docs/index.html={docs_size} B")
top = sorted({n.split('/')[0] for n in names})
print("top-level:", ", ".join(top))
