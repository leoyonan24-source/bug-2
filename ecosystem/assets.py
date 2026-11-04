"""Normalize supplied SVG anatomy around biological attachment points.

No rasterization is required. Original paths/gradients remain embedded in each
derived SVG; only viewport, pivot, scale and mirrored variants change.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import re
import zipfile


NOTES = """Artwork inspection and interpretation
=====================================
The supplied SVGs were rendered as a contact sheet and visually inspected.
Bodies face up: circle; bell/blob (broad head, flat narrow tail); leaf/teardrop
(broad head, pointed tail). Their original centers differ, so each is re-centered
from its viewBox and normalized to 20 units high before aspect variation.
The small food grabber is a curved claw with its attachment at the bottom.
The large food arm has a shaft at the left and hooks on its right; the armor arm
has the same structure with dark lateral spikes. Both are anchored at the lower
shaft and supplied in mirrored variants. The small spike points up and attaches
at its broad bottom. The antenna is already a bilateral pair: stamp once at the
head, anchored at the pair's bottom center. The swimming 'padle' attaches at its
top, so its wrapper rotates it 180 degrees to point outward from the body.
Eyes are scaled to four units and mirrored so their offset pupils face forward.
Food blobs retain the supplied green gradients at three original scales.

Each normalized costume uses a padded 80x80 viewBox with its attachment at the
center, rather than assuming the source geometric center is an attachment.
Body aspect has nine cached geometric variants (0.7..1.5); the inherited gene is
continuous and the renderer chooses its nearest visual sample. Hue, adult size,
growth, reach, appendage rotation, and placement remain continuous. Shell ribs,
injury slashes, selection ring, distant marker, HUD, and the microscopic backdrop
are generated connective/observational artwork, not additional supplied parts.
"""


def build_assets(source: Path):
    """Return (engine costumes, packaged blobs, stage backdrop, art notes)."""
    with zipfile.ZipFile(source) as archive:
        project = json.loads(archive.read('project.json'))
        sprite = next(t for t in project['targets'] if not t['isStage'])
        originals = {c['name']: archive.read(c['md5ext']).decode('utf-8')
                     for c in sprite['costumes']}

    costumes, blobs = [], {}

    def asset(name, svg, width=80, height=80, center=None):
        data = svg.encode('utf-8')
        digest = hashlib.md5(data).hexdigest()
        filename = digest + '.svg'
        blobs[filename] = data
        return {'name': name, 'bitmapResolution': 1, 'dataFormat': 'svg',
                'assetId': digest, 'md5ext': filename,
                'rotationCenterX': (center or (width / 2, height / 2))[0],
                'rotationCenterY': (center or (width / 2, height / 2))[1]}

    def add(name, svg):
        costumes.append(asset(name, svg))

    def wrapped(name, source_name, pivot, scale=1, yscale=None, mirror=False, angle=0):
        original = originals[source_name]
        inner = re.sub(r'^.*?<svg\b[^>]*>', '', original, count=1, flags=re.S)
        inner = re.sub(r'</svg>\s*$', '', inner)
        sx = -scale if mirror else scale
        sy = yscale if yscale is not None else scale
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" '
               f'xmlns:xlink="http://www.w3.org/1999/xlink" width="80" height="80" '
               f'viewBox="0 0 80 80"><g transform="translate(40 40) rotate({angle}) '
               f'scale({sx} {sy}) translate({-pivot[0]} {-pivot[1]})">'
               f'{inner}</g></svg>')
        add(name, svg)

    body_sources = ['body circle shape', 'body blob shape', 'body leaf shape']
    for shape, name in enumerate(body_sources):
        match = re.search(r'viewBox="([^"]+)"', originals[name])
        _, _, width, height = [float(x) for x in re.split(r'[,\s]+', match.group(1))]
        for aspect in range(9):
            sx = 20 / height
            wrapped(f'body_{shape}_{aspect}', name, (width / 2, height / 2),
                    sx, sx * (.7 + aspect / 10))

    wrapped('claw', 'small food grabber', (4.6, 12.8), 12 / 13.65)
    for mirror, suffix in [(False, 'right'), (True, 'left')]:
        wrapped(f'hook_arm_{suffix}', 'large food grabby arm', (2.3, 20.1),
                12 / 20.97, mirror=mirror)
        wrapped(f'armor_arm_{suffix}', 'large armor spike arm', (2.7, 25.0),
                12 / 25.86, mirror=mirror)
        wrapped(f'eye_{suffix}', 'eye', (4.7, 4.7), 4 / 9.4, mirror=mirror)
    wrapped('spike', 'small armor spike', (4.02, 7.3), 12 / 7.89)
    wrapped('antenna', 'large sensing antenna', (9.87, 13.05), 12 / 13.05)
    wrapped('paddle', 'swimming padle', (4.12, .3), 12 / 15.18, angle=180)
    for name, source_name, center in [('algae_small', 'small food', (2.333, 2.333)),
                                      ('algae_medium', 'medium food', (4.588, 4)),
                                      ('algae_large', 'large food', (5.672, 5.12))]:
        wrapped(name, source_name, center)

    def generated(inner):
        return ('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" '
                'viewBox="0 0 80 80"><g transform="translate(40 40)">' + inner + '</g></svg>')
    add('marker', generated('<circle r="2.6" fill="#9fe8c7"/><circle r="1" fill="#e5fff1"/>'))
    add('ring', generated('<circle r="13" fill="none" stroke="#f9d798" stroke-width=".9" stroke-dasharray="3 2"/>'))
    add('injury', generated('<path d="M-5,-3 L2,3 M-1,-5 L5,0" stroke="#ee7171" stroke-width="1.4" fill="none"/>'))
    add('shell', generated('<ellipse rx="8.6" ry="9.3" fill="#173e37" fill-opacity=".46" stroke="#b4dac6" stroke-opacity=".62" stroke-width=".7"/><path d="M-7,-4 Q0,0 7,-4 M-8,0 Q0,4 8,0 M-6,4 Q0,7 6,4" fill="none" stroke="#d6f0d2" stroke-opacity=".42" stroke-width=".6"/>'))

    # Cached glyphs are drawn by Scratch itself; no variable/list monitors.
    import html
    for char in 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .:-/+%[]()_#':
        glyph = html.escape(char.upper())
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="9" height="14" viewBox="0 0 9 14"><text x="0" y="11" font-family="monospace" font-size="12" fill="#d7eee4">{glyph}</text></svg>'
        costumes.append(asset('glyph_'+char,svg,9,14,(0,0)))
    def panel(title, lines):
        labels=''.join(f'<text x="358" y="{y}" fill="#7daba0" font-size="7.5">{text}</text>' for text,y in lines)
        return f'<svg xmlns="http://www.w3.org/2000/svg" width="130" height="230" viewBox="0 0 130 230"><rect width="130" height="230" fill="#102a2b"/><g transform="translate(-350 -52)" font-family="Arial, sans-serif"><text x="358" y="66" fill="#ecd7a9" font-size="10">{title}</text>{labels}</g></svg>'
    costumes.append(asset('panel_overview',panel('ECOSYSTEM',[(x,y) for x,y in [('GRAZERS',92),('OMNIVORES',111),('CARNIVORES',130),('ATTACKS',160),('COMBAT DEATHS',179),('PARTS LOST',198),('MEAN GEN.',225),('ALGAE / TICK',244)]]),130,230,(0,0)))
    costumes.append(asset('panel_vitals',panel('SPECIMEN  /  VITALS',[(x,y) for x,y in [('HEALTH',92),('ENERGY',116),('AGE',145),('GENERATION',163),('PARENTS',181),('BEHAVIOR',207),('DIET',232),('KILLS',252)]]),130,230,(0,0)))
    costumes.append(asset('panel_genes',panel('SPECIMEN  /  GENES',[(x,y) for x,y in [('ADULT SIZE',92),('SPEED',109),('ARMOR',126),('SPIKES',143),('JAWS',160),('EYES',177),('ANTENNAE',194),('LIMBS L / R',211),('MUTATION',228),('LINEAGE',245)]]),130,230,(0,0)))
    hud = '''<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
<defs><linearGradient id="panel" x2="0" y2="1"><stop stop-color="#142b33"/><stop offset="1" stop-color="#0c1d27"/></linearGradient></defs>
<path d="M0 0H480V36H0Z M348 36H480V360H348Z M0 290H348V360H0Z" fill="url(#panel)"/>
<path d="M10 40H340V62H10Z" fill="#102b2c"/><path d="M10 40H340V280H10Z" fill="none" stroke="#3e685f" stroke-width=".8"/>
<path d="M0 35H480 M347 36V360 M0 289H348" stroke="#41645f" stroke-width=".7"/>
<g font-family="Arial, sans-serif" fill="#def0e4"><text x="13" y="16" font-size="12" letter-spacing="2.1" font-weight="bold">PELAGIC</text>
<text x="13" y="27" font-size="5.6" fill="#83ada6" letter-spacing="1.1">EVOLVING LIFE</text>
<text x="358" y="52" font-size="8" letter-spacing="1.4" fill="#e8d2a4">OBSERVATORY</text>
<text x="358" y="63" font-size="5.7" fill="#86aaa4">CLICK: INSPECT / I: PAGE</text>
<text x="358" y="278" font-size="6" fill="#88ada5">F: FOLLOW  /  I: VITALS + GENES</text>
<text x="15" y="302" font-size="6" fill="#96b7aa" letter-spacing="1.2">POPULATION HISTORY</text>
<text x="362" y="300" font-size="6" fill="#96b7aa" letter-spacing="1.2">WORLD / 2400 × 1800</text>
<text x="12" y="354" font-size="5.2" fill="#a6bcb3">SPACE pause · 1/2/3 speed · Q/E zoom · drag pan · F follow · R reset · O world · [ ] algae</text></g>
<rect x="14" y="303" width="321" height="43" rx="2" fill="#071a22" stroke="#25483f" stroke-width=".5"/>
<rect x="358" y="303" width="114" height="45" rx="2" fill="#071a22" stroke="#25483f" stroke-width=".5"/>
<g font-family="Arial, sans-serif" font-size="6" fill="#88b3a6"><text x="118" y="12">TICK</text><text x="250" y="12">SPEED</text><text x="16" y="48">POPULATION</text><text x="160" y="48">ALGAE</text><text x="16" y="288">BIRTHS</text><text x="120" y="288">DEATHS</text><text x="230" y="288">GENERATION</text></g><g fill="#45675c"><circle cx="342" cy="15" r="2"/><circle cx="342" cy="24" r="1"/></g>
</svg>'''
    costumes.append(asset('hud', hud, 480, 360))
    # Retain the original backdrop's dark-water palette; add subtle optical depth.
    backdrop_svg = '''<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
<defs><radialGradient id="water"><stop stop-color="#173e37"/><stop offset="1" stop-color="#0a211f"/></radialGradient>
<pattern id="grain" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="5" cy="9" r=".6" fill="#8cc6a8" opacity=".09"/><circle cx="22" cy="23" r=".35" fill="#b3e1c5" opacity=".1"/></pattern></defs>
<path d="M0 0H480V360H0Z" fill="url(#water)"/><path d="M0 0H480V360H0Z" fill="url(#grain)"/>
</svg>'''
    backdrop = asset('Microscopic water', backdrop_svg, 480, 360)
    opening_svg = backdrop_svg.replace('</svg>', '''
<g font-family="Arial, sans-serif" text-anchor="middle">
<text x="240" y="65" fill="#def0e4" font-size="28" letter-spacing="5" font-weight="bold">PELAGIC</text>
<text x="240" y="92" fill="#8eb8a5" font-size="12">An evolving microscopic ecosystem</text>
<rect x="49" y="117" width="382" height="67" rx="12" fill="#183e35" stroke="#63d6a2"/>
<path d="M85 137v29m0-27q12-9 24 0v17q-12-9-24 0" fill="#65df8a" stroke="#65df8a" stroke-width="2"/>
<text x="263" y="146" fill="#f2fff4" font-size="17" font-weight="bold">Click the GREEN FLAG above</text>
<text x="263" y="168" fill="#b5d5c3" font-size="12">to start or restart the simulation</text>
<text x="240" y="215" fill="#e1eee5" font-size="13">Use the full-screen button for the best view.</text>
<text x="240" y="247" fill="#a7c9b8" font-size="12">Drag: pan  /  Q &amp; E: zoom  /  Click: inspect</text>
<text x="240" y="270" fill="#a7c9b8" font-size="12">Space: pause  /  1, 2, 3: speed  /  O: whole world</text>
<text x="240" y="309" fill="#6f9a86" font-size="11">Watch the living ecosystem. Click organisms to inspect them.</text>
</g></svg>''')
    opening = asset('Start here', opening_svg, 480, 360)
    return costumes, blobs, [opening, backdrop], NOTES
