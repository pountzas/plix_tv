# README images

Palette PNGs committed for the root [README](../../README.md). Regenerate from the Obsidian vault design exports (do not edit the vault).

Requires Python 3 with [Pillow](https://pypi.org/project/pillow/).

| File | Source export | Target width |
| --- | --- | --- |
| `desktop-library.png` | `Designs/Changes 2026-11-28 (previews)/desktop-1-0-library.png` | 1440 px |
| `desktop-movie-detail.png` | `Designs/Changes 2026-12-02 (fixes)/desktop-3-0-movie-detail.png` | 1440 px |
| `mobile-library.png` | `Designs/Mobile/mobile-02-library-movies.png` | 390 px |
| `mobile-show-detail.png` | `Designs/Changes 2026-11-28 (previews)/mobile-05-show-detail.png` | 390 px |
| `mobile-devices.png` | `Designs/Changes 2026-12-02 (fixes)/mobile-EY-0-devices.png` | 390 px |
| `tv-home.png` | `Designs/Android TV/tv-02-home.png` | 1920 px |
| `tv-show-detail.png` | `Designs/Android TV/tv-03-show-detail.png` | 1920 px |

Example resize command (one file; repeat per row with the correct width):

```bash
python -c "
from pathlib import Path
from PIL import Image
src = Path(r'DESIGN/VAULT/PATH/desktop-1-0-library.png')
out = Path('docs/images/desktop-library.png')
w = 1440
im = Image.open(src)
h = round(im.height * w / im.width)
im = im.resize((w, h), Image.Resampling.LANCZOS).convert('RGB')
im.quantize(colors=256, method=Image.Quantize.MEDIANCUT).save(out, optimize=True)
"
```

Targets: each file at most **150 KB**, all seven at most **1 MB** total. Reduce palette colors (e.g. 192 → 64) if a file is still too large.