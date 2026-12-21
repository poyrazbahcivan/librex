"""Converts ASCII PBM frames from test_render to PNG (2x, panel-like grey border) with only the standard library."""
import struct, sys, zlib

def png(path, rows, w, h):
    raw = b"".join(b"\x00" + bytes(r) for r in rows)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))

for src in sys.argv[1:]:
    lines = open(src).read().split("\n")
    w, h = map(int, lines[1].split())
    bits = [[1 if ch == "1" else 0 for ch in lines[2 + y]] for y in range(h)]
    s, pad = 2, 16
    rows = []
    for y in range(-pad, h * s + pad):
        row = []
        for x in range(-pad, w * s + pad):
            inside = 0 <= x < w * s and 0 <= y < h * s
            row.append((20 if bits[y // s][x // s] else 248) if inside else 205)
        rows.append(row)
    png(src[:-4] + ".png", rows, w * s + 2 * pad, h * s + 2 * pad)
    print("wrote", src[:-4] + ".png")
