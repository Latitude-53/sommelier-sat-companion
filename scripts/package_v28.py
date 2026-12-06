#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""package_v28.py — сборка релизных артефактов v28 в download/.

  1) download/WSET3-Сомелье-Компаньон-v28.html      ← dist-single/index.html
  2) download/ФИНАЛ-v28/index.html                  ← dist-single/index.html
     download/ФИНАЛ-v28/sommelier-sat-companion-pwa.zip ← содержимое dist/
  3) download/sommelier-sat-companion-repo-v28.zip  ← рабочее дерево (с v28-фичами),
     без node_modules/dist; в комментарии зипа — хэш последнего коммита.
"""
import io
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DL = ROOT.parent / "download"
FINAL = DL / "ФИНАЛ-v28"

single = ROOT / "dist-single" / "index.html"
assert single.exists() and single.stat().st_size > 1_000_000, "dist-single/index.html не собран"

DL.mkdir(parents=True, exist_ok=True)
FINAL.mkdir(parents=True, exist_ok=True)
(DL / "WSET3-Сомелье-Компаньон-v28.html").write_bytes(single.read_bytes())
(FINAL / "index.html").write_bytes(single.read_bytes())

# PWA-зип: содержимое dist/ в корень зипа
pwa_zip = FINAL / "sommelier-sat-companion-pwa.zip"
dist = ROOT / "dist"
with zipfile.ZipFile(pwa_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for p in sorted(dist.rglob("*")):
        if p.is_file():
            zf.write(p, p.relative_to(dist).as_posix())

# repo-зип: git archive HEAD (126 отслеживаемых файлов) + оверлей v28-файлов
# (новые компоненты и правки ещё не закоммичены — кладём их поверх архива).
# Оверлей через словарь: дубликатов имён не остаётся, побеждает v28-версия.
commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
repo_zip = DL / "sommelier-sat-companion-repo-v28.zip"
archive = subprocess.run(["git", "archive", "--format=zip", "HEAD"], cwd=ROOT, capture_output=True).stdout
V28_FILES = [
    "src/lib/colorQuant.ts",
    "src/components/visualizers/ColourBand.tsx",
    "src/components/visualizers/PaletteFromPhoto.tsx",
    "src/components/visualizers/AftertasteScope.tsx",
    "src/components/modules/EyeSection.tsx",
    "src/components/modules/PalateSection.tsx",
    "src/components/common/CleanSensoryRail.tsx",
    "src/lib/tr.ts",
    "src/index.css",
    "scripts/shoot_v28.py",
    "scripts/package_v28.py",
    "src/components/visualizers/MoodboardPalette.tsx",
    "src/components/visualizers/InteractiveDisc.tsx",
    "src/components/visualizers/WineLifeArcCard.tsx",
    "src/components/modules/MediaSection.tsx",
    "src/components/passport/PassportAlbum.tsx",
    "src/state/TastingProvider.tsx",
    "src/App.tsx",
]
entries: dict[str, tuple[bytes, int]] = {}
with zipfile.ZipFile(io.BytesIO(archive)) as zin:
    for info in zin.infolist():
        entries[info.filename] = (zin.read(info), info.date_time)
for rel in V28_FILES:
    data = (ROOT / rel).read_bytes()
    import time as _t
    entries[rel] = (data, _t.localtime()[:6])
with zipfile.ZipFile(repo_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for name, (data, dt) in entries.items():
        zi = zipfile.ZipInfo(name, date_time=dt)
        zi.external_attr = 0o644 << 16
        zf.writestr(zi, data)
with zipfile.ZipFile(repo_zip, "a") as zf:
    zf.comment = (commit + " + v28 overlay").encode()

n_files = len(zipfile.ZipFile(repo_zip).namelist())
print(f"single: {single.stat().st_size} B")
print(f"pwa zip: {pwa_zip.stat().st_size} B")
print(f"repo zip: {repo_zip.stat().st_size} B, files={n_files}, head={commit[:7]}")
