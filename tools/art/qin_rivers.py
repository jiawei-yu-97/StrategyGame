"""Paint projected reference river centerlines over the Qin terrain experiment."""
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SCALE = 48


def draw_rivers(canvas, data):
    """Modify an RGB terrain canvas in place; source lines are modern references."""
    command = ['node', str(ROOT / 'tools/art/qin_river_lines.cjs'),
               *(str(data[k]) for k in ('left', 'top', 'width', 'height'))]
    lines = json.loads(subprocess.check_output(command, cwd=ROOT))
    if canvas.mode != 'RGB':
        raise ValueError('river canvas must be RGB')
    # Draw at double resolution to preserve the small natural bends of the source.
    factor = 2
    layer = Image.new('RGBA', (canvas.width * factor, canvas.height * factor))
    draw = ImageDraw.Draw(layer)
    for line in lines:
        # Clip the input by segment rather than connecting disjoint visible points.
        points = [(round(x*SCALE*factor), round(y*SCALE*factor)) for x,y in line['points']]
        if len(points) < 2:
            continue
        width = 6 if line['name'] == '汉水' else 7
        # Narrow shadow, pale bank and turquoise channel read on both mountain and plain.
        draw.line([(x+1*factor, y+2*factor) for x,y in points], fill=(34,61,55,115), width=(width+5)*factor, joint='curve')
        draw.line(points, fill=(211,205,154,225), width=(width+3)*factor, joint='curve')
        draw.line(points, fill=(39,112,103,255), width=width*factor, joint='curve')
        draw.line([(x-factor, y-factor) for x,y in points], fill=(99,164,144,195), width=max(2,width-3)*factor, joint='curve')
    layer = layer.resize(canvas.size, Image.LANCZOS)
    canvas.paste(layer, (0, 0), layer)
