# Builds the repeating crowd strip used behind the far goal (sprites/stand_tile.png) from stand_a.png:
# the middle of the stand (no end walls, no big floodlights) with the seam blended over 6 columns.
from PIL import Image
im = Image.open("public/assets/sprites/stand_a.png").convert("RGBA")
tile = im.crop((100, 0, 900, 300))
w, h = tile.size
px = tile.load()
for x in range(6):
    a = (x + 1) / 7
    for y in range(h):
        l = px[x, y]
        r = px[w - 6 + x, y]
        px[w - 6 + x, y] = tuple(int(r[i] * (1 - a) + l[i] * a) for i in range(4))
tile.save("public/assets/sprites/stand_tile.png")
