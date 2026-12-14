"""Zones vestimentaires du personnage Sénégal, déduites du squelette (03B-bis, finalisation).

Chaque triangle est rattaché à l'os qui domine ses sommets (poids de skinning), puis tracé dans
l'atlas UV. On obtient ainsi, sans retouche manuelle, les zones torse / manches / short /
chaussettes / avant-bras / chaussures. Combinées à la couleur du texel, elles donnent :

  garments.png  R = maillot   G = liseré (col, poignets, bandes de short et de chaussettes)
                B = short     A = chaussettes
  shading.png   R = ombrage du tissu normalisé (÷2)   A = peau
  correction de l'atlas : traînée verte de l'avant-bras repeinte en peau.

Le motif sénégalais (écharpe, étoile) disparaît parce que tout texel « kit » du torse devient
« maillot » et que l'ombrage est normalisé par classe de couleur.
"""
from __future__ import annotations

import struct

from PIL import Image, ImageChops, ImageDraw, ImageFilter

TORSO = {'Spine', 'Spine01', 'Spine02', 'LeftShoulder', 'RightShoulder'}
ZONE = {  # nom d'os -> zone
    **{n: 'torso' for n in TORSO}, 'neck': 'collar', 'Head': 'head', 'head_end': 'head', 'headfront': 'head',
    'LeftArm': 'sleeve', 'RightArm': 'sleeve', 'LeftForeArm': 'forearm', 'RightForeArm': 'forearm',
    'LeftHand': 'forearm', 'RightHand': 'forearm', 'LeftUpLeg': 'shorts', 'RightUpLeg': 'shorts',
    'LeftLeg': 'socks', 'RightLeg': 'socks', 'LeftFoot': 'boots', 'RightFoot': 'boots', 'LeftToeBase': 'boots', 'RightToeBase': 'boots',
}
HEM_Y = 0.68  # triangles dominés par Hips : bas du maillot (la ceinture du short est cachée dessous)
THIGH_HEM_Y = 0.70  # triangles dominés par UpLeg au-dessus = pan du maillot qui recouvre les cuisses
COLLAR_Y = 1.10  # triangles dominés par Head sous ce niveau = col arrière
ORDER = ['torso', 'collar', 'sleeve', 'forearm', 'shorts', 'socks', 'head', 'boots']


def _accessor(g, blob, i):
    a = g['accessors'][i]
    v = g['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    fmt = {5126: 'f', 5121: 'B', 5123: 'H', 5125: 'I'}[a['componentType']]
    size = struct.calcsize(fmt)
    stride = v.get('byteStride', size * n)
    base = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return [struct.unpack_from('<' + fmt * n, blob, base + k * stride) for k in range(a['count'])]


def zone_maps(g, blob, size=1024):
    prim = g['meshes'][0]['primitives'][0]
    at = prim['attributes']
    pos = _accessor(g, blob, at['POSITION'])
    uv = _accessor(g, blob, at['TEXCOORD_0'])
    joints = _accessor(g, blob, at['JOINTS_0'])
    weights = _accessor(g, blob, at['WEIGHTS_0'])
    idx = [i[0] for i in _accessor(g, blob, prim['indices'])]
    names = [g['nodes'][j]['name'] for j in g['skins'][0]['joints']]
    dom = [names[joints[i][max(range(4), key=lambda k: weights[i][k])]] for i in range(len(pos))]
    layers = {z: Image.new('L', (size, size)) for z in ORDER}
    draws = {z: ImageDraw.Draw(im) for z, im in layers.items()}
    for t in range(0, len(idx), 3):
        tri = idx[t:t + 3]
        votes = [dom[i] for i in tri]
        bone = max(set(votes), key=votes.count)
        ymean = sum(pos[i][1] for i in tri) / 3
        if bone == 'Hips':
            zone = 'torso' if ymean > HEM_Y else 'shorts'
        elif bone in ('LeftUpLeg', 'RightUpLeg') and ymean > THIGH_HEM_Y:
            zone = 'torso'
        elif bone in ('Head', 'head_end', 'headfront') and ymean < COLLAR_Y:
            zone = 'collar'
        else:
            zone = ZONE.get(bone)
        if zone:
            draws[zone].polygon([(uv[i][0] * size, uv[i][1] * size) for i in tri], fill=255)
    # Combler les joints d'îlots UV (filtrage/mipmaps) sans écraser une zone déjà tracée.
    taken = Image.new('L', (size, size))
    final = {}
    for z in ORDER:
        own = ImageChops.subtract(layers[z], taken)
        final[z] = own
        taken = ImageChops.lighter(taken, own)
    for z in ORDER:
        grown = ImageChops.subtract(final[z].filter(ImageFilter.MaxFilter(7)), taken)
        final[z] = ImageChops.lighter(final[z], grown)
        taken = ImageChops.lighter(taken, grown)
    return final


def _classify(rgb):
    """'dark' | 'skin' | 'green' | 'yellow' | 'red' | 'other' (HSV heuristique, cf. build_senegal.kit_mask)."""
    r, g, b = rgb
    mx, mn = max(rgb), min(rgb)
    v = mx
    s = 0 if mx == 0 else (mx - mn) * 255 // mx
    if v < 60:
        return 'dark'
    if mx == mn:
        h = 0
    elif mx == r:
        h = (60 * (g - b) / (mx - mn)) % 360
    elif mx == g:
        h = 60 * (b - r) / (mx - mn) + 120
    else:
        h = 60 * (r - g) / (mx - mn) + 240
    if 10 <= h <= 38 and 70 <= s <= 215 and v >= 70:
        return 'skin'
    if s < 90:
        return 'other'
    if 75 <= h <= 175:
        return 'green'
    if 38 < h < 75:
        return 'yellow'
    if h < 10 or h > 330:
        return 'red'
    return 'other'


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def build_masks(base: Image.Image, zones: dict[str, Image.Image]):
    """base = atlas corrigé à la taille des zones. Renvoie (garments, shading, base_corrigée)."""
    W, H = base.size
    src = base.load()
    zp = {z: im.load() for z, im in zones.items()}
    cls = [[None] * W for _ in range(H)]
    sums = {}
    for y in range(H):
        for x in range(W):
            c = _classify(src[x, y])
            cls[y][x] = c
            acc = sums.setdefault(c, [0.0, 0])
            acc[0] += lum(src[x, y]); acc[1] += 1
    ref = {k: v[0] / max(1, v[1]) for k, v in sums.items()}
    ref_kit = ref.get('green', 100)
    # Contours bruns/sombres de l'ancienne écharpe : fins traits « peau » ou « sombre » dans les vêtements.
    # Une ouverture morphologique garde les vraies grandes zones de peau (encolure) et reclasse les traits fins.
    garment_zone = Image.new('L', (W, H))
    for z in ('torso', 'sleeve', 'shorts', 'socks'):
        garment_zone = ImageChops.lighter(garment_zone, zones[z])
    nonkit = Image.new('L', (W, H)); nk = nonkit.load()
    for y in range(H):
        for x in range(W):
            if cls[y][x] in ('skin', 'dark'):
                nk[x, y] = 255
    solid = nonkit.filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(7)).load()
    gz = garment_zone.load()
    # Ancien écusson (orange) : seule zone de « peau » à reclasser en tissu dans le torse.
    bx0, by0, bx1, by1 = (v * W / 2048 for v in (1464, 1040, 1636, 1326))
    in_badge = lambda x, y: bx0 <= x <= bx1 and by0 <= y <= by1
    for y in range(H):
        for x in range(W):
            if gz[x, y] > 127 and nk[x, y] and (not solid[x, y] or (in_badge(x, y) and cls[y][x] == 'skin')):
                cls[y][x] = 'other'
    garments = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    shading = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gp, sp = garments.load(), shading.load()
    streak = Image.new('L', (W, H))
    stp = streak.load()
    for y in range(H):
        for x in range(W):
            zone = next((z for z in ORDER if zp[z][x, y] > 127), None)
            c = cls[y][x]
            kit = c in ('green', 'yellow', 'red', 'other')
            if c == 'skin' and zone not in ('torso', 'shorts', 'boots'):
                sp[x, y] = (0, 0, 0, 255)
                continue
            if zone == 'forearm' and kit:
                stp[x, y] = 255  # traînée verte (artefact Meshy) : repeinte en peau
                continue
            if not kit or zone in (None, 'head', 'boots'):
                continue
            accent = c in ('yellow', 'red')
            if zone == 'torso':
                out = (255, 0, 0, 0)
            elif zone == 'collar':
                out = (0, 255, 0, 0)
            elif zone == 'sleeve':
                out = (0, 255, 0, 0) if accent else (255, 0, 0, 0)
            elif zone == 'shorts':
                out = (0, 255, 0, 0) if accent else (0, 0, 255, 0)
            else:  # socks
                out = (0, 255, 0, 0) if accent else (0, 0, 0, 255)
            gp[x, y] = out
            k = ref.get(c, ref_kit) or ref_kit
            sp[x, y] = (max(0, min(255, int(127.5 * lum(src[x, y]) / k))), 0, 0, 0)
    # Ombrage : on lisse les coups de pinceau de l'ancienne écharpe, on garde les plis.
    r, g_, b_, a = shading.split()
    r = r.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(1.6))
    shading = Image.merge('RGBA', (r, g_, b_, a))
    # Peindre la traînée de l'avant-bras avec la peau voisine (moyenne locale des texels peau).
    skin = a.point(lambda v: 255 if v > 127 else 0)
    blur_rgb = Image.composite(base, Image.new('RGB', base.size), skin).filter(ImageFilter.GaussianBlur(10))
    blur_m = skin.filter(ImageFilter.GaussianBlur(10))
    bp, mp = blur_rgb.load(), blur_m.load()
    fixed = base.copy()
    fp = fixed.load()
    s_px = streak.filter(ImageFilter.MaxFilter(3)).load()
    for y in range(H):
        for x in range(W):
            if s_px[x, y] and mp[x, y] > 8:
                m = mp[x, y] / 255
                fp[x, y] = tuple(min(255, int(bp[x, y][i] / m)) for i in range(3))
    shading.putalpha(ImageChops.lighter(shading.split()[3], streak))
    return garments, shading, fixed, streak
