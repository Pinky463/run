# Draws the app icon ("plum stamp": a white route loop with a pink start dot on
# plum) as PNG files in public/icons/. Run from the project folder:
#   python3 scripts/make-icons.py
# Uses Pillow (PIL). The same drawing as SVG is in public/icons/icon.svg.
# The icon is a full square: iOS rounds the corners itself.

from PIL import Image, ImageDraw

PLUM = (0x4D, 0x0F, 0x49)
WHITE = (255, 255, 255)
PINK = (0xFF, 0x9F, 0xB0)

# The route in a 100 × 100 box: a start point, then cubic curves (two control points + end point).
START = (30, 70)
CURVES = [
    ((18, 64), (16, 48), (26, 40)),
    ((34, 33), (40, 40), (46, 34)),
    ((52, 27), (50, 18), (60, 16)),
    ((72, 14), (82, 24), (80, 36)),
    ((78, 46), (68, 46), (66, 54)),
    ((64, 63), (74, 66), (72, 74)),
    ((70, 82), (58, 84), (50, 80)),
    ((44, 77), (40, 75), (30, 70)),
]
LINE_WIDTH = 5.5  # in the 100 box
DOT_RADIUS = 7


def route_points(steps=40):
    """The route as many short straight pieces."""
    pts = [START]
    p0 = START
    for c1, c2, p3 in CURVES:
        for i in range(1, steps + 1):
            t = i / steps
            u = 1 - t
            pts.append(tuple(u**3 * p0[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t**3 * p3[k] for k in (0, 1)))
        p0 = p3
    return pts


def draw(size):
    big = size * 4  # draw 4× larger, then shrink: smooth edges
    s = big / 100
    img = Image.new('RGB', (big, big), PLUM)
    d = ImageDraw.Draw(img)
    pts = [(x * s, y * s) for x, y in route_points()]
    w = LINE_WIDTH * s
    d.line(pts, fill=WHITE, width=round(w), joint='curve')
    for x, y in pts:  # round ends and smooth corners
        d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=WHITE)
    cx, cy = START[0] * s, START[1] * s
    r = DOT_RADIUS * s
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=PINK)
    return img.resize((size, size), Image.LANCZOS)


for name, size in [('apple-touch-icon', 180), ('icon-192', 192), ('icon-512', 512)]:
    draw(size).save(f'public/icons/{name}.png', optimize=True)
    print('wrote', name, size)
