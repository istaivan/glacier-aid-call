"""Native voxel icon, generated from authored shapes; no borrowed stock art."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
im = Image.new('RGBA', (32, 32), '#090c14')
d = ImageDraw.Draw(im)
d.polygon([(1, 21), (1, 16), (5, 16), (5, 12), (9, 12), (9, 7),
           (14, 7), (14, 3), (18, 3), (18, 7), (22, 7), (22, 12),
           (26, 12), (26, 16), (31, 16), (31, 21)], fill='#63858b')
d.polygon([(9, 12), (9, 7), (14, 7), (14, 3), (18, 3), (18, 7),
           (22, 7), (22, 12), (18, 12), (18, 9), (14, 9), (14, 12)], fill='#e9f2e9')
d.rectangle((4, 19, 27, 27), fill='#f3ead2')
d.rectangle((7, 15, 22, 23), fill='#f3ead2')
d.rectangle((5, 21, 26, 23), fill='#be4639')
d.rectangle((8, 16, 12, 20), fill='#537da0')
d.rectangle((14, 13, 17, 14), fill='#e8331f')
d.rectangle((18, 13, 21, 14), fill='#4d6ee0')
d.rectangle((6, 26, 10, 29), fill='#1b2329')
d.rectangle((22, 26, 26, 29), fill='#1b2329')
large = im.resize((256, 256), Image.Resampling.NEAREST)
large.save(root / 'desktop' / 'icon.ico', sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
large.save(root / 'desktop' / 'icon.png')
print('Native icon generated')
