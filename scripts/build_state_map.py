"""Build SVG paths for the U.S. state map from a Census cartographic boundary file.

Usage:
    python scripts/build_state_map.py cb_2025_us_state_20m.zip [--out web/lib/us-state-shapes.ts]

Source: U.S. Census Bureau, 2025 cartographic boundary file, states, 1:20,000,000
https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_20m.zip
Census terms (file metadata): free to use; the Census Bureau must be credited.

Standard library only. Reads the .shp/.dbf inside the zip, projects with the
same composite Albers layout as d3-geo's geoAlbersUsa (Alaska and Hawaii moved
below the lower 48), simplifies, and writes a TypeScript module.
50 states + DC only; territories are listed in a table on the page instead.
"""

import argparse
import math
import struct
import sys
import zipfile
from pathlib import Path

# geoAlbersUsa parameters (d3-geo), viewBox 975 x 610.
K, TX, TY = 1070.0, 480.0, 250.0
WIDTH, HEIGHT = 975, 610
TOLERANCE = 0.25    # Douglas-Peucker tolerance in output pixels
MIN_RING_SIZE = 0.8  # drop rings whose bbox is smaller than this (px)
NOT_ON_MAP = {"60", "66", "69", "72", "78"}  # AS, GU, MP, PR, VI
EXPECTED_STATES = 51


class ConicEqualArea:
    """Albers equal-area conic, spherical, as in d3-geo."""

    def __init__(self, rotate, center, parallels, scale, translate):
        self.rot = math.radians(rotate)
        p0, p1 = (math.radians(p) for p in parallels)
        sy0 = math.sin(p0)
        self.n = (sy0 + math.sin(p1)) / 2
        self.c = 1 + sy0 * (2 * self.n - sy0)
        self.r0 = math.sqrt(self.c) / self.n
        self.k = scale
        cx, cy = self.raw(math.radians(center[0]), math.radians(center[1]))
        self.dx = translate[0] - scale * cx
        self.dy = translate[1] + scale * cy

    def raw(self, lam, phi):
        r = math.sqrt(self.c - 2 * self.n * math.sin(phi)) / self.n
        return r * math.sin(lam * self.n), self.r0 - r * math.cos(lam * self.n)

    def __call__(self, lon, lat):
        lam = math.radians(lon) + self.rot
        lam = (lam + math.pi) % (2 * math.pi) - math.pi  # wrap the Aleutians
        x, y = self.raw(lam, math.radians(lat))
        return self.dx + self.k * x, self.dy - self.k * y


LOWER48 = ConicEqualArea(96, (-0.6, 38.7), (29.5, 45.5), K, (TX, TY))
ALASKA = ConicEqualArea(154, (-2, 58.5), (55, 65), 0.35 * K, (TX - 0.307 * K, TY + 0.201 * K))
HAWAII = ConicEqualArea(157, (-3, 19.9), (8, 18), K, (TX - 0.205 * K, TY + 0.212 * K))
PROJECTION = {"02": ALASKA, "15": HAWAII}


def read_dbf(data: bytes) -> list[dict]:
    count, header_len, record_len = struct.unpack("<IHH", data[4:12])
    fields, pos = [], 32
    while data[pos] != 0x0D:
        name = data[pos:pos + 11].split(b"\0")[0].decode()
        fields.append((name, data[pos + 16]))
        pos += 32
    rows = []
    for i in range(count):
        rec = data[header_len + i * record_len: header_len + (i + 1) * record_len]
        if rec[:1] == b"*":
            continue
        row, off = {}, 1
        for name, size in fields:
            row[name] = rec[off:off + size].decode("utf-8").strip()
            off += size
        rows.append(row)
    return rows


def read_shp(data: bytes) -> list[list[list[tuple[float, float]]]]:
    """Polygons as lists of rings of (lon, lat)."""
    shapes, pos = [], 100
    while pos < len(data):
        _, words = struct.unpack(">ii", data[pos:pos + 8])
        content = data[pos + 8: pos + 8 + words * 2]
        pos += 8 + words * 2
        shape_type = struct.unpack("<i", content[:4])[0]
        if shape_type != 5:
            raise SystemExit(f"expected polygon shapes (5), got {shape_type}")
        n_parts, n_points = struct.unpack("<ii", content[36:44])
        parts = list(struct.unpack(f"<{n_parts}i", content[44:44 + 4 * n_parts])) + [n_points]
        pts = struct.unpack(f"<{2 * n_points}d", content[44 + 4 * n_parts: 44 + 4 * n_parts + 16 * n_points])
        coords = list(zip(pts[0::2], pts[1::2]))
        shapes.append([coords[parts[i]:parts[i + 1]] for i in range(n_parts)])
    return shapes


def simplify(points, tol):
    """Douglas-Peucker, iterative."""
    if len(points) < 4:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy)
        best, idx = 0.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dx * (ay - py) - dy * (ax - px)) / norm if norm else math.hypot(px - ax, py - ay)
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(points, keep) if k]


def ring_path(ring) -> str:
    pts = [f"{x:.1f},{y:.1f}" for x, y in ring]
    dedup = [p for i, p in enumerate(pts) if i == 0 or p != pts[i - 1]]
    if len(dedup) > 1 and dedup[-1] == dedup[0]:
        dedup.pop()
    return "M" + "L".join(dedup) + "Z" if len(dedup) >= 3 else ""


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("zip", type=Path)
    ap.add_argument("--out", type=Path, default=Path("web/lib/us-state-shapes.ts"))
    args = ap.parse_args()

    z = zipfile.ZipFile(args.zip)
    stem = next(n[:-4] for n in z.namelist() if n.endswith(".shp"))
    rows = read_dbf(z.read(stem + ".dbf"))
    shapes = read_shp(z.read(stem + ".shp"))
    if len(rows) != len(shapes):
        raise SystemExit("dbf and shp record counts differ")

    states = []
    for row, polygon in zip(rows, shapes):
        fips = row["STATEFP"]
        if fips in NOT_ON_MAP:
            continue
        project = PROJECTION.get(fips, LOWER48)
        paths = []
        for ring in polygon:
            xy = [project(lon, lat) for lon, lat in ring]
            xs, ys = [p[0] for p in xy], [p[1] for p in xy]
            if max(xs) - min(xs) < MIN_RING_SIZE and max(ys) - min(ys) < MIN_RING_SIZE:
                continue
            if min(xs) < 0 or max(xs) > WIDTH or min(ys) < 0 or max(ys) > HEIGHT:
                raise SystemExit(f"{row['NAME']} falls outside the {WIDTH}x{HEIGHT} viewBox")
            paths.append(ring_path(simplify(xy, TOLERANCE)))
        d = "".join(p for p in paths if p)
        if not d:
            raise SystemExit(f"{row['NAME']} has no drawable ring")
        states.append((fips, row["STUSPS"], row["NAME"], d))

    if len(states) != EXPECTED_STATES:
        raise SystemExit(f"expected {EXPECTED_STATES} states + DC, got {len(states)}")
    states.sort(key=lambda s: s[2])

    # Fit the viewBox to the drawn shapes, 2px padding.
    nums = [float(v) for *_, d in states for v in d.replace("M", " ").replace("L", " ")
            .replace("Z", " ").replace(",", " ").split()]
    xs, ys = nums[0::2], nums[1::2]
    x0, y0 = math.floor(min(xs)) - 2, math.floor(min(ys)) - 2
    view_box = f"{x0} {y0} {math.ceil(max(xs)) + 2 - x0} {math.ceil(max(ys)) + 2 - y0}"

    lines = [
        f"// Generated by scripts/build_state_map.py from {stem}. Do not edit.",
        "// Source: U.S. Census Bureau, cartographic boundary file (states, 1:20,000,000).",
        "// Census terms: free to use; credit the U.S. Census Bureau as the source.",
        "",
        "export type StateShape = { fips: string; usps: string; name: string; d: string };",
        "",
        f'export const US_MAP_VIEWBOX = "{view_box}";',
        f'export const US_MAP_SOURCE = "U.S. Census Bureau, {stem}";',
        "",
        "export const US_STATE_SHAPES: StateShape[] = [",
    ]
    for fips, usps, name, d in states:
        lines.append(f'  {{ fips: "{fips}", usps: "{usps}", name: "{name}", d: "{d}" }},')
    lines.append("];")
    args.out.write_text("\n".join(lines) + "\n")
    print(f"wrote {args.out}: {len(states)} shapes, {args.out.stat().st_size:,} bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
