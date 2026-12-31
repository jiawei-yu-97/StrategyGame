"""Verify the published painting against the playable crop, independently of the art cache."""
import json
from pathlib import Path
import subprocess

from PIL import Image
from asia_water import coverage

ROOT = Path(__file__).resolve().parents[2]
script = """
const vm = require('node:vm'), fs = require('node:fs'), context = vm.createContext({});
for (const file of ['officers.js',...require('./tools/scenario_source.cjs').files,'maps/asia-v2.js','asia-strategic.js','asia-map-crop.js'])
  vm.runInContext(fs.readFileSync(file, 'utf8'), context);
const {n,m,waters} = vm.runInContext('AsiaMapCrop.hanzhong(AsiaV03Map,rules)', context);
console.log(JSON.stringify({n,m,waters}));
"""
grid = json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))
with Image.open(ROOT / 'maps/asia-v2-hanzhong-regions.webp') as image:
    scores = coverage(image, grid)
assert scores
failed = [k for k, v in scores.items() if v <= .5]
assert not failed, failed
values = scores.values()
print(len(scores), min(values), sum(values)/len(scores), max(values),
      'in target:', sum(.7 <= v <= .9 for v in values))
