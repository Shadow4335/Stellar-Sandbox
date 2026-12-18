import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
im = Image.open("../pdl-img/webb.png").convert("RGB")
im.resize((2400, round(im.height * 2400 / im.width)), Image.LANCZOS).save("webb2400.png")
# Webb, gridded every 200 of the 2400-wide copy; shown at half size.
w = Image.open("webb2400.png").resize((1200, 2080))
d = ImageDraw.Draw(w)
for v in range(0, 1201, 100):
    d.line([(v, 0), (v, 2080)], fill=(120, 120, 120)); d.text((v + 3, 3), str(v * 2), fill=(255, 255, 255))
for v in range(0, 2081, 100):
    d.line([(0, v), (1200, v)], fill=(120, 120, 120)); d.text((3, v + 3), str(v * 2), fill=(255, 255, 255))
w.crop((0, 0, 1200, 1400)).save("webb-grid.png")
# The model as the front camera sees it, on the plane through its middle, gridded in its own units.
g = np.fromfile("grid.bin", np.float32); nx, ny, nz = map(int, g[:3]); h = float(g[3]); lo = g[4:7]
s = np.fromfile("sdf.bin", np.float32).reshape(nz, ny, nx)
k, j, i = np.nonzero((s < 0) & (s > -h * 1.8))
p = lo + (np.stack([i, j, k], 1) + 0.5) * h
eye = np.array([-0.3, -17.5 - 205.0, 9.0])
f = 205.0 / (p[:, 1] - eye[1])
x = eye[0] + (p[:, 0] - eye[0]) * f; z = eye[2] + (p[:, 2] - eye[2]) * f
S, X0, Z1 = 16, -30, 50
img = np.zeros((1280, 960), np.uint8)
order = np.argsort(-p[:, 1])
shade = (90 + 150 * (1 - (p[:, 1] - p[:, 1].min()) / np.ptp(p[:, 1]))).astype(np.uint8)
px = ((x - X0) * S).astype(int); py = ((Z1 - z) * S).astype(int)
for dx in range(5):
    for dy in range(5):
        img[(py[order] + dy).clip(0, 1279), (px[order] + dx).clip(0, 959)] = shade[order]
m = Image.fromarray(img).convert("RGB"); d = ImageDraw.Draw(m)
for v in range(-30, 31, 5):
    d.line([((v - X0) * S, 0), ((v - X0) * S, 1280)], fill=(90, 90, 160)); d.text(((v - X0) * S + 3, 3), str(v), fill=(255, 255, 0))
for v in range(-30, 51, 5):
    d.line([(0, (Z1 - v) * S), (960, (Z1 - v) * S)], fill=(90, 90, 160)); d.text((3, (Z1 - v) * S + 3), str(v), fill=(255, 255, 0))
m.save("model-grid.png")
