"""Generate PWA icons: a gold crescent on the app's dark background.
Run from the project root: python3 scripts/make-icons.py
"""
from PIL import Image, ImageDraw

BG = (13, 16, 32)
GOLD = (217, 196, 138)
SS = 4  # supersampling for smooth edges


def crescent(size: int, moon_scale: float) -> Image.Image:
    n = size * SS
    img = Image.new("RGB", (n, n), BG)
    d = ImageDraw.Draw(img)
    r = n * moon_scale / 2
    cx = cy = n / 2
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=GOLD)
    r2 = r * 0.88
    ox, oy = cx + r * 0.42, cy - r * 0.22
    d.ellipse([ox - r2, oy - r2, ox + r2, oy + r2], fill=BG)
    return img.resize((size, size), Image.LANCZOS)


crescent(192, 0.62).save("public/icons/icon-192.png")
crescent(512, 0.62).save("public/icons/icon-512.png")
crescent(512, 0.46).save("public/icons/icon-maskable-512.png")  # inside the maskable safe zone
crescent(180, 0.62).save("public/icons/apple-touch-icon.png")
print("icons written")
