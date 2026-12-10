# -*- coding: utf-8 -*-
"""أيقونات التطبيق (PWA). بدون أي نص عربي، عشان تفضل واضحة بأي مقاس."""
import os
from PIL import Image, ImageDraw

OUT = "/downloads/elmnsy-uni/icons"
os.makedirs(OUT, exist_ok=True)

A = (124, 92, 255)     # #7c5cff
B = (47, 212, 255)     # #2fd4ff
BG = (11, 16, 32)      # #0b1020


def gradient(size):
    img = Image.new("RGB", (size, size), BG)
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2.0 * (size - 1))
            r = int(A[0] + (B[0] - A[0]) * t)
            g = int(A[1] + (B[1] - A[1]) * t)
            b = int(A[2] + (B[2] - A[2]) * t)
            px[x, y] = (r, g, b)
    return img


def rounded_mask(size, radius):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def draw_mark(img, size, scale=1.0):
    """عدسة بحث فوق ثلاث سطور (كتالوج مواد)."""
    d = ImageDraw.Draw(img, "RGBA")
    s = size * scale
    cx, cy = size / 2, size / 2 - size * 0.045 * scale
    r = s * 0.26
    w = max(2, int(s * 0.075))
    # العدسة
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 255), width=w)
    # المقبض
    hx1 = cx + r * 0.72
    hy1 = cy + r * 0.72
    hx2 = cx + r * 1.28
    hy2 = cy + r * 1.28
    d.line([hx1, hy1, hx2, hy2], fill=(255, 255, 255, 255), width=w + 2)
    d.ellipse([hx2 - w / 1.6, hy2 - w / 1.6, hx2 + w / 1.6, hy2 + w / 1.6], fill=(255, 255, 255, 255))
    # سطور جوّه العدسة
    lw = max(2, int(s * 0.045))
    for i, dy in enumerate((-0.09, 0.0, 0.09)):
        yy = cy + s * dy
        x1 = cx - r * 0.52
        x2 = cx + r * (0.5 if i != 2 else 0.18)
        d.line([x1, yy, x2, yy], fill=(255, 255, 255, 235), width=lw)


def build(size, path, maskable=False):
    img = gradient(size)
    draw_mark(img, size, 0.82 if maskable else 1.0)
    if maskable:
        # الحافة: خلفية داكنة عشان الأيقونة تتحصّن في أي قناع
        base = Image.new("RGB", (size, size), BG)
        mask = rounded_mask(size, int(size * 0.5))
        base.paste(img, (0, 0), mask)
        img = base
        out = img
    else:
        base = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        base.paste(img, (0, 0), rounded_mask(size, int(size * 0.22)))
        out = base
    out.save(path, "PNG", optimize=True)
    print(path, size)


build(192, os.path.join(OUT, "icon-192.png"))
build(512, os.path.join(OUT, "icon-512.png"))
build(512, os.path.join(OUT, "icon-maskable-512.png"), maskable=True)
build(180, os.path.join(OUT, "apple-touch-icon.png"))
