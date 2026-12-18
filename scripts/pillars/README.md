# Rebuilding public/pillars

Not part of the site's build. Needs Python with numpy, scipy and Pillow. Downloads, from a working folder:

- NASA's model without its base, as `positioned.stl`: https://stsci-opo.org/STScI-01HZ7NFEQ120WZD7YG39A15MSX.stl
- Webb's NIRCam picture, as `../pdl-img/webb.png`: https://stsci-opo.org/STScI-01GGF8H15VZ09MET9HFBRQX4S3.png

Then run, with `python3 -I` and the path to each script:

1. `voxel.py positioned.stl sdf.bin grid.bin`
2. `mark.py`
3. `warp.py`
4. `sheets.py`
5. `export.py <project>/public/pillars`
6. `detail.py <project>/public/pillars`
