"""Contact feeding, costly two-parent encounters, and injury-based combat."""
from .dsl import *
from .ai import all_, eligible, distance2

VARIABLES = {name:0 for name in (
    'combat_target combat_d2 combat_reach combat_bite combat_gain combat_damage '
    'combat_size_a combat_size_b combat_roll combat_counter combat_power'
).split()}
LISTS = {}


def capped_wound(name,s,amount):
    return [put(name,s,add(I(name,s),amount)),if_(gt(I(name,s),.98),[put(name,s,.98)])]


def procedures():
    s=A('s'); t=V('combat_target'); a=A('a'); b=A('b')
    feed=[
        set_('combat_bite',8),if_(lt(I('FoodEnergy',t),8),[set_('combat_bite',I('FoodEnergy',t))]),
        if_(eq(I('FoodKind',t),1),[
            set_('combat_gain',mul(V('combat_bite'),sub(1,mul(.85,I('g_diet',s)))))
        ],[
            set_('combat_gain',mul(mul(V('combat_bite'),add(.12,mul(.88,I('g_diet',s)))),add(.3,mul(.7,I('g_jaw',s))))),
            if_(lt(I('g_jaw',s),.14),[set_('combat_gain',mul(V('combat_gain'),.1))])
        ]),
        set_('combat_gain',mul(mul(V('combat_gain'),sub(1,mul(.85,I('wound_mouth',s)))),sub(1,mul(I('lost_jaw',s),.65)))),
        put('energy',s,add(I('energy',s),V('combat_gain'))),
        if_(gt(I('energy',s),165),[put('energy',s,165)]),
        # Feeding fuels growth; diet/mouth quality affects usable biomass.
        put('growth',s,add(I('growth',s),mul(V('combat_gain'),.0006))),
        if_(gt(I('growth',s),1),[put('growth',s,1)]),
        put('FoodEnergy',t,sub(I('FoodEnergy',t),V('combat_bite'))),
        if_(lt(I('FoodEnergy',t),.01),[
            if_(eq(I('FoodKind',t),1),[change('Algae',-1)]),
            put('FoodKind',t,0),put('FoodEnergy',t,0),put('target',s,0),put('target_kind',s,'none')
        ])
    ]
    interact=[
        set_('combat_target',I('target',s)),
        if_(gt(t,0),[
            if_(eq(I('target_kind',s),'food'),[
                if_(gt(I('FoodKind',t),0),[
                    set_('combat_d2',distance2(I('FoodX',t),I('FoodY',t),s)),
                    set_('combat_reach',add(add(mul(mul(I('g_size',s),I('growth',s)),.5),4),add(mul(I('g_reach',s),5),mul(I('g_limbs',s),1.5)))),
                    if_(eq(I('g_limb_type',s),1),[change('combat_reach',mul(sub(I('g_limbs',s),div(add(I('lost_left',s),I('lost_right',s)),2)),3))]),
                    if_(all_(lt(V('combat_d2'),mul(V('combat_reach'),V('combat_reach'))),lt(I('energy',s),160)),feed)
                ])
            ],[
                if_(all_(not_(eq(s,t)),eq(I('alive',t),1)),[
                    set_('combat_d2',distance2(I('x',t),I('y',t),s)),
                    set_('combat_reach',add(8,div(add(mul(I('g_size',s),I('growth',s)),mul(I('g_size',t),I('growth',t))),2))),
                    if_(all_(eq(I('target_kind',s),'mate'),lt(V('combat_d2'),mul(V('combat_reach'),V('combat_reach'))),eligible(s),eligible(t)),[
                        call('birth',s,t)
                    ]),
                    if_(all_(eq(I('target_kind',s),'prey'),
                             lt(V('combat_d2'),mul(add(V('combat_reach'),mul(I('g_reach',s),5)),add(V('combat_reach'),mul(I('g_reach',s),5)))),
                             eq(mod(add(V('Tick'),s),6),0),gt(I('energy',s),5)),[
                        call('attack',s,t)
                    ])
                ])
            ])
        ])
    ]
    attack=[
        # Attack has a real opportunity cost even when it misses.
        change('Attacks',1),put('attack_timer',a,8),put('last_attacker',b,a),put('attacker_uid',b,I('uid',a)),
        put('energy',a,sub(I('energy',a),add(.7,mul(I('g_size',a),.012)))),
        put('behavior',a,'attack'),put('behavior',b,'defend'),
        set_('combat_size_a',mul(I('g_size',a),I('growth',a))),set_('combat_size_b',mul(I('g_size',b),I('growth',b))),
        if_(all_(gt(V('combat_size_a'),mul(V('combat_size_b'),2.4)),gt(I('g_jaw',a),.65),lt(I('wound_mouth',a),.65),eq(I('lost_jaw',a),0)),[
            # Whole prey is removed without also generating edible carrion.
            put('energy',a,add(I('energy',a),mul(mul(V('combat_size_b'),1.8),I('g_diet',a)))),
            if_(gt(I('energy',a),165),[put('energy',a,165)]),
            put('behavior',a,'swallow'),call('die_eaten',b),change('CombatDeaths',1),put('kills',a,add(I('kills',a),1))
        ],[
            # Speed, fear, chance and injuries allow a smaller animal to escape.
            set_('combat_roll',rand(1,100)),
            if_(gt(V('combat_roll'),add(15,mul(I('g_speed',b),4))),[
                set_('combat_power',add(add(2,div(V('combat_size_a'),12)),add(mul(I('g_jaw',a),8),mul(I('g_spike',a),4)))),
                set_('combat_power',mul(mul(V('combat_power'),sub(1,mul(I('wound_mouth',a),.6))),sub(1,mul(I('lost_jaw',a),.65)))),
                set_('combat_damage',div(mul(V('combat_power'),div(rand(65,135),100)),add(1,mul(mul(I('g_armor',b),mul(sub(1,I('wound_armor',b)),sub(1,I('lost_armor',b)))),2.8)))),
                set_('combat_damage',mul(V('combat_damage'),.7)),
                change('Hits',1),put('flash',b,10),
                if_(eq(I('g_limb_type',b),2),[set_('combat_damage',div(V('combat_damage'),add(1,mul(sub(I('g_limbs',b),div(add(I('lost_left',b),I('lost_right',b)),2)),.18))))]),
                put('health',b,sub(I('health',b),V('combat_damage'))),
                if_(all_(gt(I('g_diet',a),.35),eq(I('lost_jaw',a),0)),[put('energy',a,add(I('energy',a),mul(mul(V('combat_damage'),I('g_diet',a)),.6))),if_(gt(I('energy',a),165),[put('energy',a,165)])]),
                set_('combat_roll',rand(1,3)),
                if_(eq(V('combat_roll'),1),capped_wound('wound_limb',b,div(V('combat_damage'),140))),
                if_(eq(V('combat_roll'),2),capped_wound('wound_mouth',b,div(V('combat_damage'),180))),
                if_(eq(V('combat_roll'),3),capped_wound('wound_armor',b,div(V('combat_damage'),130))),
                if_(lt(rand(1,100),add(8,mul(I('g_jaw',a),12))),[call('detach_part',b,rand(0,5))]),
                if_(not_(gt(I('health',b),0)),[call('die',b),change('CombatDeaths',1),put('kills',a,add(I('kills',a),1))])
            ]),
            if_(eq(I('alive',b),1),[
                # Passive spines hurt even a timid defender; brave jaws counterattack.
                set_('combat_counter',mul(mul(I('g_spike',b),5),add(.5,div(V('combat_size_b'),30)))),
                if_(gt(I('g_aggression',b),.3),[
                    change('combat_counter',mul(mul(I('g_jaw',b),3),sub(1,mul(I('wound_mouth',b),.7)))),
                    put('energy',b,sub(I('energy',b),.3))
                ]),
                set_('combat_counter',div(V('combat_counter'),add(1,mul(mul(I('g_armor',a),mul(sub(1,I('wound_armor',a)),sub(1,I('lost_armor',a)))),2)))),
                set_('combat_counter',mul(V('combat_counter'),.7)),
                put('health',a,sub(I('health',a),V('combat_counter'))),
                if_(gt(V('combat_counter'),1),capped_wound('wound_limb',a,div(V('combat_counter'),220))),
                if_(not_(gt(I('health',a),0)),[call('die',a),change('CombatDeaths',1),put('kills',b,add(I('kills',b),1))])
            ])
        ])
    ]
    return [('interact',('s',),interact),('attack',('a','b'),[if_(all_(eq(I('alive',a),1),eq(I('alive',b),1),not_(eq(a,b))),attack)])]
