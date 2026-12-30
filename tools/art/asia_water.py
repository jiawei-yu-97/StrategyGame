"""Rasterize the staggered Asia water cells into a softly irregular mask."""

import numpy as np


def restore_land(image, wet):
    """Replace painted streams outside mapped water with adjacent land texture."""
    from scipy import ndimage
    from PIL import Image
    rgb = np.array(image.convert('RGB'))
    blue = rgb[:, :, 2].astype(np.int16) - rgb[:, :, 0] > 15
    extra = blue & ~ndimage.binary_dilation(wet > .5, iterations=4)
    if not extra.any():
        return image
    # Only retint thin invented streams. A large lake has no recoverable
    # land detail and must be repainted instead of stretching shore pixels.
    if ndimage.binary_erosion(extra, iterations=10).any():
        raise ValueError('Unmapped open water: repaint this tile')
    keep = ~(blue | ndimage.binary_dilation(extra, iterations=1))
    weight = ndimage.gaussian_filter(keep.astype(np.float32), 6)[extra]
    shade = np.clip(rgb[extra].mean(1) / 100, .7, 1.1)
    for channel in rgb.transpose(2, 0, 1):
        land = ndimage.gaussian_filter(channel.astype(np.float32)*keep, 6)[extra]
        channel[extra] = np.clip(shade*land/np.maximum(weight, 1e-5), 0, 255)
    return Image.fromarray(rgb)


def mask(size, n, m, waters, smooth=False):
    """Return a float32 water coverage image, in the map's staggered grid."""
    width, height = map(int, size)
    if width <= 0 or height <= 0 or n <= 0 or m <= 0:
        raise ValueError("image and grid dimensions must be positive")
    result = np.zeros((height, width), dtype=np.float32)
    sx, sy = width / n, height / (m + 0.5)
    cells = set()
    for key in waters:
        try:
            index = int(key)
        except (ValueError, TypeError):
            continue
        row, col = divmod(index, n)
        if 0 <= row < m:
            cells.add((row, col))

    def paint(cx, cy, dx, dy, phase):
        x0 = max(0, int(np.floor(cx - dx * 0.55 - 2)))
        x1 = min(width, int(np.ceil(cx + dx * 0.55 + 2)))
        y0 = max(0, int(np.floor(cy - dy * 0.55 - 2)))
        y1 = min(height, int(np.ceil(cy + dy * 0.55 + 2)))
        if x0 >= x1 or y0 >= y1:
            return
        x = (np.arange(x0, x1, dtype=np.float32)[None, :] + .5 - cx) / dx
        y = (np.arange(y0, y1, dtype=np.float32)[:, None] + .5 - cy) / dy
        # A rounded pool fills most of a water cell. Smooth, deterministic
        # perturbations prevent the corners from forming a mechanical grid.
        edge = (np.abs(x) ** 2 + np.abs(y) ** 2) ** .5
        ripple = (0.012 * np.sin(x * 13 + y * 7 + phase)
                  + 0.008 * np.sin(y * 17 - x * 9 + phase * 1.7))
        feather = max(0.5 / min(dx, dy), 0.005)
        coverage = np.clip((0.485 + ripple - edge) / feather + .5, 0, 1)
        np.maximum(result[y0:y1, x0:x1], coverage, out=result[y0:y1, x0:x1])

    for row, col in cells:
        cx = (col + .5) * sx
        cy = (row + .5 + .5 * (col % 2)) * sy
        paint(cx, cy, sx, sy, row * 1.731 + col * 2.117)

    # Connect all touching water cells, including the two staggered neighbors
    # across each vertical edge. A broad channel closes any anti-aliased seam.
    def bridge(ax, ay, bx, by):
        radius = .385 * min(sx, sy)
        x0 = max(0, int(np.floor(min(ax, bx) - radius - 1)))
        x1 = min(width, int(np.ceil(max(ax, bx) + radius + 1)))
        y0 = max(0, int(np.floor(min(ay, by) - radius - 1)))
        y1 = min(height, int(np.ceil(max(ay, by) + radius + 1)))
        if x0 >= x1 or y0 >= y1:
            return
        x = np.arange(x0, x1, dtype=np.float32)[None, :] + .5
        y = np.arange(y0, y1, dtype=np.float32)[:, None] + .5
        vx, vy = bx - ax, by - ay
        t = np.clip(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1)
        distance = np.sqrt((x - ax - t * vx) ** 2 + (y - ay - t * vy) ** 2)
        coverage = np.clip(radius + .5 - distance, 0, 1)
        np.maximum(result[y0:y1, x0:x1], coverage, out=result[y0:y1, x0:x1])

    for row, col in cells:
        ax, ay = (col + .5) * sx, (row + .5 + .5 * (col % 2)) * sy
        for nr, nc in ((row + 1, col), (row, col + 1),
                       (row + (1 if col % 2 else -1), col + 1)):
            if (nr, nc) in cells:
                bridge(ax, ay, (nc + .5) * sx,
                       (nr + .5 + .5 * (nc % 2)) * sy)
    # Smooth the union of adjacent cells before extracting the shoreline. This
    # removes the repeated round lobes at each cell without shifting the river.
    if smooth:
        from scipy import ndimage
        field = ndimage.gaussian_filter(result, min(sx, sy) * .24)
        return np.clip((field - .37) / .08 + .5, 0, 1).astype(np.float32)
    return result


def cells(size, n, m, waters):
    sx, sy = size[0] / n, size[1] / (m + .5)
    for key in waters:
        row, col = divmod(int(key), n)
        y = row + .5 * (col % 2)
        yield key, (slice(round(y*sy), round((y+1)*sy)),
                    slice(round(col*sx), round((col+1)*sx)))


def guide(base, grid):
    from scipy import ndimage
    from PIL import Image
    wet = mask(base.size, **grid, smooth=True)
    raw = np.array(base.convert('RGB'))
    blue = raw[:, :, 2].astype(int) - raw[:, :, 0] > 25
    # Replace block-shaped editor water while retaining fine tributaries.
    for _, box in cells(base.size, **grid):
        blue[box] = False
    wet = np.maximum(wet, blue)
    water = np.array([25, 121, 150])
    for _, box in cells(base.size, **grid):
        tile = raw[box]
        tile[tile[:, :, 2].astype(int) - tile[:, :, 0] > 25] = [142, 146, 99]
    alpha = ndimage.gaussian_filter(wet, .65)[:, :, None]
    return Image.fromarray((raw*(1-alpha)+water*alpha).astype('uint8')), wet


def coverage(image, grid):
    rgb = np.asarray(image.convert('RGB'), np.int16)
    water = (rgb[:, :, 2]-rgb[:, :, 0] > 15) & (rgb[:, :, 1] > rgb[:, :, 0])
    return {k: float(water[box].mean()) for k, box in cells(image.size, **grid)}


def finish_banks(image, grid):
    """Expose a narrow bank on overfilled cells, working inward from dry land."""
    from scipy import ndimage
    from PIL import Image
    rgb = np.array(image.convert('RGB'))
    blue = (rgb[:, :, 2].astype(np.int16)-rgb[:, :, 0] > 15) & (rgb[:, :, 1] > rgb[:, :, 0])
    depth = ndimage.distance_transform_edt(blue)
    depth += ndimage.gaussian_filter(blue.astype(np.float32), 2)
    for _, box in cells(image.size, **grid):
        water = blue[box]
        if water.mean() <= .84:
            continue
        d = depth[box]
        cutoff = np.quantile(d, .18)
        edge = water & (d <= cutoff)
        color = rgb[box][edge].astype(float)
        light = np.clip(color.mean(axis=1) / 100, .72, 1.25)
        rgb[box][edge] = light[:, None] * [136, 137, 83]
    return Image.fromarray(rgb)
