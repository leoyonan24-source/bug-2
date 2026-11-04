"""Spatial-grid autonomous steering. All decisions depend on heritable traits."""
from .dsl import *

VARIABLES = {name: 0 for name in (
    'ai_col ai_row ai_ox ai_oy ai_cell ai_other ai_food ai_d2 ai_score '
    'ai_food_best ai_food_slot ai_prey_best ai_prey_slot ai_mate_best ai_mate_slot '
    'ai_threat_best ai_threat_slot ai_eligible ai_dx ai_dy ai_angle ai_delta ai_speed '
    'ai_ownsize ai_othersize ai_range ai_factor ai_vision ai_pheromone ai_rival_slot ai_rival_best ai_remaining'
).split()}
LISTS = {}


def all_(*xs):
    r=xs[0]
    for x in xs[1:]: r=and_(r,x)
    return r


def eligible(s):
    return all_(gt(I('growth',s),.78),gt(I('age',s),add(18,mul(I('g_size',s),.2))),gt(I('energy',s),95),lt(I('cooldown',s),1),gt(I('health',s),40))


def distance2(x,y,s):
    return add(mul(sub(x,I('x',s)),sub(x,I('x',s))),mul(sub(y,I('y',s)),sub(y,I('y',s))))


def procedures():
    s=A('s'); other=V('ai_other'); food=V('ai_food')
    ownsize=mul(I('g_size',s),I('growth',s))
    scan_food=[
        if_(gt(I('FoodKind',food),0),[
            set_('ai_d2',distance2(I('FoodX',food),I('FoodY',food),s)),
            # Herbivores can scavenge inefficiently, but a jaw is needed to tear carrion.
            if_(eq(I('FoodKind',food),1),[
                set_('ai_factor',sub(1,mul(.85,I('g_diet',s))))
            ],[
                set_('ai_factor',mul(add(.12,mul(.88,I('g_diet',s))),add(.3,mul(.7,I('g_jaw',s))))),
                if_(lt(I('g_jaw',s),.14),[set_('ai_factor',.015)])
            ]),
            set_('ai_score',div(V('ai_d2'),add(.05,mul(V('ai_factor'),V('ai_factor'))))),
            if_(all_(lt(V('ai_d2'),V('ai_range')),lt(V('ai_score'),V('ai_food_best'))),[
                set_('ai_food_best',V('ai_score')),set_('ai_food_slot',food)
            ])
        ]),
        set_('ai_food',I('FoodNext',food))
    ]
    scan_other=[
        if_(all_(not_(eq(other,s)),eq(I('alive',other),1)),[
            set_('ai_d2',distance2(I('x',other),I('y',other),s)),
            if_(lt(V('ai_d2'),V('ai_range')),[
                set_('ai_othersize',mul(I('g_size',other),I('growth',other))),
                # A visible predator or an aggressive opponent can elicit a retreat.
                if_(all_(lt(V('ai_d2'),V('ai_threat_best')),
                         or_(gt(I('g_fear',s),.42),or_(lt(I('health',s),50),eq(I('lost_jaw',s),1))),
                         or_(all_(gt(I('g_diet',other),.35),gt(I('g_jaw',other),.25),
                                  gt(V('ai_othersize'),mul(V('ai_ownsize'),sub(1.1,mul(I('g_fear',s),.3))))),
                             all_(lt(I('health',s),42),gt(I('g_aggression',other),.42)))),[
                    set_('ai_threat_best',V('ai_d2')),set_('ai_threat_slot',other)
                ]),
                if_(all_(V('ai_eligible'),eligible(other),
                         lt(abs_(sub(I('g_diet',s),I('g_diet',other))),.5),
                         lt(V('ai_d2'),V('ai_mate_best')),
                         lt(abs_(sub(I('g_size',s),I('g_size',other))),mul(I('g_size',s),.8)),
                         not_(eq(I('uid',other),I('parent_a',s))),not_(eq(I('uid',other),I('parent_b',s)))),[
                    set_('ai_mate_best',V('ai_d2')),set_('ai_mate_slot',other)
                ]),
                if_(all_(or_(gt(I('g_diet',s),.32),gt(I('g_territory',s),.62)),gt(mul(I('g_jaw',s),sub(1,I('lost_jaw',s))),.23),
                         gt(I('g_aggression',s),.2),lt(V('ai_d2'),V('ai_prey_best')),
                         lt(V('ai_othersize'),mul(V('ai_ownsize'),add(.8,mul(I('g_aggression',s),.6)))),
                         not_(eq(I('lineage',s),I('lineage',other)))),[
                    set_('ai_prey_best',V('ai_d2')),set_('ai_prey_slot',other)
                ]),
                if_(all_(not_(eq(I('lineage',s),I('lineage',other))),gt(I('g_territory',s),.62),gt(I('g_aggression',s),.45),
                         lt(V('ai_d2'),4900),lt(V('ai_d2'),V('ai_rival_best')),lt(V('ai_othersize'),mul(V('ai_ownsize'),1.5))),[
                    set_('ai_rival_best',V('ai_d2')),set_('ai_rival_slot',other)
                ]),
                if_(all_(eq(I('lineage',s),I('lineage',other)),gt(I('flash',other),0),gt(I('last_attacker',other),0),gt(I('g_aggression',s),.45)),[
                    if_(all_(eq(I('alive',I('last_attacker',other)),1),eq(I('uid',I('last_attacker',other)),I('attacker_uid',other))),[
                        set_('ai_rival_slot',I('last_attacker',other))
                    ])
                ]),
            ])
        ]),
        set_('ai_other',I('next',other))
    ]
    cells=[
        if_(all_(not_(lt(add(V('ai_col'),V('ai_ox')),0)),lt(add(V('ai_col'),V('ai_ox')),V('Columns')),
                 not_(lt(add(V('ai_row'),V('ai_oy')),0)),lt(add(V('ai_row'),V('ai_oy')),V('Rows'))),[
            set_('ai_cell',add(1,add(add(V('ai_col'),V('ai_ox')),mul(add(V('ai_row'),V('ai_oy')),V('Columns'))))),
            set_('ai_food',I('FoodHead',V('ai_cell'))),until(eq(V('ai_food'),0),scan_food),
            set_('ai_other',I('CellHead',V('ai_cell'))),until(eq(V('ai_other'),0),scan_other)
        ]),change('ai_ox',1)
    ]
    decide=[
        set_('ai_ownsize',ownsize),
        set_('ai_vision',add(I('g_vision',s),mul(I('g_antenna',s),35))),
        if_(gt(V('ai_vision'),190),[set_('ai_vision',190)]),
        if_(eq(sub(I('g_eyes',s),I('lost_eye',s)),0),[set_('ai_vision',add(35,mul(mul(I('g_antenna',s),sub(1,I('lost_antenna',s))),130)))],[set_('ai_vision',add(I('g_vision',s),mul(mul(I('g_antenna',s),sub(1,I('lost_antenna',s))),25)))]),
        if_(gt(V('ai_vision'),190),[set_('ai_vision',190)]),
        set_('ai_range',mul(V('ai_vision'),V('ai_vision'))),
        set_('ai_col',floor(div(I('x',s),V('CellSize')))),set_('ai_row',floor(div(I('y',s),V('CellSize')))),
        set_('ai_food_best',1e12),set_('ai_prey_best',1e12),set_('ai_mate_best',1e12),set_('ai_threat_best',1e12),
        set_('ai_food_slot',0),set_('ai_prey_slot',0),set_('ai_mate_slot',0),set_('ai_threat_slot',0),
        set_('ai_rival_slot',0),set_('ai_rival_best',1e12),set_('ai_eligible',eligible(s)),set_('ai_oy',-1),
        repeat(3,[set_('ai_ox',-1),repeat(3,cells),change('ai_oy',1)]),
        # Antennae detect compatible mating pheromones beyond visual range.
        # Sampling is staggered across organisms; approaching still takes real movement.
        set_('ai_pheromone',add(V('ai_vision'),mul(mul(I('g_antenna',s),sub(1,I('lost_antenna',s))),650))),
        if_(all_(V('ai_eligible'),eq(V('ai_mate_slot'),0),eq(I('target_kind',s),'mate'),gt(I('target',s),0),eligible(I('target',s))),[
            set_('ai_d2',distance2(I('x',I('target',s)),I('y',I('target',s)),s)),
            if_(lt(V('ai_d2'),mul(V('ai_pheromone'),V('ai_pheromone'))),[set_('ai_mate_slot',I('target',s)),set_('ai_mate_best',V('ai_d2'))])
        ]),
        if_(all_(V('ai_eligible'),eq(V('ai_mate_slot'),0),eq(mod(add(V('Tick'),s),12),0)),[
            set_('ai_other',1),repeat(V('Capacity'),[
                if_(all_(not_(eq(other,s)),eq(I('alive',other),1),eligible(other),lt(abs_(sub(I('g_diet',s),I('g_diet',other))),.5),
                         not_(eq(I('uid',other),I('parent_a',s))),not_(eq(I('uid',other),I('parent_b',s))),
                         not_(eq(I('uid',s),I('parent_a',other))),not_(eq(I('uid',s),I('parent_b',other)))),[
                    set_('ai_d2',distance2(I('x',other),I('y',other),s)),
                    if_(all_(lt(V('ai_d2'),V('ai_mate_best')),lt(V('ai_d2'),mul(V('ai_pheromone'),V('ai_pheromone')))),[set_('ai_mate_slot',other),set_('ai_mate_best',V('ai_d2'))])
                ]),change('ai_other',1)
            ])
        ]),
        put('target',s,0),put('target_kind',s,'none'),put('behavior',s,'wander'),
        set_('ai_angle',add(I('heading',s),div(rand(-120,120),10))),
        if_(gt(V('ai_food_slot'),0),[
            put('target',s,V('ai_food_slot')),put('target_kind',s,'food'),
            if_(eq(I('FoodKind',V('ai_food_slot')),1),[put('behavior',s,'graze')],[put('behavior',s,'scavenge')])
        ]),
        if_(all_(gt(V('ai_prey_slot'),0),lt(V('ai_prey_best'),mul(V('ai_food_best'),add(.3,mul(I('g_diet',s),1.3))))),[
            put('target',s,V('ai_prey_slot')),put('target_kind',s,'prey'),put('behavior',s,'hunt')
        ]),
        if_(gt(V('ai_mate_slot'),0),[
            put('target',s,V('ai_mate_slot')),put('target_kind',s,'mate'),put('behavior',s,'seek mate')
        ]),
        if_(all_(gt(V('ai_rival_slot'),0),gt(I('energy',s),85),eq(I('lost_jaw',s),0),gt(I('health',s),50),gt(I('age',s),10),not_(and_(V('ai_eligible'),gt(V('ai_mate_slot'),0)))),[put('target',s,V('ai_rival_slot')),put('target_kind',s,'prey'),put('behavior',s,'rivalry')]),
        if_(gt(V('ai_threat_slot'),0),[
            put('target',s,V('ai_threat_slot')),put('target_kind',s,'threat'),put('behavior',s,'flee')
        ]),
        if_(all_(V('ai_eligible'),eq(V('ai_mate_slot'),0),gt(I('energy',s),110),not_(eq(I('target_kind',s),'threat'))),[put('target',s,0),put('target_kind',s,'none'),put('behavior',s,'seek mate')]),
        if_(gt(I('target',s),0),[
            if_(eq(I('target_kind',s),'food'),[
                set_('ai_dx',sub(I('FoodX',I('target',s)),I('x',s))),set_('ai_dy',sub(I('FoodY',I('target',s)),I('y',s)))
            ],[
                set_('ai_dx',sub(I('x',I('target',s)),I('x',s))),set_('ai_dy',sub(I('y',I('target',s)),I('y',s)))
            ]),
            if_(eq(I('target_kind',s),'threat'),[set_('ai_dx',mul(V('ai_dx'),-1)),set_('ai_dy',mul(V('ai_dy'),-1))]),
            if_(lt(abs_(V('ai_dy')),.001),[
                set_('ai_angle',90),if_(lt(V('ai_dx'),0),[set_('ai_angle',-90)])
            ],[
                set_('ai_angle',atan(div(V('ai_dx'),V('ai_dy')))),
                if_(lt(V('ai_dy'),0),[change('ai_angle',180)])
            ])
        ]),
        set_('ai_delta',sub(mod(add(sub(V('ai_angle'),I('heading',s)),180),360),180)),
        if_(gt(V('ai_delta'),I('g_turn',s)),[set_('ai_delta',I('g_turn',s))]),
        if_(lt(V('ai_delta'),mul(I('g_turn',s),-1)),[set_('ai_delta',mul(I('g_turn',s),-1))]),
        put('heading',s,mod(add(I('heading',s),V('ai_delta')),360)),
        set_('ai_speed',div(mul(mul(I('g_speed',s),add(.5,mul(I('growth',s),.5))),sub(1,mul(I('wound_limb',s),.7))),
                           add(1,add(mul(I('g_armor',s),.45),add(mul(I('g_spike',s),.15),div(I('g_size',s),100)))))),
        # Paddles provide propulsion, while economical physiology trades burst
        # performance for lower metabolic upkeep.
        set_('ai_speed',div(mul(V('ai_speed'),add(1,add(mul(sub(I('g_limbs',s),div(add(I('lost_left',s),I('lost_right',s)),2)),add(.02,mul(eq(I('g_limb_type',s),0),.08))),mul(I('g_tail',s),.12)))),add(.6,mul(I('g_efficiency',s),.4)))),
        set_('ai_speed',div(V('ai_speed'),add(1,add(mul(sub(I('g_segments',s),1),.1),mul(mul(eq(I('g_limb_type',s),2),I('g_limbs',s)),.06))))),
        if_(eq(I('behavior',s),'flee'),[set_('ai_speed',mul(V('ai_speed'),1.18)),put('energy',s,sub(I('energy',s),.015))]),
        if_(all_(gt(I('energy',s),150),lt(I('health',s),80),eq(I('target_kind',s),'food')),[
            set_('ai_speed',mul(V('ai_speed'),.08)),put('behavior',s,'rest')
        ]),
        # Slow near food and partners, rather than orbiting a point forever.
        if_(all_(gt(I('target',s),0),or_(eq(I('target_kind',s),'food'),eq(I('target_kind',s),'mate')),
                 lt(add(mul(V('ai_dx'),V('ai_dx')),mul(V('ai_dy'),V('ai_dy'))),mul(V('ai_ownsize'),V('ai_ownsize')))),[
            set_('ai_speed',mul(V('ai_speed'),.3))
        ]),
        put('dx',s,mul(sin(I('heading',s)),V('ai_speed'))),put('dy',s,mul(cos(I('heading',s)),V('ai_speed'))),
        put('x',s,add(I('x',s),I('dx',s))),put('y',s,add(I('y',s),I('dy',s))),
        if_(lt(I('x',s),4),[put('x',s,4),put('heading',s,sub(360,I('heading',s)))]),
        if_(gt(I('x',s),sub(V('WorldWidth'),4)),[put('x',s,sub(V('WorldWidth'),4)),put('heading',s,sub(360,I('heading',s)))]),
        if_(lt(I('y',s),4),[put('y',s,4),put('heading',s,sub(180,I('heading',s)))]),
        if_(gt(I('y',s),sub(V('WorldHeight'),4)),[put('y',s,sub(V('WorldHeight'),4)),put('heading',s,sub(180,I('heading',s)))])
    ]
    return [('decide',('s',),decide)]
