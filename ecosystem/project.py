"""Assemble the modular simulation into a portable, extension-free-code SB3."""
from __future__ import annotations
import importlib
import json
from pathlib import Path
import zipfile

from . import state
from .dsl import Builder, V, call, change, command, eq, forever, if_, mod, not_, repeat, set_

SYSTEMS = ['genetics', 'anatomy', 'simulation', 'ai', 'combat', 'rendering', 'camera', 'ui']


def generate(source: Path, output: Path) -> dict:
    from .assets import build_assets
    from .validation import validate_project
    modules = [importlib.import_module(f'ecosystem.{name}') for name in SYSTEMS]
    variables = dict(state.VARIABLES)
    variables['Frame'] = 0
    lists = dict(state.LISTS)
    procedures = []
    for module in modules:
        for name, value in getattr(module, 'VARIABLES', {}).items():
            if name in variables and variables[name] != value:
                raise ValueError(f'Conflicting variable default: {name}')
            variables[name] = value
        lists.update(getattr(module, 'LISTS', {}))
        procedures.extend(module.procedures())
    var_ids = {name: f'v:{name}' for name in variables}
    list_ids = {name: f'l:{name}' for name in lists}
    builder = Builder(var_ids, list_ids)
    for name, args, body in procedures:
        if name in builder.procedures:
            raise ValueError(f'Duplicate procedure: {name}')
        builder.register(name, args)
    for name, args, body in procedures:
        builder.procedure(name, args, body)
    builder.script('event_whenflagclicked', [
        set_('Frame', 0), call('initialize'), call('camera_init'), call('update_ui'),
        forever([
            call('camera_update'),call('ui_controls'),
            repeat(V('Steps'), [if_(not_(V('Paused')), [call('simulate_tick')])]),
            change('Frame', 1),
            if_(eq(mod(V('Frame'), 5), 0), [call('update_ui')]),
            # A non-warp forever loop already yields once per frame. An extra
            # wait here reduced simulation progress and input responsiveness.
            call('render_world'), call('draw_ui'),
        ]),
    ])
    costumes, assets, backdrops, notes = build_assets(source)
    common = {'variables': {}, 'lists': {}, 'broadcasts': {}, 'blocks': {},
              'comments': {}, 'currentCostume': 0, 'sounds': [], 'volume': 100}
    stage = {**common, 'isStage': True, 'name': 'Stage',
             'variables': {var_ids[name]: [name, value] for name, value in variables.items()},
             'lists': {list_ids[name]: [name, list(value)] for name, value in lists.items()},
             'costumes': backdrops, 'layerOrder': 0, 'tempo': 60,
             'videoTransparency': 50, 'videoState': 'off', 'textToSpeechLanguage': None}
    engine = {**common, 'isStage': False, 'name': 'Ecosystem', 'blocks': builder.blocks,
              'costumes': costumes, 'visible': False, 'x': 0, 'y': 0, 'size': 100,
              'direction': 90, 'draggable': False, 'rotationStyle': 'all around', 'layerOrder': 2}
    # Open on a tiny, readable guide sprite instead of materializing thousands
    # of engine blocks in Blockly before the user has even started the project.
    guide_builder = Builder(var_ids, list_ids)
    guide_builder.count = 1000000
    guide_builder.script('event_whenflagclicked', [command('looks_hide')])
    guide = {**common, 'isStage': False, 'name': 'START HERE', 'blocks': guide_builder.blocks,
             'costumes': [costumes[0]], 'visible': False, 'x': 0, 'y': 0, 'size': 100,
             'direction': 90, 'draggable': False, 'rotationStyle': 'all around', 'layerOrder': 1,
             'comments': {'guide': {'blockId': None, 'x': 30, 'y': 130, 'width': 330,
                'height': 240, 'minimized': False, 'text':
                'PLAY ON THE STAGE AT THE RIGHT\n\nClick the green flag above the stage.\nThen use full-screen mode.\n\nQ/E: zoom; drag: pan; click: inspect\nSpace: pause; 1/2/3: speed\nR: reset view; O: whole world\n\nThe Tick counter shows that the engine is running.\nThe Ecosystem sprite contains the simulation code.'}}}
    monitors = []
    project = {'targets': [stage, guide, engine], 'monitors': monitors, 'extensions': ['pen'],
               'meta': {'semver': '3.0.0', 'vm': '15.3.0',
                        'agent': 'Evolving Ecosystem modular Python generator / Scratch 3 + TurboWarp'}}
    report = validate_project(project, assets)
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        # Stable timestamps allow exact reproducibility of generated artifacts.
        for name, content in [('project.json', json.dumps(project, separators=(',', ':')).encode()), *sorted(assets.items())]:
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, content)
    (output.parent / 'asset-notes.md').write_text(notes)
    print(f'Generated {output}: {len(builder.blocks)} blocks, {len(procedures)} procedures; validation {report}')
    return project
