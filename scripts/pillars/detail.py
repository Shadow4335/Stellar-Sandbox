"""Webb's picture bent onto the model at full sharpness, for the view to colour the gas from."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.interpolate import RBFInterpolator

# Run from the working folder, naming the project's public/pillars folder.
Image.MAX_IMAGE_PIXELS = None
big = Image.open("../pdl-img/webb.png").convert("RGB")
WIDE = 4800
w = np.asarray(big.resize((WIDE, round(big.height * WIDE / big.width)), Image.LANCZOS)).astype(np.float32) / 255
# Stars are small bright points: find them and fill each from what surrounds it.
lum = w @ np.array([0.3, 0.55, 0.15], np.float32)
top = lum - ndimage.grey_opening(lum, size=(15, 15))
mask = ndimage.binary_dilation(top > 0.13, iterations=3)
yy, xx = np.ogrid[:w.shape[0], :w.shape[1]]
# The few brightest, whose points reach further. Places are on the picture as 2400 wide.
for x, y in [(1140, 598), (1938, 86), (1906, 455), (1594, 1298), (1444, 1246), (1614, 2350), (1576, 995)]:
    mask |= (xx - x * 2) ** 2 + (yy - y * 2) ** 2 < 44 ** 2
keep = (~mask).astype(np.float32)
# Broad first, so that no hole is left black, then closer in.
filled = np.zeros_like(w)
for sigma in (60, 24, 14, 5):
    weight = ndimage.gaussian_filter(keep, sigma)
    for c in range(3):
        near = ndimage.gaussian_filter(w[..., c] * keep, sigma) / np.maximum(weight, 1e-6)
        filled[..., c] = np.where(weight > (0.001 if sigma == 60 else 0.05), near, filled[..., c])
soft = ndimage.gaussian_filter(mask.astype(np.float32), 1.5)[..., None]
clean = w * (1 - soft) + filled * soft

# The same matching points as warp.py, given there on the picture 2400 wide.
pairs = []
exec(open(__file__.replace("detail.py", "warp.py")).read().split("pairs = [")[1].split("\n]")[0].join(["pairs = [", "\n]"]))
src = np.array([p[0] for p in pairs], float)
fit = RBFInterpolator(src, np.array([p[1] for p in pairs], float) * 2, kernel="thin_plate_spline", smoothing=0.5)
# 32 samples to a unit, x -30..30 and z 50 down to -34. The fit is smooth, so it is worked out coarsely.
S = 32
gx, gz = np.meshgrid(np.linspace(-30, 30, 481), np.linspace(50, -34, 673))
uv = fit(np.stack([gx.ravel(), gz.ravel()], 1)).reshape(*gx.shape, 2)
row, col = np.meshgrid((np.arange(84 * S) + 0.5) / (84 * S) * 672, (np.arange(60 * S) + 0.5) / (60 * S) * 480, indexing="ij")
u = ndimage.map_coordinates(uv[..., 0], [row, col], order=3)
v = ndimage.map_coordinates(uv[..., 1], [row, col], order=3)
out = np.stack([ndimage.map_coordinates(clean[..., c], [v, u], order=1, mode="mirror") for c in range(3)], -1)
# A touch of crispness back after the resampling.
out = np.clip(out + (out - ndimage.gaussian_filter(out, (1.2, 1.2, 0))) * 0.6, 0, 1)
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(sys.argv[1].rstrip("/") + "/detail.webp", quality=90, method=6)
