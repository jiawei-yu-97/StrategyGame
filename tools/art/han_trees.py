"""Procedural woodland for the Han river sample, in projected screen space.

`trees` mutates an RGB uint8 image. z is projected height in pixels above
water, d is signed distance to the bank (positive on land).
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def _sprite(kind, size, seed):
    """Paint a small transparent tree, keeping irregular, individually lit crowns."""
    rng = np.random.default_rng(seed)
    s = 3  # supersampling keeps the tiny silhouettes from looking pixel-stamped
    w, h = int(size * 1.35) + 8, int(size * 1.5) + 8
    im = Image.new('RGBA', (w*s, h*s))
    dr = ImageDraw.Draw(im)
    cx, base = w*s/2, (h-3)*s
    def ellipse(x, y, rx, ry, color):
        dr.ellipse((int((x-rx)*s), int((y-ry)*s), int((x+rx)*s), int((y+ry)*s)), fill=color)
    # Trunk is mostly concealed but anchors the silhouette.
    dr.line((int(cx), int(base), int(cx-0.8*s), int(base-size*.58*s)),
            fill=(62, 62, 43, 240), width=max(2, int(size*.085*s)))
    if kind == 'conifer':
        # A pointed crown with uneven, drooping boughs rather than round tiers.
        for j in range(7):
            yy = h-3-size*(.19+j*.115)
            rx = size*(.33-j*.043)
            color = [(27,61,51,255),(32,72,56,255),(37,79,60,255),
                     (43,87,63,255),(55,98,67,255),(68,108,70,255),
                     (87,122,74,255)][j]
            pts=[(w/2, yy-size*.21), (w/2-rx, yy+size*.08),
                 (w/2-rx*.5, yy+size*.045), (w/2, yy+size*.09),
                 (w/2+rx*.55, yy+size*.04), (w/2+rx, yy+size*.09)]
            dr.polygon([(int(x*s),int(y*s)) for x,y in pts],fill=color)
            for side in (-1,1):
                for k in range(3):
                    x=w/2+side*rx*rng.uniform(.25,.9)
                    y=yy+rng.uniform(-.035,.055)*size
                    ellipse(x,y,size*.045,size*.025,(91,120,74,210))
    else:
        # Deep lower mass with offset smaller lobes and warm, upper-left light.
        ellipse(w/2+1, h-3-size*.42, size*.35, size*.28, (27,65,54,255))
        for _ in range(22):
            a = rng.uniform(0, 2*np.pi); r = rng.uniform(0, .8)
            x = w/2 + np.cos(a)*size*.35*r
            y = h-3-size*.52 + np.sin(a)*size*.26*r
            light = np.clip(.48 + (w/2-x)/size*.65 + (h-3-size*.50-y)/size*.9 + rng.normal(0,.10), 0, 1)
            color = (int(34+100*light), int(76+69*light), int(57+30*light), 255)
            ellipse(x, y, size*rng.uniform(.075,.16), size*rng.uniform(.06,.12), color)
        for _ in range(32):
            x=w/2+rng.uniform(-.30,.22)*size; y=h-3-size*rng.uniform(.37,.72)
            ellipse(x,y,size*rng.uniform(.018,.04),size*.018,(160,157,91,210))
    return im.resize((w,h), Image.Resampling.LANCZOS)


def trees(rgb, z, d, scale=1):
    """Paint trees and bank shrubs in place; deterministic for the same inputs."""
    if rgb.ndim != 3 or rgb.shape[2] != 3 or z.shape != rgb.shape[:2] or d.shape != z.shape:
        raise ValueError('expected RGB image and matching height and shore-distance arrays')
    h, w = z.shape
    rng = np.random.default_rng(127043)
    # Broad, continuous patches create forest communities and irregular clearings.
    coarse = rng.random((max(3, h//115+2), max(3, w//115+2)))
    field = np.asarray(Image.fromarray(np.uint8(coarse*255)).resize((w,h), Image.Resampling.BICUBIC), dtype=np.float32)/255
    # Fairly open near the water, denser on the rising slopes.
    suitability = np.clip((field-.34)*2.6, 0, 1) * np.clip((z+3)/30, .12, 1)
    suitability *= np.clip((d-3)/28, 0, 1)
    count = int(w*h/55)
    xs = rng.integers(0, w, count); ys = rng.integers(0, h, count)
    accepted = rng.random(count) < suitability[ys, xs]*.65
    xs, ys = xs[accepted], ys[accepted]
    order = np.argsort(ys)
    # Shared sprites vary by species and size, reducing cost without grid repetition.
    sizes = tuple(max(2, round(n*scale)) for n in (8, 11, 14, 18, 22, 25))
    bank = {(kind, n, v): _sprite(kind, n, 10000+v+41*n+(kind=='conifer')*1000)
            for kind in ('broadleaf','conifer') for n in sizes for v in range(5)}
    layer = Image.new('RGBA', (w,h))
    shade = Image.new('RGBA', (w,h)); sd = ImageDraw.Draw(shade)
    for i in order:
        x, y = int(xs[i]), int(ys[i])
        size = int(rng.choice(sizes, p=[.10,.17,.23,.24,.18,.08]))
        kind = 'conifer' if rng.random() < .40 + .18*(z[y,x] > 45) else 'broadleaf'
        sprite = bank[(kind,size,int(rng.integers(5)))]
        # Light from upper left; shadow falls to lower right.
        sd.ellipse((x-size*.20, y-size*.09, x+size*.48, y+size*.18), fill=(18,42,37,90))
        layer.alpha_composite(sprite, (x-sprite.width//2, y-sprite.height+3))
    # Shadows belong below crowns.
    base = Image.fromarray(rgb, 'RGB').convert('RGBA')
    base.alpha_composite(shade.filter(ImageFilter.GaussianBlur(1.1)))
    base.alpha_composite(layer)
    # Small riparian shrubs, confined to land, scattered rather than a continuous rim.
    shrubs = Image.new('RGBA',(w,h)); draw = ImageDraw.Draw(shrubs)
    n = int(w*h/65)
    sx=rng.integers(0,w,n); sy=rng.integers(0,h,n)
    keep=(d[sy,sx]>2)&(d[sy,sx]<22)&(rng.random(n)<.23)
    for x,y in zip(sx[keep],sy[keep]):
        rr=int(rng.integers(2,5)); x=int(x); y=int(y)
        draw.ellipse((x-rr,y-rr,x+rr,y+1), fill=(43,88,62,205))
        draw.ellipse((x-rr,y-rr,x+1,y-1), fill=(118,138,76,190))
    base.alpha_composite(shrubs)
    rgb[:] = np.asarray(base.convert('RGB'))
