"""Mission 03B-bis : préparation reproductible du personnage Sénégal (Higgsfield/Meshy).

Entrée  : private-assets/senegal-original.glb (jamais modifié, SHA-256 vérifié).
Sorties : private-assets/senegal-hd.glb, senegal-match.glb, senegal-kitmask.png + aperçus.
Le dossier private-assets/ est ignoré par Git : rien n'est publié tant que les droits
d'utilisation ne sont pas confirmés.

Exécution (depuis la racine du worktree, Pillow vendu localement par Codex) :
  PYTHONPATH=private-assets/pylib python3 tools/03bbis/build_senegal.py
"""
from __future__ import annotations

import hashlib
import io
import json
import struct
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from garments import build_masks, zone_maps

ROOT = Path('private-assets')
SRC = ROOT / 'senegal-original.glb'
SRC_SHA = '9e7eefcca18cf50fc8a02b78e77cb707880a5ce8a1dc54cac0b7e03ee197790c'

# --- GLB I/O ---------------------------------------------------------------

def read_glb(path: Path):
    b = path.read_bytes()
    magic, version, length = struct.unpack_from('<III', b)
    assert magic == 0x46546C67 and version == 2 and length == len(b)
    jl = struct.unpack_from('<I', b, 12)[0]
    g = json.loads(b[20:20 + jl])
    bl = struct.unpack_from('<I', b, 20 + jl)[0]
    blob = b[28 + jl:28 + jl + bl]
    return g, blob


def view_bytes(g, blob, i):
    v = g['bufferViews'][i]
    o = v.get('byteOffset', 0)
    return blob[o:o + v['byteLength']]


def write_glb(path: Path, g, views: list[bytes]):
    """views[i] = bytes for bufferView i (None = drop). Rebuilds a compact buffer."""
    remap, new_views, out = {}, [], bytearray()
    for i, data in enumerate(views):
        if data is None:
            continue
        out += b'\0' * ((-len(out)) % 4)
        v = dict(g['bufferViews'][i])
        v['byteOffset'] = len(out)
        v['byteLength'] = len(data)
        out += data
        remap[i] = len(new_views)
        new_views.append(v)
    out += b'\0' * ((-len(out)) % 4)
    g['bufferViews'] = new_views
    for a in g.get('accessors', []):
        if 'bufferView' in a:
            a['bufferView'] = remap[a['bufferView']]
    for im in g.get('images', []):
        im['bufferView'] = remap[im['bufferView']]
    g['buffers'] = [{'byteLength': len(out)}]
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    path.write_bytes(struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js
                     + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
    return total

# --- Texture corrections -----------------------------------------------------

# Coordinates are in the 2048² source atlas (shared UVs for colour and normals).
BADGE = (1474, 1050, 1626, 1316)          # invented oval "badge" with illegible text, back of jersey
SHORTS = (640, 815, 776, 972)             # mirrored "01" + stray symbol, back of shorts
FRONT10 = (750, 1932, 846, 2010)          # small upright "10", front of shorts (left leg)


def ellipse_mask(size, box, blur):
    m = Image.new('L', size)
    ImageDraw.Draw(m).ellipse(box, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur))


def rect_mask(size, box, blur):
    m = Image.new('L', size)
    ImageDraw.Draw(m).rounded_rectangle(box, radius=10, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur))


def tile_fill(src: Image.Image, target_box, sample_box):
    """Fill target_box by tiling an unmarked strip of the same fabric."""
    fill = src.copy()
    sx0, sy0, sx1, sy1 = sample_box
    tile = src.crop(sample_box)
    x0, y0, x1, y1 = target_box
    for y in range(y0, y1, sy1 - sy0):
        for x in range(x0, x1, sx1 - sx0):
            fill.paste(tile, (x, y))
    return fill


def fix_basecolor(img: Image.Image) -> Image.Image:
    out = img.copy()
    # Badge: clean green fabric next to the oval (verified free of print).
    fill = tile_fill(img, (BADGE[0] - 20, BADGE[1] - 20, BADGE[2] + 20, BADGE[3] + 20), (1628, 1120, 1660, 1275))
    fill = fill.filter(ImageFilter.GaussianBlur(3.5))
    out.paste(fill, (0, 0), ellipse_mask(img.size, BADGE, 5))
    # Shorts: clean green, then the original "10" in Senegal yellow (number becomes a runtime decal later).
    fill = tile_fill(img, (SHORTS[0] - 15, SHORTS[1] - 15, SHORTS[2] + 15, SHORTS[3] + 15), (765, 818, 795, 878))
    out.paste(fill, (0, 0), rect_mask(img.size, SHORTS, 6))
    # Front number: clean green from just left of it (becomes a second runtime decal).
    fill = tile_fill(img, (FRONT10[0] - 10, FRONT10[1] - 10, FRONT10[2] + 10, FRONT10[3] + 10), (700, 1905, 750, 1930))
    out.paste(fill.filter(ImageFilter.GaussianBlur(1.5)), (0, 0), rect_mask(img.size, FRONT10, 5))
    return out


def draw_number(img: Image.Image, number: str, colour=(245, 214, 58)) -> Image.Image:
    out = img.copy()
    font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 75)
    layer = Image.new('RGBA', (150, 145))
    d = ImageDraw.Draw(layer)
    w = d.textlength(number, font=font)
    d.text(((150 - w) / 2, 19), number, font=font, fill=colour + (255,))
    layer = layer.rotate(6, resample=Image.Resampling.BICUBIC)
    out.paste(layer, (645, 820), layer)
    return out


def fix_normal(img: Image.Image) -> Image.Image:
    flat = Image.new('RGB', img.size, (128, 128, 255))
    out = img.copy()
    out.paste(flat, (0, 0), ellipse_mask(img.size, (BADGE[0] - 6, BADGE[1] - 6, BADGE[2] + 6, BADGE[3] + 6), 6))
    out.paste(flat, (0, 0), rect_mask(img.size, SHORTS, 6))
    out.paste(flat, (0, 0), rect_mask(img.size, FRONT10, 5))
    return out


def kit_mask(base: Image.Image):
    """RGBA mask. R = kit primary (green), G = kit secondary (yellow), B = kit accent (red), A = skin.
    Hair, eyes, teeth, boot soles stay 0 (= untouched). Heuristic hue classification; boots share
    yellow/red with the kit and are therefore recoloured too (accepted, documented).
    Also returns the mean linear-ish sRGB colour of each class (reference for luminance-preserving tint)."""
    hsv = base.convert('HSV')
    h, s, v = hsv.split()
    hp, sp, vp, rgb = h.load(), s.load(), v.load(), base.load()
    W, H = base.size
    m = Image.new('RGBA', base.size, (0, 0, 0, 0))
    mp = m.load()
    sums = {k: [0, 0, 0, 0] for k in 'gyrs'}
    for y in range(H):
        for x in range(W):
            hh, ss, vv = hp[x, y], sp[x, y], vp[x, y]
            deg = hh * 360 / 255
            k = None
            if ss >= 110 and vv >= 60:
                if 85 <= deg <= 170:
                    k, px = 'g', (255, 0, 0, 0)
                elif 42 <= deg < 70 and ss > 150:
                    k, px = 'y', (0, 255, 0, 0)
                elif (deg < 8 or deg > 345) and ss > 170:
                    k, px = 'r', (0, 0, 255, 0)
            if k is None and 10 <= deg <= 38 and 70 <= ss <= 215 and vv >= 70:
                k, px = 's', (0, 0, 0, 255)
            if k:
                mp[x, y] = px
                c = rgb[x, y]
                acc = sums[k]
                acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 1
    refs = {k: [round(a[i] / max(1, a[3]) / 255, 4) for i in range(3)] for k, a in sums.items()}
    return m.filter(ImageFilter.MedianFilter(3)), refs


def jpeg(img: Image.Image, size: int, quality: int) -> bytes:
    if img.size != (size, size):
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.convert('RGB').save(buf, 'JPEG', quality=quality, subsampling=0 if quality >= 90 else 2, optimize=True)
    return buf.getvalue()


def png(img: Image.Image, size: int) -> bytes:
    if img.size != (size, size):
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, 'PNG', optimize=True)
    return buf.getvalue()

# --- Build -------------------------------------------------------------------

def build(variant: str, base_size: int, normal_size: int, base_img, normal_img):
    g, blob = read_glb(SRC)
    views: list[bytes | None] = [view_bytes(g, blob, i) for i in range(len(g['bufferViews']))]
    mat = g['materials'][0]
    pbr = mat['pbrMetallicRoughness']
    # Metallic-roughness atlas is uniform (G≈153±14, B≈0): replace by constants, drop the texture.
    mr_tex = pbr.pop('metallicRoughnessTexture')['index']
    pbr['metallicFactor'] = 0.0
    pbr['roughnessFactor'] = round(153 / 255, 3)
    base_img_idx = g['textures'][pbr['baseColorTexture']['index']]['source']
    normal_img_idx = g['textures'][mat['normalTexture']['index']]['source']
    mr_img_idx = g['textures'][mr_tex]['source']
    views[g['images'][base_img_idx]['bufferView']] = jpeg(base_img, base_size, 90)
    g['images'][base_img_idx]['mimeType'] = 'image/jpeg'
    views[g['images'][normal_img_idx]['bufferView']] = jpeg(normal_img, normal_size, 92)
    g['images'][normal_img_idx]['mimeType'] = 'image/jpeg'
    views[g['images'][mr_img_idx]['bufferView']] = None
    # Remove MR image/texture and reindex the remaining ones.
    keep_imgs = [i for i in range(len(g['images'])) if i != mr_img_idx]
    img_map = {old: new for new, old in enumerate(keep_imgs)}
    g['images'] = [g['images'][i] for i in keep_imgs]
    keep_tex = [i for i in range(len(g['textures'])) if i != mr_tex]
    tex_map = {old: new for new, old in enumerate(keep_tex)}
    g['textures'] = [dict(g['textures'][i], source=img_map[g['textures'][i]['source']]) for i in keep_tex]
    pbr['baseColorTexture']['index'] = tex_map[pbr['baseColorTexture']['index']]
    mat['normalTexture']['index'] = tex_map[mat['normalTexture']['index']]
    # The single 1-frame "clip0" is a static bind pose: drop it (motions are authored at runtime).
    for a in g.pop('animations', []):
        for s in a['samplers']:
            for acc in (s['input'], s['output']):
                views[g['accessors'][acc]['bufferView']] = None
    # TANGENT is recomputed by three.js from the normal map derivatives: drop it.
    prim = g['meshes'][0]['primitives'][0]
    tan = prim['attributes'].pop('TANGENT')
    views[g['accessors'][tan]['bufferView']] = None
    # Drop accessors whose bufferView was removed, then remap accessor indices.
    keep_acc = [i for i, a in enumerate(g['accessors']) if views[a['bufferView']] is not None]
    acc_map = {old: new for new, old in enumerate(keep_acc)}
    g['accessors'] = [g['accessors'][i] for i in keep_acc]
    prim['attributes'] = {k: acc_map[v] for k, v in prim['attributes'].items()}
    prim['indices'] = acc_map[prim['indices']]
    for s in g['skins']:
        s['inverseBindMatrices'] = acc_map[s['inverseBindMatrices']]
    mat['name'] = 'NA_Senegal_Kit'
    g['asset']['extras'] = {
        'sourceSha256': SRC_SHA,
        'pipeline': 'tools/03bbis/build_senegal.py',
        'variant': variant,
        'changes': 'Back badge + mirrored short number removed (colour and normal); number is a runtime decal; '
                   'MR texture -> constants; textures resized; static clip and tangents removed. '
                   'Geometry, UVs, skin weights and skeleton unchanged.',
        'rights': 'PRIVATE — commercial use confirmed by owner (Higgsfield subscription); not published yet. See docs/03B-BIS/RAPPORT.md.',
    }
    return write_glb(ROOT / f'senegal-{variant}.glb', g, views)


def main():
    assert hashlib.sha256(SRC.read_bytes()).hexdigest() == SRC_SHA, 'source GLB changed'
    g, blob = read_glb(SRC)
    imgs = [Image.open(io.BytesIO(view_bytes(g, blob, im['bufferView']))) for im in g['images']]
    pbr = g['materials'][0]['pbrMetallicRoughness']
    base = imgs[g['textures'][pbr['baseColorTexture']['index']]['source']].convert('RGB')
    normal = imgs[g['textures'][g['materials'][0]['normalTexture']['index']]['source']].convert('RGB')
    base_fixed = fix_basecolor(base)
    normal_fixed = fix_normal(normal)
    # Zones vestimentaires (squelette -> UV) : maillot / liseré / short / chaussettes + ombrage neutre + peau.
    small = base_fixed.resize((1024, 1024), Image.Resampling.LANCZOS)
    garments, shading, small_fixed, streak = build_masks(small, zone_maps(g, blob, 1024))
    (ROOT / 'senegal-garments.png').write_bytes(png(garments, 1024))
    (ROOT / 'senegal-shading.png').write_bytes(png(shading, 1024))
    # Traînée verte de l'avant-bras : patch calculé en 1024, recollé dans l'atlas 2048.
    patch_mask = streak.filter(ImageFilter.MaxFilter(3)).resize(base_fixed.size, Image.Resampling.BILINEAR).filter(ImageFilter.GaussianBlur(1.5))
    base_fixed = Image.composite(small_fixed.resize(base_fixed.size, Image.Resampling.BICUBIC), base_fixed, patch_mask)
    base_numbered = draw_number(base_fixed, '10')  # report preview only: the GLB carries no number
    _, refs = kit_mask(small)  # couleur de référence de la peau (carnations)
    meta = {'refs': refs, 'numberRects': [[645 / 2048, 820 / 2048, 150 / 2048, 145 / 2048, 6], [752 / 2048, 1926 / 2048, 96 / 2048, 90 / 2048, 0]],
            'numberColour': '#f5d63a', 'sourceSha256': SRC_SHA}
    (ROOT / 'senegal-meta.json').write_text(json.dumps(meta, indent=1))
    hd = build('hd', 2048, 1024, base_fixed, normal_fixed)
    match = build('match', 1024, 512, base_fixed, normal_fixed)
    # Before/after crops for the report.
    crops = []
    for box in (BADGE, SHORTS, FRONT10):
        b = (box[0] - 40, box[1] - 40, box[2] + 40, box[3] + 40)
        for im in (base, base_numbered, normal, normal_fixed):
            crops.append(im.crop(b))
    w = max(c.width for c in crops); h = max(c.height for c in crops)
    sheet = Image.new('RGB', (w * 4, h * 3), (16, 23, 46))
    for i, c in enumerate(crops):
        sheet.paste(c, ((i % 4) * w, (i // 4) * h))
    sheet.save(ROOT / 'preview-corrections.png')
    print(json.dumps({'source': SRC.stat().st_size, 'hd': hd, 'match': match}))


if __name__ == '__main__':
    main()
