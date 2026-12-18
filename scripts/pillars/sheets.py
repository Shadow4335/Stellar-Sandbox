import numpy as np
from PIL import Image
from scipy import ndimage
S = 24
im = np.asarray(Image.open("warped.png")).astype(np.float32) / 255
r, g, b = im[..., 0], im[..., 1], im[..., 2]
# Dust is where Webb shows warm or brown light; blue is gas seen through.
dust = np.clip((r - b + 0.07) / 0.2, 0, 1)
dust = ndimage.gaussian_filter(dust, 3)
rgba = np.concatenate([im, dust[..., None]], -1)
(rgba * 255 + 0.5).astype(np.uint8).tofile("sheet.bin")
# The foreground bank, which NASA's model leaves out: its thickness follows its own outline.
z = 50 - (np.arange(84 * S) + 0.5) / S
low = dust[::4, ::4] > 0.55
low &= z[::4, None] < -7
low = ndimage.binary_fill_holes(ndimage.binary_closing(ndimage.binary_opening(low, iterations=2), iterations=7))
lab, n = ndimage.label(low)
size = ndimage.sum(low, lab, np.arange(1, n + 1))
low = np.isin(lab, 1 + np.flatnonzero(size > 0.08 * size.max()))
low &= (-30 + (np.arange(low.shape[1]) * 4 + 0.5) / S)[None, :] < 14
thick = np.minimum(np.sqrt(ndimage.distance_transform_edt(low) * 4 / S) * 3.2, 7.5)
ndimage.gaussian_filter(thick, 2).astype(np.float32).tofile("bank.bin")
# The sky: its broad colour from around the pillars, its fine cloud from a corner of Webb's picture with none in it.
w = np.asarray(Image.open("clean.png").resize((600, 1040), Image.LANCZOS)).astype(np.float32) / 255
open_sky = ((w[..., 2] - w[..., 0]) > 0.0).astype(np.float32)
open_sky = ndimage.binary_erosion(open_sky > 0, iterations=8).astype(np.float32)
broad = np.stack([ndimage.gaussian_filter(w[..., c] * open_sky, 90) for c in range(3)], -1) / np.maximum(ndimage.gaussian_filter(open_sky, 90)[..., None], 1e-6)
sky = np.clip(broad * 0.85, 0, 1)
(np.concatenate([sky, np.ones((*sky.shape[:2], 1))], -1) * 255).astype(np.uint8).tofile("sky.bin")
