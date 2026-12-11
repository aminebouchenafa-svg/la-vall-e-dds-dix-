"""Génère public/fond/vallee.svg : illustration originale de la vallée (fond de l'application)."""
import math, random
random.seed(10)
W, H = 1600, 1000
o = []
add = o.append
add(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">')
add('''<defs>
<linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="#0d0a1c"/><stop offset=".45" stop-color="#2a1f4a"/><stop offset=".72" stop-color="#4a3566"/><stop offset="1" stop-color="#1a2a33"/>
</linearGradient>
<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3d0" stop-opacity=".55"/><stop offset=".35" stop-color="#e8c98a" stop-opacity=".18"/><stop offset="1" stop-color="#e8c98a" stop-opacity="0"/></radialGradient>
<radialGradient id="lune" cx=".42" cy=".4" r=".6"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e9dcc0"/></radialGradient>
<linearGradient id="m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4f7a"/><stop offset="1" stop-color="#2c2640"/></linearGradient>
<linearGradient id="m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3358"/><stop offset="1" stop-color="#1d1a2c"/></linearGradient>
<linearGradient id="m3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#232037"/><stop offset="1" stop-color="#14121f"/></linearGradient>
<linearGradient id="eau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb8d8" stop-opacity=".75"/><stop offset="1" stop-color="#2d5a6e" stop-opacity=".9"/></linearGradient>
<radialGradient id="feu" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd98a"/><stop offset=".3" stop-color="#f2a93b" stop-opacity=".7"/><stop offset="1" stop-color="#f2a93b" stop-opacity="0"/></radialGradient>
<filter id="flou"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="flou2"><feGaussianBlur stdDeviation="4"/></filter>
</defs>''')
add(f'<rect width="{W}" height="{H}" fill="url(#ciel)"/>')
# Étoiles
for _ in range(260):
    x, y = random.uniform(0, W), random.uniform(0, H * .55)
    r = random.choice([.6, .8, 1, 1.2, 1.6])
    add(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="#fff" opacity="{random.uniform(.25, .9):.2f}"/>')
# Lune
add('<circle cx="1180" cy="190" r="260" fill="url(#halo)"/>')
add('<circle cx="1180" cy="190" r="74" fill="url(#lune)"/>')
add('<g fill="#d8c8a8" opacity=".5"><circle cx="1160" cy="175" r="12"/><circle cx="1203" cy="214" r="8"/><circle cx="1192" cy="160" r="5"/></g>')

def ridge(base, amp, step, seed, jag=1.0):
    random.seed(seed)
    pts = []
    x = -20
    y = base
    while x <= W + 40:
        y = base - amp * (0.5 + 0.5 * math.sin(x / 210 + seed)) * random.uniform(.55, 1.0) * jag
        pts.append((x, y))
        x += step * random.uniform(.6, 1.4)
    return pts

def poly(pts, fill, extra=''):
    d = 'M' + ' L'.join(f'{x:.0f},{y:.0f}' for x, y in pts) + f' L{W + 40},{H} L-20,{H} Z'
    add(f'<path d="{d}" fill="{fill}" {extra}/>')

# Montagnes lointaines (le Col) avec neige
far = ridge(560, 300, 90, 3, 1.1)
poly(far, 'url(#m1)')
for (x1, y1), (x2, y2), (x3, y3) in zip(far, far[1:], far[2:]):
    if y2 < y1 and y2 < y3 and y2 < 380:
        add(f'<path d="M{x2 - 38:.0f},{y2 + 46:.0f} L{x2:.0f},{y2:.0f} L{x2 + 40:.0f},{y2 + 50:.0f} L{x2 + 18:.0f},{y2 + 40:.0f} L{x2 + 4:.0f},{y2 + 54:.0f} L{x2 - 14:.0f},{y2 + 38:.0f} Z" fill="#e9eef8" opacity=".85"/>')
# Brume
add('<ellipse cx="500" cy="560" rx="700" ry="60" fill="#b8a8d8" opacity=".22" filter="url(#flou)"/>')
add('<ellipse cx="1250" cy="590" rx="600" ry="50" fill="#a9c8d8" opacity=".2" filter="url(#flou)"/>')
# Collines moyennes
mid = ridge(690, 170, 70, 7)
poly(mid, 'url(#m2)')
# Ruines sur la colline de gauche
rx, ry = 300, 560
add(f'<g fill="#1b1828" opacity=".95">'
    f'<rect x="{rx}" y="{ry - 120}" width="34" height="140"/>'
    f'<path d="M{rx - 6},{ry - 120} L{rx + 17},{ry - 160} L{rx + 40},{ry - 120} Z"/>'
    f'<rect x="{rx + 50}" y="{ry - 70}" width="22" height="90"/>'
    f'<rect x="{rx + 88}" y="{ry - 48}" width="20" height="68"/>'
    f'<path d="M{rx + 50},{ry - 70} Q{rx + 80},{ry - 100} {rx + 108},{ry - 48} L{rx + 100},{ry - 48} Q{rx + 80},{ry - 84} {rx + 58},{ry - 64} Z"/>'
    f'<rect x="{rx - 40}" y="{ry - 30}" width="16" height="50"/></g>')
add(f'<rect x="{rx + 12}" y="{ry - 96}" width="10" height="16" rx="5" fill="#f2c46b" opacity=".85"/>')
# Forteresse sur la crête de droite
fx, fy = 1380, 590
add(f'<g fill="#1b1828"><rect x="{fx}" y="{fy - 90}" width="70" height="110"/><rect x="{fx - 26}" y="{fy - 130}" width="30" height="150"/>'
    f'<rect x="{fx + 66}" y="{fy - 120}" width="28" height="140"/>'
    + ''.join(f'<rect x="{fx - 26 + i * 10}" y="{fy - 140}" width="6" height="10"/>' for i in range(3))
    + ''.join(f'<rect x="{fx + 66 + i * 10}" y="{fy - 130}" width="6" height="10"/>' for i in range(3)) + '</g>')
for dx, dy in [(-14, -100), (80, -86), (30, -60)]:
    add(f'<rect x="{fx + dx}" y="{fy + dy}" width="7" height="11" rx="3" fill="#f2c46b" opacity=".9"/>')
# Vallée : rivière sinueuse
add('<path d="M760,640 C700,700 880,740 780,800 C690,860 900,900 820,1000 L1060,1000 C1120,900 900,860 1000,800 C1090,740 880,700 900,640 Z" fill="url(#eau)" opacity=".85"/>')
add('<path d="M800,680 C780,720 900,740 840,790" stroke="#e8f4ff" stroke-width="2" fill="none" opacity=".35"/>')
add('<path d="M930,860 C900,900 980,930 950,980" stroke="#e8f4ff" stroke-width="2" fill="none" opacity=".3"/>')
# Reflet de lune sur l'eau
add('<ellipse cx="880" cy="900" rx="40" ry="8" fill="#fff6d8" opacity=".35" filter="url(#flou2)"/>')
# Collines proches gauche et droite
random.seed(21)
left = [(-20, 700), (150, 650), (330, 700), (520, 720), (700, 760), (790, 860), (760, 1000), (-20, 1000)]
right = [(980, 1000), (1010, 860), (1100, 760), (1260, 720), (1420, 690), (1620, 650), (1620, 1000)]
for pts in (left, right):
    add('<path d="M' + ' L'.join(f'{x},{y}' for x, y in pts) + ' Z" fill="url(#m3)"/>')
# Pont à trois arches (le Gué)
bx, by = 760, 720
add(f'<path d="M{bx - 20},{by} L{bx + 170},{by} L{bx + 170},{by + 26} '
    f'Q{bx + 145},{by + 4} {bx + 120},{by + 26} Q{bx + 95},{by + 4} {bx + 70},{by + 26} Q{bx + 45},{by + 4} {bx + 20},{by + 26} Q{bx},{by + 8} {bx - 20},{by + 26} Z" fill="#2a2438"/>')
add(f'<rect x="{bx - 20}" y="{by - 6}" width="190" height="6" fill="#3a3350"/>')
# Forêt de sapins sur les deux rives
def sapin(x, y, h, c):
    add(f'<path d="M{x:.0f},{y - h:.0f} L{x + h * .28:.0f},{y - h * .45:.0f} L{x + h * .16:.0f},{y - h * .45:.0f} L{x + h * .36:.0f},{y:.0f} L{x - h * .36:.0f},{y:.0f} L{x - h * .16:.0f},{y - h * .45:.0f} L{x - h * .28:.0f},{y - h * .45:.0f} Z" fill="{c}"/>')
random.seed(5)
for i in range(70):
    side = i % 2
    x = random.uniform(-20, 700) if side == 0 else random.uniform(1080, 1640)
    base = 760 + random.uniform(0, 240)
    h = 50 + (base - 760) * .45 + random.uniform(-10, 20)
    sapin(x, base, h, random.choice(['#121521', '#151a24', '#10131c', '#182026']))
# Dix lumières : les dix familles de la vallée
lights = [(210, 720), (420, 760), (560, 820), (640, 900), (330, 880), (1130, 790), (1250, 760), (1350, 860), (1480, 800), (1200, 930)]
for x, y in lights:
    add(f'<circle cx="{x}" cy="{y}" r="26" fill="url(#feu)" opacity=".75"/>')
    add(f'<rect x="{x - 9}" y="{y - 6}" width="18" height="14" fill="#1a1622"/><path d="M{x - 12},{y - 6} L{x},{y - 18} L{x + 12},{y - 6} Z" fill="#1a1622"/>')
    add(f'<rect x="{x - 3}" y="{y - 2}" width="6" height="7" fill="#ffd27a"/>')
# Brume basse
add('<ellipse cx="800" cy="960" rx="900" ry="70" fill="#c8b8e8" opacity=".12" filter="url(#flou)"/>')
add('</svg>')
open('public/fond/vallee.svg', 'w').write('\n'.join(o))
