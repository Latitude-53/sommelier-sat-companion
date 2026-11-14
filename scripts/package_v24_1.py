#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""package_v24_1.py — сборка релизных артефактов v24.1 в download/.

  1) download/WSET3-Сомелье-Компаньон-v24.1.html      ← dist-single/index.html
  2) download/ФИНАЛ-v24.1/index.html                  ← dist-single/index.html
     download/ФИНАЛ-v24.1/sommelier-sat-companion-pwa.zip ← содержимое dist/
  3) download/sommelier-sat-companion-repo-v24.1.zip  ← git archive HEAD,
     в комментарии зипа — полный хэш коммита (как в v22/v23/v24).
"""
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DL = ROOT.parent / "download"
FINAL = DL / "ФИНАЛ-v24.1"

single = ROOT / "dist-single" / "index.html"
assert single.exists() and single.stat().st_size > 1_000_000, "dist-single/index.html не собран"

# 1) + 2a)
DL.mkdir(parents=True, exist_ok=True)
FINAL.mkdir(parents=True, exist_ok=True)
(DL / "WSET3-Сомелье-Компаньон-v24.1.html").write_bytes(single.read_bytes())
(FINAL / "index.html").write_bytes(single.read_bytes())

# 2b) PWA-зип: содержимое dist/ в корень зипа
pwa_zip = FINAL / "sommelier-sat-companion-pwa.zip"
dist = ROOT / "dist"
with zipfile.ZipFile(pwa_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for p in sorted(dist.rglob("*")):
        if p.is_file():
            zf.write(p, p.relative_to(dist).as_posix())

# 3) repo-зип: git archive HEAD + комментарий с хэшем
commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
archive = subprocess.run(["git", "archive", "--format=zip", "HEAD"], cwd=ROOT, capture_output=True).stdout
repo_zip = DL / "sommelier-sat-companion-repo-v24.1.zip"
with open(repo_zip, "wb") as f:
    f.write(archive)
with zipfile.ZipFile(repo_zip, "a") as zf:
    zf.comment = commit.encode()

n_files = len(zipfile.ZipFile(repo_zip).namelist())
print(f"single: {single.stat().st_size} B")
print(f"pwa zip: {pwa_zip.stat().st_size} B")
print(f"repo zip: {repo_zip.stat().st_size} B, files={n_files}, commit={commit[:7]}")
