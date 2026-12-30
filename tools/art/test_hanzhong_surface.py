"""Check the campaign's loaded terrain image against its compiled water cells."""
import json
from pathlib import Path
import re
import subprocess
import sys

from PIL import Image
import asia_water

root = Path(__file__).resolve().parents[2]
html = (root / 'battle.html').read_text(encoding='utf8')
match = re.search(r"HanzhongMap\s*\?\s*'([^'?]+\.webp)(?:\?[^']*)?'", html)
assert match, 'Cannot find the HanzhongMap image in battle.html'
image_path = root / match.group(1)
assert image_path.name == 'asia-hanzhong-game.webp', f'Unexpected image: {image_path}'
script = "require('./maps/asia-hanzhong.js'); let m=globalThis.AsiaV03Map; console.log(JSON.stringify({n:m.n,m:m.m,waters:m.waters}))"
grid = json.loads(subprocess.check_output(['node', '-e', script], cwd=root, text=True, encoding='utf8'))
image = Image.open(image_path).convert('RGB')
assert image.size == (grid['n'] * 42, int((grid['m'] + .5) * 36)), image.size
scores = asia_water.coverage(image, grid)
assert len(scores) == len(grid['waters']), 'Missing water cells in coverage check'
assert scores and min(scores.values()) > .5, 'Water coverage below 50%'
print(f'{image_path.name}: {image.size}, {len(scores)} water cells, minimum {min(scores.values()):.1%}')
