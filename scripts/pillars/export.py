import gzip
import numpy as np
from PIL import Image
from scipy import ndimage
Image.MAX_IMAGE_PIXELS = None
import sys
# Run from a working folder, naming the project's public/pillars folder.
OUT = sys.argv[1].rstrip("/") + "/"
# Shape: NASA's model as distances, one byte each, -6 to 10 units.
head = np.fromfile("grid.bin", np.float32)
sdf = np.fromfile("sdf.bin", np.float32)
codes = np.round((np.clip(sdf, -6, 10) + 6) / 16 * 255).astype(np.uint8)
header = np.zeros(8, np.float32); header[:7] = head[:7]
open(OUT + "shape.bin", "wb").write(gzip.compress(header.tobytes() + codes.tobytes(), 9))
# Webb bent onto the model: colour on the left, how dusty on the right.
im = np.asarray(Image.open("warped.png")).astype(np.float32) / 255
dust = ndimage.gaussian_filter(np.clip((im[..., 0] - im[..., 2] + 0.07) / 0.2, 0, 1), 3)
colour = np.asarray(Image.open("warped.png").resize((720, 1008), Image.LANCZOS))
grey = np.asarray(Image.fromarray((dust * 255 + 0.5).astype(np.uint8)).resize((720, 1008), Image.LANCZOS))
Image.fromarray(np.concatenate([colour, np.repeat(grey[..., None], 3, 2)], 1)).save(OUT + "webb.png", optimize=True)
# Thickness of the cloud at the base, 0 to 7.5 units.
bank = np.fromfile("bank.bin", np.float32).reshape(504, 360)
Image.fromarray(np.round(np.clip(bank / 7.5, 0, 1) * 255).astype(np.uint8)).save(OUT + "bank.png", optimize=True)
sky = np.fromfile("sky.bin", np.uint8).reshape(1040, 600, 4)[..., :3]
Image.fromarray(sky).resize((150, 260), Image.LANCZOS).save(OUT + "sky.png", optimize=True)
# Webb's stars in the model's own x and z, brightest first: x, z, share of the brightest one's light, colour.
rows = np.fromfile("stars.bin", np.float32).reshape(-1, 8)
pairs = []
exec(open("warp.py").read().split("pairs = [")[1].split("\n]")[0].join(["pairs = [", "\n]"]))
src = np.array([complex(*p[0]) for p in pairs]); dst = np.array([complex(p[1][0], -p[1][1]) for p in pairs])
a, b = np.linalg.lstsq(np.stack([dst, np.ones_like(dst)], 1), src, rcond=None)[0]
where = a * (rows[:, 0] - 1j * rows[:, 1]) + b
stars = np.stack([where.real, where.imag, rows[:, 2] / rows[:, 2].max(), *rows[:, 4:7].T], 1)
stars[np.argsort(-stars[:, 2])].astype(np.float32).tofile(OUT + "stars.bin")
