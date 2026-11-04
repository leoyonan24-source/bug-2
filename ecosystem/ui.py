"""Ecosystem summaries, stable-ID organism inspector, trend and minimap."""
from .dsl import *
from .camera import selected_valid

VARIABLES = {name: 0 for name in ['ui_i', 'ui_size_sum', 'ui_gen_sum', 'ui_history_tick',
                                 'ui_graph_i', 'ui_graph_x', 'ui_graph_y', 'ui_max_pop']}
VARIABLES.update({'ui_letter':0,'ui_page':0,'ui_i_key':0,'ui_mouse':0})
VARIABLES['Status'] = 'LIVE x1'
LISTS = {}


def n(value, precision=10):
    return div(round_(mul(value, precision)), precision)


def procedures():
    stats = [set_('Population', 0), set_('Algae', 0), set_('Herbivores', 0),
             set_('Omnivores', 0), set_('Carnivores', 0), set_('ui_size_sum', 0),
             set_('ui_gen_sum', 0), set_('ui_i', 1),
             repeat(V('Capacity'), [
                 if_(eq(I('alive', V('ui_i')), 1), [
                     change('Population', 1), change('ui_size_sum', I('g_size', V('ui_i'))),
                     change('ui_gen_sum', I('generation', V('ui_i'))),
                     if_(lt(I('g_diet', V('ui_i')), .35), [change('Herbivores', 1)],
                         [if_(gt(I('g_diet', V('ui_i')), .7), [change('Carnivores', 1)],
                              [change('Omnivores', 1)])])]), change('ui_i', 1)]),
             set_('ui_i', 1), repeat(V('FoodCapacity'), [
                 if_(eq(I('FoodKind', V('ui_i')), 1), [change('Algae', 1)]), change('ui_i', 1)]),
             set_('Mean size', 0), set_('Mean gen', 0),
             if_(gt(V('Population'), 0), [
                 set_('Mean size', n(div(V('ui_size_sum'), V('Population')))),
                 set_('Mean gen', n(div(V('ui_gen_sum'), V('Population'))))]),
             if_(or_(gt(sub(V('Tick'), V('ui_history_tick')), 29), lt(V('Tick'), V('ui_history_tick'))), [
                 append('PopulationHistory', V('Population')), set_('ui_history_tick', V('Tick')),
                 if_(gt(L('PopulationHistory'), 64), [delete('PopulationHistory', 1)])])]
    s = V('Selected')
    status = [set_('Status', join('LIVE x', V('Steps'))),
              if_(eq(V('Paused'), 1), [set_('Status', join('PAUSED x', V('Steps')))])]
    inspector = [call('update_stats'),call('update_status')]

    # Graph and minimap are intentionally cheap; all world entities still simulate offscreen.
    draw = [pen_up(), pen_color('#57dab2'), pen_size(1),
            set_('ui_graph_i', 1),
            repeat(L('PopulationHistory'), [
                set_('ui_graph_x', add(-220, mul(sub(V('ui_graph_i'), 1), 5))),
                set_('ui_graph_y', add(-163, mul(div(I('PopulationHistory', V('ui_graph_i')), V('Capacity')), 36))),
                go(V('ui_graph_x'), V('ui_graph_y')), pen_down(), change('ui_graph_i', 1)]), pen_up(),
            pen_color('#86b7a7'), pen_size(1), set_('ui_i', 1),
            repeat(V('Capacity'), [
                if_(eq(I('alive', V('ui_i')), 1), [
                    go(add(120, mul(div(I('x', V('ui_i')), V('WorldWidth')), 110)),
                       add(-165, mul(div(I('y', V('ui_i')), V('WorldHeight')), 45))),
                    pen_down(), go(add(120.8, mul(div(I('x', V('ui_i')), V('WorldWidth')), 110)),
                                   add(-165, mul(div(I('y', V('ui_i')), V('WorldHeight')), 45))), pen_up()]),
                change('ui_i', 1)]),
            pen_color('#f6cf7b'), pen_size(.7),
            go(add(120, mul(div(sub(V('CameraX'), div(165, V('Zoom'))), V('WorldWidth')), 110)),
               add(-165, mul(div(sub(V('CameraY'), div(120, V('Zoom'))), V('WorldHeight')), 45))),
            pen_down(),
            go(add(120, mul(div(add(V('CameraX'), div(165, V('Zoom'))), V('WorldWidth')), 110)),
               add(-165, mul(div(sub(V('CameraY'), div(120, V('Zoom'))), V('WorldHeight')), 45))),
            go(add(120, mul(div(add(V('CameraX'), div(165, V('Zoom'))), V('WorldWidth')), 110)),
               add(-165, mul(div(add(V('CameraY'), div(120, V('Zoom'))), V('WorldHeight')), 45))),
            go(add(120, mul(div(sub(V('CameraX'), div(165, V('Zoom'))), V('WorldWidth')), 110)),
               add(-165, mul(div(add(V('CameraY'), div(120, V('Zoom'))), V('WorldHeight')), 45))),
            go(add(120, mul(div(sub(V('CameraX'), div(165, V('Zoom'))), V('WorldWidth')), 110)),
               add(-165, mul(div(sub(V('CameraY'), div(120, V('Zoom'))), V('WorldHeight')), 45))), pen_up()]
    text = [command('looks_cleargraphiceffects'),set_('ui_letter',1),
        repeat(op('operator_length',STRING=A('text')),[
            if_(not_(eq(op('operator_letter_of',LETTER=V('ui_letter'),STRING=A('text')),' ')),[
                costume(join('glyph_',op('operator_letter_of',LETTER=V('ui_letter'),STRING=A('text')))),
                direction(90),size(mul(A('font'),div(100,12))),
                go(sub(add(A('x'),mul(sub(V('ui_letter'),1),mul(A('font'),.62))),240),sub(180,A('y'))),stamp(),
            ]),change('ui_letter',1)])]
    def t(value,x,y,font=9): return call('ui_text',value,x,y,font)
    def bar(value,maximum,y,color):
        return [pen_up(),pen_size(5),pen_color('#203f3e'),go(120,180-y),pen_down(),go(223,180-y),pen_up(),
                pen_color(color),go(120,180-y),pen_down(),go(add(120,mul(div(value,maximum),103)),180-y),pen_up()]
    hud = [command('looks_show'),command('looks_cleargraphiceffects'),
        t(V('Tick'),146,4,11),t(join('x',V('Steps')),280,4,11),
        if_(eq(V('Paused'),1),[t('PAUSED',360,9,10)],[t('LIVE',360,9,10)]),
        t(V('Population'),84,39,12),t(V('Algae'),207,39,12),
        t(V('Births'),62,280,10),t(V('Deaths'),164,280,10),t(n(V('Mean gen')),292,280,10),
        if_(selected_valid(),[
            if_(eq(V('ui_page'),0),[
                costume('panel_vitals'),direction(90),size(100),go(110,128),stamp(),
                t(join('#',I('uid',s)),358,70,9),
                *bar(I('health',s),100,99,'#63dfb0'),*bar(I('energy',s),165,123,'#eacb73'),
                t(n(I('age',s)),431,135),t(I('generation',s),450,153),
                t(join(I('parent_a',s),join('/',I('parent_b',s))),410,171),
                t(I('behavior',s),358,209),
                if_(lt(I('g_diet',s),.35),[t('GRAZER',396,223)], [if_(gt(I('g_diet',s),.7),[t('CARNIVORE',396,223)],[t('OMNIVORE',396,223)])]),
                t(I('kills',s),450,242),
            ],[
                costume('panel_genes'),direction(90),size(100),go(110,128),stamp(),
                t(join('#',I('uid',s)),358,70),
                t(n(I('g_size',s)),431,82),t(n(I('g_speed',s)),431,99),
                if_(eq(I('lost_armor',s),1),[t('LOST',431,116)],[t(round_(mul(I('g_armor',s),100)),438,116)]),t(round_(mul(I('g_spike',s),100)),438,133),
                if_(eq(I('lost_jaw',s),1),[t('LOST',431,150)],[t(round_(mul(I('g_jaw',s),100)),438,150)]),
                t(join(sub(I('g_eyes',s),I('lost_eye',s)),join('/',I('g_eyes',s))),432,167),
                if_(eq(I('lost_antenna',s),1),[t('LOST',431,184)],[t(round_(mul(I('g_antenna',s),100)),438,184)]),
                t(join(sub(I('g_limbs',s),I('lost_left',s)),join('/',sub(I('g_limbs',s),I('lost_right',s)))),432,201),
                t(join(round_(mul(I('g_mutation',s),100)),'%'),432,218),t(I('lineage',s),450,235),
            ]),
        ],[
            costume('panel_overview'),direction(90),size(100),go(110,128),stamp(),
            t(V('Herbivores'),444,82),t(V('Omnivores'),444,101),t(V('Carnivores'),444,120),
            t(V('Attacks'),434,150),t(V('CombatDeaths'),444,169),t(V('Severed'),444,188),
            t(n(V('Mean gen')),434,215),t(n(V('AlgaeRate')),434,234),
        ]),if_(selected_valid(),[t('I: PAGE  F: FOLLOW',358,265,6.5)],[t('CLICK A CREATURE',358,265,6.5)]),command('looks_hide')]
    controls=[if_(and_(key('i'),eq(V('ui_i_key'),0)),[set_('ui_page',sub(1,V('ui_page')))]),
        set_('ui_i_key',0),if_(key('i'),[set_('ui_i_key',1)]),
        if_(and_(mouse_down(),eq(V('ui_mouse'),0)),[
            if_(and_(gt(mouse_x(),110),and_(lt(mouse_y(),125),gt(mouse_y(),-95))),[set_('ui_page',sub(1,V('ui_page')))]),
            if_(and_(gt(mouse_x(),110),gt(mouse_y(),150)),[set_('Paused',sub(1,V('Paused')))]),
        ]),set_('ui_mouse',0),if_(mouse_down(),[set_('ui_mouse',1)])]
    return [('update_stats', (), stats), ('update_status', (), status),
            ('update_ui', (), inspector), ('ui_text',('text','x','y','font'),text),
            ('ui_controls',(),controls),('draw_ui', (), draw+hud)]
