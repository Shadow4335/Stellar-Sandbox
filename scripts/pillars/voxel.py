import sys, numpy as np
from scipy import ndimage
raw = np.fromfile(sys.argv[1], dtype=np.uint8)
n = int(raw[80:84].view(np.uint32)[0])
rec = np.frombuffer(raw[84:84 + n * 50].tobytes(), dtype=np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]))
v = rec["v"].astype(np.float64)
h, pad = 0.3, 5.0
lo = v.reshape(-1, 3).min(0) - pad; hi = v.reshape(-1, 3).max(0) + pad
nx, ny, nz = (np.ceil((hi - lo) / h)).astype(int)
# Rays along y (depth): each crossing flips inside and outside.
flips = np.zeros((nz, ny + 1, nx), np.int32)
g = (v - lo) / h - 0.5
g[..., 0] += 1.3e-4; g[..., 2] += 0.7e-4
for t in g:
    x, y, z = t[:, 0], t[:, 1], t[:, 2]
    i0, i1 = int(np.ceil(x.min())), int(np.floor(x.max()))
    k0, k1 = int(np.ceil(z.min())), int(np.floor(z.max()))
    if i1 < i0 or k1 < k0:
        continue
    den = (z[1] - z[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (z[0] - z[2])
    if abs(den) < 1e-12:
        continue
    for i in range(i0, i1 + 1):
        for k in range(k0, k1 + 1):
            a = ((z[1] - z[2]) * (i - x[2]) + (x[2] - x[1]) * (k - z[2])) / den
            b = ((z[2] - z[0]) * (i - x[2]) + (x[0] - x[2]) * (k - z[2])) / den
            c = 1 - a - b
            if a >= 0 and b >= 0 and c >= 0:
                j = min(ny, max(0, int(np.ceil(a * y[0] + b * y[1] + c * y[2]))))
                flips[k, j, i] += 1
inside = (np.cumsum(flips, axis=1)[:, :ny, :] % 2) == 1
odd = int((flips.sum(axis=1) % 2 == 1).sum())
sdf = (ndimage.distance_transform_edt(~inside) - ndimage.distance_transform_edt(inside)) * h
sdf.astype(np.float32).tofile(sys.argv[2])
np.array([nx, ny, nz, h, *lo], np.float32).tofile(sys.argv[3])
print("grid", nx, ny, nz, "filled", int(inside.sum()), "leaky columns", odd, "lo", lo.round(2))
