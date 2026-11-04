"""Observation camera: drag/click separation, anchored zoom, follow, key controls."""
from .dsl import *

VARIABLES = {name: 0 for name in [
    'cam_down', 'cam_dragged', 'cam_start_x', 'cam_start_y', 'cam_last_x',
    'cam_last_y', 'cam_space', 'cam_f', 'cam_r', 'cam_open', 'cam_close',
    'cam_i', 'cam_best', 'cam_distance', 'cam_world_x', 'cam_world_y',
    'cam_anchor_x', 'cam_anchor_y', 'cam_new_zoom', 'cam_half_w', 'cam_half_h',
    'cam_hit_radius', 'cam_hit_aspect', 'cam_o',
]}
LISTS = {}


def inside():
    return and_(and_(gt(mouse_x(), -230), lt(mouse_x(), 100)),
                and_(gt(mouse_y(), -100), lt(mouse_y(), 140)))


def held_or(a, b):
    return or_(key(a), key(b))


def edge(keyname, previous, action):
    return [if_(and_(key(keyname), eq(V(previous), 0)), action),
            set_(previous, 0), if_(key(keyname), [set_(previous, 1)])]


def selected_valid():
    return and_(gt(V('Selected'), 0), and_(eq(I('alive', V('Selected')), 1),
                eq(I('uid', V('Selected')), V('SelectedID'))))


def procedures():
    init = [set_('CameraX', div(V('WorldWidth'), 2)),
            set_('CameraY', div(V('WorldHeight'), 2)),
            set_('Zoom', .8), set_('TargetZoom', .8),
            set_('Selected', 0), set_('SelectedID', 0), set_('Follow', 0),
            set_('Paused', 0), set_('Steps', 1)]
    init += [set_(name, 0) for name in VARIABLES]

    # A click picks only after release; moving more than five pixels commits a pan.
    mouse = [
        if_(mouse_down(), [
            if_(eq(V('cam_down'), 0), [
                if_(inside(), [set_('cam_down', 1), set_('cam_dragged', 0),
                    set_('cam_start_x', mouse_x()), set_('cam_start_y', mouse_y()),
                    set_('cam_last_x', mouse_x()), set_('cam_last_y', mouse_y())])
            ], [
                if_(gt(add(mul(sub(mouse_x(), V('cam_start_x')), sub(mouse_x(), V('cam_start_x'))),
                            mul(sub(mouse_y(), V('cam_start_y')), sub(mouse_y(), V('cam_start_y')))), 25),
                    [set_('cam_dragged', 1)]),
                if_(eq(V('cam_dragged'), 1), [
                    set_('Follow', 0),
                    change('CameraX', div(sub(V('cam_last_x'), mouse_x()), V('Zoom'))),
                    change('CameraY', div(sub(V('cam_last_y'), mouse_y()), V('Zoom'))),
                ]),
                set_('cam_last_x', mouse_x()), set_('cam_last_y', mouse_y()),
            ])
        ], [
            if_(and_(eq(V('cam_down'), 1), and_(eq(V('cam_dragged'), 0), inside())), [call('camera_pick')]),
            set_('cam_down', 0),
        ])
    ]
    controls = []
    controls += edge('space', 'cam_space', [set_('Paused', sub(1, V('Paused')))])
    controls += edge('f', 'cam_f', [if_(selected_valid(), [set_('Follow', sub(1, V('Follow')))])])
    controls += edge('r', 'cam_r', [set_('CameraX', div(V('WorldWidth'), 2)),
                           set_('CameraY', div(V('WorldHeight'), 2)),
                           set_('Zoom', .8), set_('TargetZoom', .8), set_('Follow', 0)])
    controls += edge('o', 'cam_o', [set_('CameraX', div(V('WorldWidth'), 2)), set_('CameraY', div(V('WorldHeight'), 2)), set_('Zoom', .12), set_('TargetZoom', .12), set_('Follow', 0)])
    controls += edge('[', 'cam_open', [change('AlgaeRate', -.25),
                         if_(lt(V('AlgaeRate'), 0), [set_('AlgaeRate', 0)])])
    controls += edge(']', 'cam_close', [change('AlgaeRate', .25),
                         if_(gt(V('AlgaeRate'), 8), [set_('AlgaeRate', 8)])])
    controls += [if_(key('1'), [set_('Steps', 1)]), if_(key('2'), [set_('Steps', 3)]),
                 if_(key('3'), [set_('Steps', 8)]),
                 if_(held_or('q', '-'), [set_('TargetZoom', div(V('TargetZoom'), 1.05))]),
                 if_(held_or('e', '='), [set_('TargetZoom', mul(V('TargetZoom'), 1.05))]),
                 if_(lt(V('TargetZoom'), .12), [set_('TargetZoom', .12)]),
                 if_(gt(V('TargetZoom'), 2.5), [set_('TargetZoom', 2.5)])]
    for key_name, axis, sign in [('left arrow', 'CameraX', -1), ('right arrow', 'CameraX', 1),
                                 ('up arrow', 'CameraY', 1), ('down arrow', 'CameraY', -1)]:
        controls += [if_(key(key_name), [set_('Follow', 0), change(axis, div(sign * 9, V('Zoom')))])]

    zoom = [
        set_('cam_anchor_x', -65), set_('cam_anchor_y', 20),
        if_(inside(), [set_('cam_anchor_x', mouse_x()), set_('cam_anchor_y', mouse_y())]),
        set_('cam_world_x', add(V('CameraX'), div(add(V('cam_anchor_x'), 65), V('Zoom')))),
        set_('cam_world_y', add(V('CameraY'), div(sub(V('cam_anchor_y'), 20), V('Zoom')))),
        set_('cam_new_zoom', add(V('Zoom'), mul(sub(V('TargetZoom'), V('Zoom')), .25))),
        set_('Zoom', V('cam_new_zoom')),
        set_('CameraX', sub(V('cam_world_x'), div(add(V('cam_anchor_x'), 65), V('Zoom')))),
        set_('CameraY', sub(V('cam_world_y'), div(sub(V('cam_anchor_y'), 20), V('Zoom')))),
        if_(and_(eq(V('Follow'), 1), selected_valid()), [
            change('CameraX', mul(sub(I('x', V('Selected')), V('CameraX')), .24)),
            change('CameraY', mul(sub(I('y', V('Selected')), V('CameraY')), .24))]),
        set_('cam_half_w', div(165, V('Zoom'))), set_('cam_half_h', div(120, V('Zoom'))),
        if_(lt(V('CameraX'), V('cam_half_w')), [set_('CameraX', V('cam_half_w'))]),
        if_(gt(V('CameraX'), sub(V('WorldWidth'), V('cam_half_w'))),
            [set_('CameraX', sub(V('WorldWidth'), V('cam_half_w')))]),
        if_(lt(V('CameraY'), V('cam_half_h')), [set_('CameraY', V('cam_half_h'))]),
        if_(gt(V('CameraY'), sub(V('WorldHeight'), V('cam_half_h'))),
            [set_('CameraY', sub(V('WorldHeight'), V('cam_half_h')))]),
        if_(gt(mul(V('cam_half_w'), 2), V('WorldWidth')),
            [set_('CameraX', div(V('WorldWidth'), 2))]),
        if_(gt(mul(V('cam_half_h'), 2), V('WorldHeight')),
            [set_('CameraY', div(V('WorldHeight'), 2))]),
    ]
    update = [if_(not_(selected_valid()), [set_('Selected', 0), set_('SelectedID', 0), set_('Follow', 0)])]
    update += controls + mouse + zoom

    sx = add(-65, mul(sub(I('x', V('cam_i')), V('CameraX')), V('Zoom')))
    sy = add(20, mul(sub(I('y', V('cam_i')), V('CameraY')), V('Zoom')))
    pick = [set_('cam_best', 1e12), set_('Selected', 0), set_('SelectedID', 0), set_('Follow', 0),
            set_('cam_i', 1), repeat(V('Capacity'), [
                if_(eq(I('alive', V('cam_i')), 1), [
                    set_('cam_distance', add(mul(sub(sx, mouse_x()), sub(sx, mouse_x())),
                                              mul(sub(sy, mouse_y()), sub(sy, mouse_y())))),
                    set_('cam_hit_aspect', I('g_aspect', V('cam_i'))),
                    if_(lt(V('cam_hit_aspect'), 1), [set_('cam_hit_aspect', 1)]),
                    set_('cam_hit_radius', mul(.6, mul(mul(I('g_size', V('cam_i')), I('growth', V('cam_i'))), mul(V('Zoom'), V('cam_hit_aspect'))))),
                    if_(lt(V('cam_hit_radius'), 12), [set_('cam_hit_radius', 12)]),
                    if_(and_(lt(V('cam_distance'), V('cam_best')), lt(V('cam_distance'), mul(V('cam_hit_radius'), V('cam_hit_radius')))), [
                        set_('cam_best', V('cam_distance')), set_('Selected', V('cam_i')),
                        set_('SelectedID', I('uid', V('cam_i')))])]),
                change('cam_i', 1)])]
    return [('camera_init', (), init), ('camera_update', (), update), ('camera_pick', (), pick)]
