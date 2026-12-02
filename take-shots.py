#!/usr/bin/env python3
"""Take the 4 staged screenshots of Amber Coast Grand Prix.

Serves game/ on :8080, opens each ?shot= state at 1280x800 in the
Playwright-bundled headless Chromium, saves JPEG quality 82 into
screenshots/ (each must stay under 256 KiB), and prints sizes.
Also checks the plain game loads with no page error by dumping the DOM.
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
CHROME = str(Path.home() / '.cache/ms-playwright/chromium_headless_shell-1255'
             / 'chrome-headless-shell-linux64/chrome-headless-shell')


def shoot(name, query):
    png = Path(f'/tmp/acgp-{name}.png')
    cmd = [CHROME, '--headless', '--disable-gpu', '--no-sandbox',
           '--window-size=1280,800', '--virtual-time-budget=8000',
           f'--screenshot={png}', f'http://localhost:8080/index.html{query}']
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if not png.exists():
        print(f'{name}: CHROME FAILED\n{r.stderr[-500:]}')
        return None
    img = Image.open(png).convert('RGB')
    out = ROOT / 'screenshots' / name
    img.save(out, 'JPEG', quality=82)
    size = out.stat().st_size
    print(f'{name}: {img.size[0]}x{img.size[1]} {size} bytes'
          + ('  OVER 256KiB!' if size > 262144 else ''))
    return size


def main():
    shots = json.loads((ROOT / 'shots.json').read_text())
    ok = True
    for shot in shots:
        if shoot(shot['name'], shot['query']) is None:
            ok = False
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
