"""Permanent acquired part loss and bounded, world-space severed debris."""
from .dsl import *

VARIABLES={'an_success':0,'an_part':'','an_i':0,'an_victim':0}
LISTS={}

def procedures():
    s=A('s');kind=A('kind')
    detach=[set_('an_success',0),set_('an_part','injury')]
    options=[
      (0,lt(I('lost_left',s),I('g_limbs',s)),[put('lost_left',s,add(I('lost_left',s),1)),put('wound_limb',s,.75)],'paddle'),
      (1,lt(I('lost_right',s),I('g_limbs',s)),[put('lost_right',s,add(I('lost_right',s),1)),put('wound_limb',s,.75)],'paddle'),
      (2,and_(eq(I('lost_jaw',s),0),gt(I('g_jaw',s),.25)),[put('lost_jaw',s,1),put('wound_mouth',s,.9)],'claw'),
      (3,and_(eq(I('lost_armor',s),0),gt(I('g_armor',s),.15)),[put('lost_armor',s,1),put('wound_armor',s,.9)],'shell'),
      (4,and_(eq(I('lost_antenna',s),0),gt(I('g_antenna',s),.2)),[put('lost_antenna',s,1)],'antenna'),
      (5,lt(I('lost_eye',s),I('g_eyes',s)),[put('lost_eye',s,add(I('lost_eye',s),1))],'eye_right'),
    ]
    for code,condition,body,cost in options:
        detach.append(if_(and_(eq(kind,code),condition),body+[set_('an_part',cost),set_('an_success',1)]))
    detach += [if_(lt(kind,2),[if_(eq(I('g_limb_type',s),1),[set_('an_part','hook_arm_right')]),if_(eq(I('g_limb_type',s),2),[set_('an_part','armor_arm_right')])])]
    detach += [if_(eq(V('an_success'),1),[
        change('Severed',1),put('flash',s,14),
        set_('DebrisCursor',add(mod(V('DebrisCursor'),24),1)),
        put('DebrisX',V('DebrisCursor'),I('x',s)),put('DebrisY',V('DebrisCursor'),I('y',s)),
        put('DebrisPart',V('DebrisCursor'),V('an_part')),put('DebrisLife',V('DebrisCursor'),90),
        put('DebrisAngle',V('DebrisCursor'),rand(0,359)),
        put('DebrisScale',V('DebrisCursor'),mul(I('growth',s),div(I('g_size',s),20))),
        put('DebrisHue',V('DebrisCursor'),I('g_hue',s)),
    ])]
    age=[set_('an_i',1),repeat(L('DebrisLife'),[
        if_(gt(I('DebrisLife',V('an_i')),0),[
            put('DebrisLife',V('an_i'),sub(I('DebrisLife',V('an_i')),1)),
            put('DebrisAngle',V('an_i'),add(I('DebrisAngle',V('an_i')),2)),
            put('DebrisX',V('an_i'),add(I('DebrisX',V('an_i')),mul(sin(I('DebrisAngle',V('an_i'))),.45))),
            put('DebrisY',V('an_i'),add(I('DebrisY',V('an_i')),-.2)),
        ]),change('an_i',1)])]
    return [('detach_part',('s','kind'),detach),('age_debris',(),age)]
