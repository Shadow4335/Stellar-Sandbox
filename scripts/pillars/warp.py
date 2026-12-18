import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.interpolate import RBFInterpolator

w = np.asarray(Image.open("webb2400.png")).astype(np.float32) / 255
lum = w @ np.array([0.3, 0.55, 0.15], np.float32)
# Stars are small bright points: take them out of the gas, and keep where they were.
top = lum - ndimage.grey_opening(lum, size=(9, 9))
mask = ndimage.binary_dilation(top > 0.11, iterations=2)
for big in [(1140, 598), (1938, 86), (1906, 455), (1594, 1298), (1444, 1246), (1614, 2350), (1576, 995)]:
    yy, xx = np.ogrid[:w.shape[0], :w.shape[1]]
    mask |= (xx - big[0]) ** 2 + (yy - big[1]) ** 2 < 24 ** 2
med = np.stack([ndimage.median_filter(w[..., c], size=15) for c in range(3)], -1)
clean = np.where(ndimage.gaussian_filter(mask.astype(np.float32), 1.0)[..., None] > 0.2, med, w)
Image.fromarray((clean * 255).astype(np.uint8)).save("clean.png")

# Stars: one per bright blob, with its colour and how much light it has.
lab, n = ndimage.label(top > 0.16)
idx = np.arange(1, n + 1)
at = np.array(ndimage.center_of_mass(top, lab, idx))
flux = ndimage.sum(top, lab, idx)
keep = np.argsort(-flux)[:5000]
rows = []
for y, x in at[keep]:
    yi, xi = int(y), int(x)
    patch = w[max(0, yi - 2):yi + 3, max(0, xi - 2):xi + 3].reshape(-1, 3)
    rows.append((x, y, 0, 0, *patch.max(0), 0))
rows = np.array(rows, np.float32); rows[:, 2] = flux[keep]
rows.tofile("stars.bin")

# Matching points: the model as the front camera sees it (x, z), and the same feature in Webb's picture.
pairs = [
    ((-5, 40), (1890, 750)), ((-0.8, 35.5), (1995, 940)), ((-12.5, 35.5), (1630, 735)), ((-6, 33), (1800, 990)),
    ((-12.5, 27), (1420, 940)), ((-5.5, 29), (1700, 1100)), ((-12, 21), (1270, 1140)), ((-6, 22.5), (1550, 1260)),
    ((-3.5, 17.5), (1495, 1455)), ((-11, 15), (1080, 1360)), ((-4, 12), (1310, 1600)), ((-16.5, 8), (800, 1520)),
    ((-17, 0), (690, 1760)), ((-14, -12), (640, 2080)), ((-7, -18), (850, 2350)), ((-0.5, 8), (1390, 1885)),
    ((10, 33.5), (2130, 1385)), ((5.5, 28), (1850, 1500)), ((11, 28), (2115, 1530)), ((2.5, 20), (1560, 1760)),
    ((9, 20), (1880, 1800)), ((10, 10), (1690, 2020)), ((10.5, -8), (1420, 2330)), ((1, -12), (1050, 2180)),
    ((5, -27), (1000, 2650)),
    ((19.8, 24.3), (2065, 1825)), ((22, 22), (2120, 1915)), ((10, 15.5), (1730, 1850)), ((16, 16), (1900, 1930)),
    ((23.5, 8.5), (1905, 2180)), ((20, 2), (1730, 2300)),
]
src = np.array([p[0] for p in pairs], float); dst = np.array([p[1] for p in pairs], float)
fit = RBFInterpolator(src, dst, kernel="thin_plate_spline", smoothing=0.5)
# A sheet of the model's plane, 24 samples to a unit, x -30..30 and z 50 down to -34.
S = 24
gx, gz = np.meshgrid(-30 + (np.arange(60 * S) + 0.5) / S, 50 - (np.arange(84 * S) + 0.5) / S)
uv = fit(np.stack([gx.ravel(), gz.ravel()], 1)).reshape(*gx.shape, 2)
out = np.stack([ndimage.map_coordinates(clean[..., c], [uv[..., 1], uv[..., 0]], order=1, mode="mirror") for c in range(3)], -1)
Image.fromarray((out * 255).astype(np.uint8)).save("warped.png")
(np.concatenate([out, np.ones((*gx.shape, 1))], -1) * 255).astype(np.uint8).tofile("warped.rgba")

# The same sheet with the model's outline drawn over it, to check the fit.
m = np.asarray(Image.open("model-grid.png").convert("L"))
g = np.fromfile("grid.bin", np.float32)
sil = np.zeros_like(m, bool)
sil[:] = (m > 100)
sil = ndimage.binary_closing(sil, iterations=4)
edge = sil & ~ndimage.binary_erosion(sil, iterations=3)
e = np.asarray(Image.fromarray(edge.astype(np.uint8) * 255).resize((60 * S, 80 * S)))
show = (out * 255).astype(np.uint8).copy()
show[:80 * S][e > 80] = (0, 255, 80)
Image.fromarray(show).resize((720, 1008)).save("fit.png")
print("stars", len(rows))
