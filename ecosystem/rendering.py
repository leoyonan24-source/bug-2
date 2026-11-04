"""Culled pen-stamp anatomy renderer; one sprite draws all fixed-slot entities."""
from .dsl import *

VARIABLES = {name: 0 for name in ['r_i','r_f','r_x','r_y','r_d','r_h','r_scale',
                                 'r_aspect','r_hue','r_p','r_anim','r_partx','r_party','r_margin','r_limb','r_limb_left','r_seg','r_debris','r_bite']}
LISTS = {}


def procedures():
    ri, rf = V('r_i'), V('r_f')
    gene = lambda name: I('g_' + name, ri)
    state = lambda name: I(name, ri)
    dyn_costume = lambda name: command('looks_switchcostumeto', COSTUME=name)

    def part(name, lateral, forward, angle, scale):
        return call('render part', name, lateral, forward, angle, scale)

    def pair(name, lateral, forward, angle, scale):
        return [part(name, lateral, forward, angle, scale),
                part(name, mul(-1, lateral), forward, mul(-1, angle),
                     mul(scale, add(1, gene('asymmetry'))))]

    render_part = [
        set_('r_partx', add(V('r_x'), mul(V('Zoom'),
             add(mul(A('lateral'), cos(V('r_h'))),
                 mul(mul(A('forward'), V('r_aspect')), sin(V('r_h'))))))),
        set_('r_party', add(V('r_y'), mul(V('Zoom'),
             sub(mul(mul(A('forward'), V('r_aspect')), cos(V('r_h'))),
                 mul(A('lateral'), sin(V('r_h'))))))),
        dyn_costume(A('name')), direction(add(add(V('r_h'), 90), A('angle'))),
        size(mul(V('r_scale'), A('scale'))), go(V('r_partx'), V('r_party')), stamp()
    ]

    detailed = [
        # Swimming appendages animate at their roots; tissue injury reduces reach.
        set_('r_anim', mul(12, sin(add(mul(V('Tick'), 15), mul(state('uid'), 17))))),
        set_('r_bite',mul(I('attack_timer',ri),2)),
        set_('r_seg',1),repeat(sub(round_(gene('segments')),1),[
            part(join(join(join('body_',round_(gene('body'))),'_'),round_(mul(sub(gene('aspect'),.7),10))),0,mul(V('r_d'),mul(V('r_seg'),-.4)),0,.76),change('r_seg',1)
        ]),
        if_(gt(gene('tail'),.2),[part('paddle',0,mul(V('r_d'),-.38),add(180,V('r_anim')),gene('tail'))]),
        set_('r_limb','paddle'),set_('r_limb_left','paddle'),if_(eq(round_(gene('limb_type')),1),[set_('r_limb','hook_arm_right'),set_('r_limb_left','hook_arm_left')]),if_(eq(round_(gene('limb_type')),2),[set_('r_limb','armor_arm_right'),set_('r_limb_left','armor_arm_left')]),
        set_('r_p', 0),
        repeat(round_(gene('limbs')), [
            if_(lt(V('r_p'),sub(gene('limbs'),state('lost_right'))),[part(V('r_limb'),mul(V('r_d'),.36),mul(V('r_d'),sub(.22,mul(V('r_p'),.17))),add(70,V('r_anim')),mul(gene('reach'),.7))]),
            if_(lt(V('r_p'),sub(gene('limbs'),state('lost_left'))),[part(V('r_limb_left'),mul(V('r_d'),-.36),mul(V('r_d'),sub(.22,mul(V('r_p'),.17))),sub(-70,V('r_anim')),mul(gene('reach'),.7))]),
            change('r_p', 1)
        ]),
        if_(and_(gt(gene('armor'), .24),eq(state('lost_armor'),0)), [
            part('armor_arm_right', mul(V('r_d'), .35), mul(V('r_d'), -.36), 0,
                 mul(add(.55, gene('armor')), sub(1, mul(state('wound_armor'), .5)))),
            part('armor_arm_left', mul(V('r_d'), -.35), mul(V('r_d'), -.36), 0,
                 mul(add(.55, gene('armor')), sub(1, mul(state('wound_armor'), .5))))
        ]),
        if_(gt(gene('spike'), .12), [
            *pair('spike', mul(V('r_d'), .39), mul(V('r_d'), .06), 76, mul(gene('spike'), 1.1)),
            *pair('spike', mul(V('r_d'), .28), mul(V('r_d'), -.3), 137, mul(gene('spike'), .8))
        ]),
        if_(and_(gt(gene('jaw'), .53),eq(state('lost_jaw'),0)), [
            part('hook_arm_right', mul(V('r_d'), .25), mul(V('r_d'), .22),sub(-12,V('r_bite')),
                 mul(mul(gene('jaw'), gene('reach')), sub(1, mul(state('wound_mouth'), .65)))),
            part('hook_arm_left', mul(V('r_d'), -.25), mul(V('r_d'), .22),add(12,V('r_bite')),
                 mul(mul(gene('jaw'), gene('reach')), sub(1, mul(state('wound_mouth'), .65))))
        ]),
        dyn_costume(join(join(join('body_', round_(gene('body'))), '_'),
                         round_(mul(sub(gene('aspect'), .7), 10)))),
        direction(add(V('r_h'), 90)), size(V('r_scale')), go(V('r_x'), V('r_y')), stamp(),
        if_(and_(gt(gene('armor'), .12),eq(state('lost_armor'),0)), [
            effect('ghost', sub(78, mul(gene('armor'), 60))),
            part('shell', 0, 0, 0, 1), effect('ghost', 0)
        ]),
        if_(and_(gt(gene('antenna'), .19),eq(state('lost_antenna'),0)), [
            part('antenna', 0, mul(V('r_d'), .38), mul(sin(mul(V('Tick'),9)),5),
                 mul(add(.25, mul(gene('antenna'), .9)), gene('reach')))
        ]),
        if_(eq(state('lost_jaw'),0),[part('claw', 0, mul(V('r_d'), .4), 0,
             mul(add(.25, mul(gene('jaw'), .7)), sub(1, mul(state('wound_mouth'), .7))))]),
        effect('color', 0),
        if_(gt(sub(gene('eyes'),state('lost_eye')),0),[
            if_(gt(gene('eyes'),1.5),[
                part('eye_right',mul(V('r_d'),.18),mul(V('r_d'),.23),0,.72),
                if_(gt(sub(gene('eyes'),state('lost_eye')),1),[part('eye_left',mul(V('r_d'),-.18),mul(V('r_d'),.23),0,.72)]),
                if_(and_(gt(gene('eyes'),2.5),eq(state('lost_eye'),0)),[part('eye_right',0,mul(V('r_d'),.31),0,.58)])
            ],[part('eye_right',0,mul(V('r_d'),.24),0,.8)])
        ]),
        if_(or_(gt(state('flash'),0),or_(lt(state('health'), 78), gt(state('wound_limb'), .2))), [
            effect('ghost', 15), part('injury', 0, -.1, 0, .8), effect('ghost', 0)
        ])
    ]

    draw_creature = [
        set_('r_x', add(-65, mul(sub(state('x'), V('CameraX')), V('Zoom')))),
        set_('r_y', add(20, mul(sub(state('y'), V('CameraY')), V('Zoom')))),
        set_('r_d', mul(gene('size'), state('growth'))),
        set_('r_margin', add(18, mul(mul(V('r_d'), V('Zoom')), 1.3))),
        if_(and_(and_(gt(V('r_x'), sub(-230, V('r_margin'))), lt(V('r_x'), add(100, V('r_margin')))),
                 and_(gt(V('r_y'), sub(-100, V('r_margin'))), lt(V('r_y'), add(140, V('r_margin'))))), [
            set_('r_h', state('heading')), set_('r_aspect', gene('aspect')),
            set_('r_scale', mul(mul(div(V('r_d'), 20), V('Zoom')), 100)),
            change('r_x',mul(mul(I('attack_timer',ri),.025),mul(mul(V('r_d'),V('Zoom')),sin(V('r_h'))))),
            change('r_y',mul(mul(I('attack_timer',ri),.025),mul(mul(V('r_d'),V('Zoom')),cos(V('r_h'))))),
            effect('color', gene('hue')), effect('ghost', 0),
            if_(lt(mul(V('r_d'), V('Zoom')), 7), [
                costume('marker'), direction(90),
                size(add(45, mul(mul(V('r_d'), V('Zoom')), 10))), go(V('r_x'), V('r_y')), stamp()
            ], detailed),
            if_(and_(eq(V('Selected'), ri), eq(V('SelectedID'), state('uid'))), [
                effect('color', 0), effect('ghost', 0),
                part('ring', 0, 0, 0, 1.05)
            ])
        ])
    ]

    draw_food = [
        set_('r_x', add(-65, mul(sub(I('FoodX', rf), V('CameraX')), V('Zoom')))),
        set_('r_y', add(20, mul(sub(I('FoodY', rf), V('CameraY')), V('Zoom')))),
        if_(and_(and_(gt(V('r_x'), -238), lt(V('r_x'), 108)),
                 and_(gt(V('r_y'), -108), lt(V('r_y'), 148))), [
            direction(90),
            if_(eq(I('FoodKind', rf), 1), [
                effect('color', 0), effect('ghost', 12),
                if_(gt(I('FoodEnergy', rf), 11), [costume('algae_large')],
                    [if_(gt(I('FoodEnergy', rf), 9), [costume('algae_medium')],
                         [costume('algae_small')])]),
                size(mul(V('Zoom'), 85)), go(V('r_x'), V('r_y')), stamp()
            ], [
                effect('color', 145), effect('ghost', 35),
                costume('body_1_4'), size(mul(V('Zoom'), 65)), go(V('r_x'), V('r_y')), stamp()
            ])
        ])
    ]

    frame = [command('pen_clear'), command('looks_show'),
             command('looks_cleargraphiceffects'), set_('r_f', 1),
             repeat(L('FoodX'), [if_(gt(I('FoodEnergy', rf), 0), draw_food), change('r_f', 1)]),
             set_('r_i', 1), repeat(L('alive'), [if_(eq(state('alive'), 1), draw_creature), change('r_i', 1)]),
             set_('r_debris',1),repeat(L('DebrisLife'),[
                 if_(gt(I('DebrisLife',V('r_debris')),0),[
                     set_('r_x',add(-65,mul(sub(I('DebrisX',V('r_debris')),V('CameraX')),V('Zoom')))),
                     set_('r_y',add(20,mul(sub(I('DebrisY',V('r_debris')),V('CameraY')),V('Zoom')))),
                     if_(and_(and_(gt(V('r_x'),-240),lt(V('r_x'),110)),and_(gt(V('r_y'),-110),lt(V('r_y'),150))),[
                         costume(I('DebrisPart',V('r_debris'))),direction(I('DebrisAngle',V('r_debris'))),
                         size(mul(55,mul(V('Zoom'),I('DebrisScale',V('r_debris'))))),effect('color',I('DebrisHue',V('r_debris'))),
                         effect('ghost',sub(85,mul(I('DebrisLife',V('r_debris')),.7))),go(V('r_x'),V('r_y')),stamp()
                     ])
                 ]),change('r_debris',1)
             ]),
             command('looks_cleargraphiceffects'), costume('hud'), direction(90),
             size(100), go(0, 0), stamp(), command('looks_hide')]

    return [('render part', ['name','lateral','forward','angle','scale'], render_part),
            ('render_world', [], frame)]
