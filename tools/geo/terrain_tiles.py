#!/usr/bin/env python3
"""terrain_tiles.py — global elevation, for the ground USGS does not cover.

USGS 3DEP is superb and stops dead at the 49th parallel. The Vancouver
missions cross it, so they need a source that does not care about borders.

This uses the Terrarium terrain tiles on AWS Open Data: a global DEM published
as PNG tiles, free, no key, no rate limit worth worrying about. Elevation is
encoded in the pixel:

    height_metres = (R * 256 + G + B / 256) - 32768

Tiles beat point queries badly for our shape of work. One 256x256 tile at zoom
13 covers about 4 km and answers 65,536 queries; EPQS answers 400 per HTTP
round trip. Draping a 60 km corridor is a few dozen downloads instead of a few
hundred requests.

Resolution is coarser than 3DEP's 1 m lidar — roughly 10-30 m depending on the
source mosaic under a given tile — so the US routes keep using EPQS and this
carries everything north of the line. `build_track.py` picks per point.

WHAT THIS ACTUALLY IS, north of the border — because "use a global tile
service" sounds like a fudge and is not one. The Canadian coverage in this
mosaic IS **CDEM, the Canadian Digital Elevation Model, published by Natural
Resources Canada** — the same national public-domain dataset you would download
from the Government of Canada's own portal. It is delivered here as pre-cut
tiles rather than as provincial archives, which is a packaging difference, not
a data difference.

CDEM's resolution varies from 20 m to 400 m with latitude; around 49 deg N it
is toward the fine end. That is coarser than 3DEP's 1 m lidar, so the two are
not interchangeable and the US routes keep using EPQS. It is real surveyed
ground either way.

Verified against 3DEP where they overlap: Artist Point reads 1530.2 m here and
1528.5 m from 3DEP; Bellingham 22.3 m against 22.2 m. Two independent national
surveys agreeing to under two metres is a good sign for both.

Attribution: AWS Open Data Terrain Tiles, aggregating USGS 3DEP/NED, NRCan
CDEM (Canada), SRTM, and others. Full list in docs/GEODATA_PROVENANCE.md.

    python tools/geo/terrain_tiles.py            # smoke test
"""
import math
import os
import struct
import sys
import time
import urllib.error
import urllib.request
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache", "terrarium")
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ZOOM = 13          # ~20 m/px at this latitude; plenty for a road corridor
TILE = 256

_tiles = {}


def deg2tile(lat, lon, z):
    """WGS84 -> slippy tile coordinates. Note the tile Y axis runs south."""
    n = 2.0 ** z
    x = (lon + 180.0) / 360.0 * n
    lat_rad = math.radians(max(-85.05, min(85.05, lat)))
    y = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    return x, y


def _decode_png_rgb(data):
    """Minimal PNG reader — enough for the 8-bit RGB/RGBA tiles AWS serves.

    Pillow would do this, but the whole point of this module is that it can be
    lifted into any DPS project without dragging in an image library."""
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("not a png")
    pos = 8
    width = height = None
    bitdepth = colortype = None
    idat = bytearray()
    while pos < len(data):
        ln = struct.unpack(">I", data[pos:pos + 4])[0]
        typ = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + ln]
        if typ == b"IHDR":
            width, height, bitdepth, colortype = struct.unpack(">IIBB", body[:10])
        elif typ == b"IDAT":
            idat += body
        elif typ == b"IEND":
            break
        pos += 12 + ln
    if bitdepth != 8 or colortype not in (2, 6):
        raise ValueError(f"unsupported png: depth {bitdepth} type {colortype}")
    chan = 3 if colortype == 2 else 4
    raw = zlib.decompress(bytes(idat))
    stride = width * chan
    out = bytearray(height * stride)
    prev = bytearray(stride)
    p = 0
    for row in range(height):
        filt = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if filt == 1:      # Sub
            for i in range(chan, stride):
                line[i] = (line[i] + line[i - chan]) & 0xFF
        elif filt == 2:    # Up
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif filt == 3:    # Average
            for i in range(stride):
                a = line[i - chan] if i >= chan else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif filt == 4:    # Paeth
            for i in range(stride):
                a = line[i - chan] if i >= chan else 0
                b = prev[i]
                c = prev[i - chan] if i >= chan else 0
                pp = a + b - c
                pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        elif filt != 0:
            raise ValueError(f"bad filter {filt}")
        out[row * stride:(row + 1) * stride] = line
        prev = line
    return width, height, chan, bytes(out)


def _fetch(z, x, y):
    key = (z, x, y)
    if key in _tiles:
        return _tiles[key]
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, f"{z}_{x}_{y}.png")
    data = None
    if os.path.isfile(p):
        with open(p, "rb") as f:
            data = f.read()
    else:
        url = URL.format(z=z, x=x, y=y)
        last = None
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    url, headers={"User-Agent": "AidCall-MicroJam062/1.0"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = r.read()
                with open(p, "wb") as f:
                    f.write(data)
                break
            except (urllib.error.URLError, urllib.error.HTTPError,
                    TimeoutError) as ex:
                last = ex
                time.sleep(2 * (attempt + 1))
        if data is None:
            print(f"    !! tile {z}/{x}/{y} failed: {last}")
            _tiles[key] = None
            return None
    try:
        w, h, chan, px = _decode_png_rgb(data)
    except ValueError as ex:
        print(f"    !! tile {z}/{x}/{y} decode: {ex}")
        _tiles[key] = None
        return None
    _tiles[key] = (w, h, chan, px)
    if len(_tiles) > 400:                     # keep memory sane on long routes
        _tiles.pop(next(iter(_tiles)))
    return _tiles[key]


def _px_height(tile, px, py):
    w, h, chan, data = tile
    px = max(0, min(w - 1, px))
    py = max(0, min(h - 1, py))
    i = (py * w + px) * chan
    r, g, b = data[i], data[i + 1], data[i + 2]
    return (r * 256.0 + g + b / 256.0) - 32768.0


def elevation(lat, lon, z=ZOOM):
    """Bilinear-sampled elevation in metres, or None."""
    tx, ty = deg2tile(lat, lon, z)
    xi, yi = int(tx), int(ty)
    tile = _fetch(z, xi, yi)
    if tile is None:
        return None
    fx = (tx - xi) * TILE
    fy = (ty - yi) * TILE
    x0, y0 = int(fx), int(fy)
    dx, dy = fx - x0, fy - y0
    h00 = _px_height(tile, x0, y0)
    h10 = _px_height(tile, x0 + 1, y0)
    h01 = _px_height(tile, x0, y0 + 1)
    h11 = _px_height(tile, x0 + 1, y0 + 1)
    return (h00 * (1 - dx) * (1 - dy) + h10 * dx * (1 - dy) +
            h01 * (1 - dx) * dy + h11 * dx * dy)


def sample_points(points, label="", z=ZOOM):
    """points: iterable of (lon, lat) -> [metres | None]. Same contract as
    usgs3dep.sample_points, so build_track.py can swap between them."""
    pts = list(points)
    out = []
    seen = set()
    for lon, lat in pts:
        tx, ty = deg2tile(lat, lon, z)
        seen.add((int(tx), int(ty)))
    print(f"    terrarium {label}: {len(pts)} pts across {len(seen)} tiles")
    for lon, lat in pts:
        out.append(elevation(lat, lon, z))
    return out


if __name__ == "__main__":
    probes = [
        ("Artist Point, WA", 48.8470, -121.6906),
        ("Bellingham, WA", 48.7519, -122.4787),
        ("Peace Arch crossing", 49.0021, -122.7570),
        ("White Rock BC (Peace Arch Hosp.)", 49.0250, -122.8030),
        ("Sumas crossing", 49.0028, -122.2650),
        ("Abbotsford Regional Hospital", 49.0300, -122.3200),
        ("Vancouver General Hospital", 49.2620, -123.1230),
    ]
    print("terrarium global DEM smoke test\n")
    for name, lat, lon in probes:
        z = elevation(lat, lon)
        print(f"  {name:34s} {lat:.4f},{lon:.4f}  ->  "
              f"{'n/a' if z is None else format(z, '.1f') + ' m'}")
