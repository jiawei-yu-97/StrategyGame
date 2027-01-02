"""Paint campaign water from the compiled staggered battle grid.

The geometry is derived solely from ``waters``: touching wet cells are joined,
while isolated cells remain lakes. Coordinates are global map pixels so a
render split into strips produces the same result as one large render.
"""
import numpy as np
from scipy import ndimage


def apply_water(rgb, map_data, region, scale, distance_only=False, reference=None):
    """Paint in place and return an RGB uint8 array for (x0, y0, x1, y1)."""
    if scale <= 0:
        raise ValueError('scale must be positive')
    x0, y0, x1, y1 = region
    h, w = rgb.shape[:2]
    if rgb.dtype != np.uint8 or rgb.shape != (h, w, 3):
        raise ValueError('rgb must be an RGB uint8 array')
    if (w, h) != (round((x1-x0)*scale), round((y1-y0)*scale)):
        raise ValueError('region and image dimensions do not match')
    n, m = int(map_data['n']), int(map_data['m'])
    sx, sy = 42.0*scale, 36.0*scale
    cells = set()
    for key in map_data['waters']:
        i = int(key)
        row, col = divmod(i, n)
        if 0 <= row < m:
            cells.add((row, col))
    # A halo makes smoothing and shore distances independent of strip edges.
    pad = int(np.ceil(2.5 * max(sx, sy)))
    hh, ww = h+2*pad, w+2*pad
    wet = np.zeros((hh, ww), np.float32)
    ox, oy = x0*scale-pad, y0*scale-pad

    def shape(ax, ay, bx, by, radius_x, radius_y):
        left = max(0, int(np.floor(min(ax,bx)-radius_x-2-ox)))
        right = min(ww, int(np.ceil(max(ax,bx)+radius_x+2-ox)))
        top = max(0, int(np.floor(min(ay,by)-radius_y-2-oy)))
        bottom = min(hh, int(np.ceil(max(ay,by)+radius_y+2-oy)))
        if left >= right or top >= bottom:
            return
        xx = (np.arange(left, right, dtype=np.float32)[None,:]+ox+.5)/radius_x
        yy = (np.arange(top, bottom, dtype=np.float32)[:,None]+oy+.5)/radius_y
        ax, ay, bx, by = ax/radius_x, ay/radius_y, bx/radius_x, by/radius_y
        vx, vy = bx-ax, by-ay
        denom = vx*vx+vy*vy
        t = np.clip(((xx-ax)*vx+(yy-ay)*vy)/denom, 0, 1) if denom else 0
        distance = np.sqrt((xx-ax-t*vx)**2+(yy-ay-t*vy)**2)
        target = wet[top:bottom,left:right]
        np.maximum(target, np.clip((1-distance)*min(radius_x,radius_y)+.5,0,1), out=target)

    for row, col in cells:
        ax, ay = (col+.5)*sx, (row+.5+.5*(col%2))*sy
        if not (ox-2*sx <= ax <= ox+ww+2*sx and oy-2*sy <= ay <= oy+hh+2*sy):
            continue
        shape(ax, ay, ax, ay, .15*sx, .15*sy)
        for nr, nc in ((row+1,col), (row,col+1), (row+(1 if col%2 else -1),col+1)):
            if (nr,nc) in cells:
                bx, by = (nc+.5)*sx, (nr+.5+.5*(nc%2))*sy
                shape(ax, ay, bx, by, .14*sx, .14*sy)
        for dc in (-2, 0, 2):
            for dr in (-2, -1, 0, 1, 2):
                nr, nc = row+dr, col+dc
                if (dr or dc) and (nr,nc) in cells and map_data['waters'].get(str(row*n+col)) == map_data['waters'].get(str(nr*n+nc)):
                    bx, by = (nc+.5)*sx, (nr+.5+.5*(nc%2))*sy
                    if np.hypot((bx-ax)/sx, (by-ay)/sy) <= 2.1:
                        shape(ax, ay, bx, by, .12*sx, .12*sy)
    if reference is not None:
        np.maximum(wet[pad:pad+h,pad:pad+w], reference, out=wet[pad:pad+h,pad:pad+w])
    # A broad Gaussian rounds cell-centre joins before a small irregular edge is applied.
    field = ndimage.gaussian_filter(wet, min(sx,sy)*.19)
    wet = field > .14
    if not wet.any():
        return np.full((h,w), 1000, np.float32) if distance_only else rgb
    # Signed distance and irregular highlights follow han_water's palette and
    # gravel-bank treatment. Global phases avoid visible seams across strips.
    distance = ndimage.distance_transform_edt(~wet) - ndimage.distance_transform_edt(wet)
    sl = np.s_[pad:pad+h,pad:pad+w]
    d = distance[sl]
    if distance_only:
        return d
    yy = (np.arange(h,dtype=np.float32)[:,None]+y0*scale)/scale
    xx = (np.arange(w,dtype=np.float32)[None,:]+x0*scale)/scale
    def noise(step, seed):
        gx, gy = xx/step, yy/step
        ix, iy = np.floor(gx).astype(np.int64), np.floor(gy).astype(np.int64)
        fx, fy = gx-ix, gy-iy
        fx, fy = fx*fx*(3-2*fx), fy*fy*(3-2*fy)
        def value(x,y):
            v = (x*73856093 ^ y*19349663 ^ seed*83492791) & 0xffffffff
            v = (v ^ (v >> 13))*1274126177 & 0xffffffff
            return (v.astype(np.float32)/4294967295.0)-.5
        a = value(ix,iy)*(1-fx)+value(ix+1,iy)*fx
        b = value(ix,iy+1)*(1-fx)+value(ix+1,iy+1)*fx
        return a*(1-fy)+b*fy
    broad = noise(36, 7)
    fine = noise(7, 19)
    edge = d/scale + broad*2.0 + fine*.7
    alpha = np.clip(.7-edge, 0, 1)
    depth = np.clip(-edge/12, 0, 1)
    current = broad*12+fine*7
    colors = np.empty((h,w,3), np.float32)
    colors[:,:,0] = 69-depth*25+current
    colors[:,:,1] = 139-depth*26+current
    colors[:,:,2] = 128-depth*20+current*.8
    base = rgb.astype(np.float32)
    sand = np.clip((7-edge)/5,0,1)*np.clip((edge+2)/3,0,1)*np.clip(.48+broad*.7,.12,.72)
    sandcol = np.stack(np.broadcast_arrays(195+fine*12, 187+fine*12, 143+fine*9), axis=-1)
    base = base*(1-sand[:,:,None])+sandcol*sand[:,:,None]
    base = base*(1-alpha[:,:,None])+colors*alpha[:,:,None]
    rgb[:] = np.clip(base,0,255).astype(np.uint8)
    return rgb
