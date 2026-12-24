#!/usr/bin/env python3
#makes the ~/ icons out of the site font
#writes favicon.svg, favicon.png and og.png
#
#needs a few packages so use a venv
#python3 -m venv /tmp/icons && /tmp/icons/bin/pip install fonttools brotli pillow
#/tmp/icons/bin/python tools/make_icons.py

import io
import os

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "fonts", "paper-mono.woff2")
IMAGES = os.path.join("files", "images") #where they go
MARK = "~/"
#~ sits low in this font, bump it up. same as .tilde in site.css
LIFT = {"~": 0.09375}
WEIGHT = 800
INK = (0x4c, 0x9e, 0xff) #--accent
PAPER = (0x00, 0x00, 0x00) #--bg

#how wide the ~/ is, the tiny one needs all the room it can get
FAVICON_SPAN = 0.84
OG_SPAN = 0.60


#the font at one weight
def static(weight):
    font = TTFont(FONT)
    return instantiateVariableFont(font, {"wght": weight}, inplace=True)


#the ~/ as an svg path and the box it fits in
def outlines(font):
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    names = [cmap[ord(c)] for c in MARK]

    path, bounds = SVGPathPen(glyphs), BoundsPen(glyphs)
    upm = font["head"].unitsPerEm
    x = 0
    for ch, name in zip(MARK, names):
        shift = (1, 0, 0, 1, x, LIFT.get(ch, 0) * upm)
        glyphs[name].draw(TransformPen(path, shift))
        glyphs[name].draw(TransformPen(bounds, shift))
        x += font["hmtx"][name][0]
    return path.getCommands(), bounds.bounds


#svg icon. icons can't load fonts so it has to be a shape
def write_svg(path, box, size=32):
    x0, y0, x1, y1 = box
    scale = size * FAVICON_SPAN / (x1 - x0)
    #fonts go up, svgs go down
    tx = size / 2 - (x0 + x1) / 2 * scale
    ty = size / 2 + (y0 + y1) / 2 * scale
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s} {s}">\n'
        '  <rect width="{s}" height="{s}" fill="#{paper}"/>\n'
        '  <path transform="translate({tx:.3f} {ty:.3f}) scale({k:.5f} -{k:.5f})"\n'
        '        d="{d}" fill="#{ink}"/>\n'
        "</svg>\n"
    ).format(s=size, paper="%02x%02x%02x" % PAPER, ink="%02x%02x%02x" % INK,
             tx=tx, ty=ty, k=scale, d=path)
    with open(os.path.join(ROOT, IMAGES, "favicon.svg"), "w", encoding="utf-8") as fh:
        fh.write(svg)


#png icon. draws it big and shrinks it so it stays smooth
def write_png(name, size, span, ttf):
    big = 2048
    em = big // 2
    face = ImageFont.truetype(io.BytesIO(ttf), em)
    mask = Image.new("L", (big * 2, big), 0)
    #one letter at a time so the ~ can move up
    #three quarters down or the bottom of the / gets cut off
    draw, x = ImageDraw.Draw(mask), big // 4
    for ch in MARK:
        draw.text((x, big * 3 // 4 - LIFT.get(ch, 0) * em), ch, font=face, fill=255, anchor="ls")
        x += face.getlength(ch)
    mask = mask.crop(mask.getbbox())

    width = int(round(size * span))
    height = max(1, int(round(width * mask.height / mask.width)))
    mask = mask.resize((width, height), Image.LANCZOS)

    out = Image.new("RGB", (size, size), PAPER)
    out.paste(Image.new("RGB", mask.size, INK),
              ((size - width) // 2, (size - height) // 2), mask)
    out.save(os.path.join(ROOT, IMAGES, name), optimize=True)


def main():
    font = static(WEIGHT)
    path, box = outlines(font)
    write_svg(path, box)

    #keeps the font in memory so it doesn't leave a file behind
    font.flavor = None
    buf = io.BytesIO()
    font.save(buf)
    write_png("favicon.png", 64, FAVICON_SPAN, buf.getvalue())
    write_png("og.png", 512, OG_SPAN, buf.getvalue())

    for f in ("favicon.svg", "favicon.png", "og.png"):
        print("  {:<12} {:>6,} bytes".format(
            f, os.path.getsize(os.path.join(ROOT, IMAGES, f))))


if __name__ == "__main__":
    main()
