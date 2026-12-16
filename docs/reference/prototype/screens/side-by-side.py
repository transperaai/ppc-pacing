"""Puts an app screenshot next to its prototype reference shot, both labelled, for the PR walkthrough.

Usage: python3 docs/reference/prototype/screens/side-by-side.py <app.png> <prototype-shot-name> <out.png>
e.g.   python3 docs/reference/prototype/screens/side-by-side.py /tmp/team.png team docs/qa/layout/team.png
Both images are scaled to the same width and cropped to the same height (the shorter of the two,
at most 1400 px at 1440 wide), so the pair reads at a glance. Needs Pillow.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
W, MAX_H, GAP, BAR = 1440, 1400, 32, 56


def load(path):
    im = Image.open(path).convert("RGB")
    if im.width != W:
        im = im.resize((W, round(im.height * W / im.width)))
    return im


def font(size):
    for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/System/Library/Fonts/Helvetica.ttc"):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def main(app_path, proto_name, out_path):
    app = load(app_path)
    proto = load(os.path.join(HERE, proto_name if proto_name.endswith(".png") else proto_name + ".png"))
    h = min(MAX_H, max(app.height, proto.height))
    sheet = Image.new("RGB", (W * 2 + GAP, h + BAR), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    f = font(26)
    for i, (label, im) in enumerate((("App (preview)", app), ("Prototype v5", proto))):
        x = i * (W + GAP)
        d.text((x + 16, 14), label, fill=(60, 20, 30), font=f)
        sheet.paste(im.crop((0, 0, W, min(h, im.height))), (x, BAR))
    sheet.save(out_path)
    print(out_path)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
