"""Recombination and bounded, heritable quantitative/structural mutations."""
from .dsl import *
from .state import GENES

VARIABLES = {'gen_value': 0, 'gen_choice': 0, 'gen_rate': 0}
LISTS = {}
STRUCTURAL = {'body', 'limbs', 'eyes','limb_type','segments'}


def procedures():
    s, a, b = A('s'), A('a'), A('b')
    primitive = []
    inherited = [set_('gen_rate', div(add(I('g_mutation', a), I('g_mutation', b)), 2))]
    for name, (minimum, maximum, initial_min, initial_max, step) in GENES.items():
        gene = 'g_' + name
        primitive.append(put(gene, s, rand(initial_min, initial_max)))
        inherited += [
            set_('gen_choice', rand(1, 100)),
            if_(lt(V('gen_choice'), 46), [set_('gen_value', I(gene, a))], [
                if_(lt(V('gen_choice'), 91), [set_('gen_value', I(gene, b))],
                    [set_('gen_value', div(add(I(gene, a), I(gene, b)), 2))])]),
            # A separate structural mutation rate keeps appendages persistent across generations.
            if_(lt(rand(.00001, .99999), mul(V('gen_rate'), .65 if name in STRUCTURAL else 1)), [
                change('gen_value', mul(rand(-1.0001, 1.0001), step)),
                if_(lt(rand(1, 100), 5), [change('gen_value', mul(rand(-1.0001, 1.0001), step * 5))]),
            ]),
        ]
        if name in STRUCTURAL:
            # Use an integer +/-1 mutation: rounding fractional changes would erase rare additions.
            inherited[-1] = if_(lt(rand(.00001, .99999), mul(V('gen_rate'), .65)), [
                change('gen_value', sub(mul(rand(0, 1), 2), 1)),
                if_(lt(rand(1, 100), 4), [change('gen_value', sub(mul(rand(0, 1), 2), 1))]),
            ])
            inherited.append(set_('gen_value', round_(V('gen_value'))))
        inherited += [
            if_(lt(V('gen_value'), minimum), [set_('gen_value', minimum)]),
            if_(gt(V('gen_value'), maximum), [set_('gen_value', maximum)]),
            put(gene, s, V('gen_value')),
        ]
    primitive += [
        put('g_hue',s,mod(add(mul(floor(div(sub(s,1),7)),30),rand(-5,5)),190)),
        if_(eq(mod(s,7),0), [
            put('g_diet',s,rand(.78,.99)),put('g_jaw',s,rand(.62,.95)),
            put('g_size',s,rand(32,47)),put('g_speed',s,rand(2.8,4.4)),
            put('g_aggression',s,rand(.75,.99)),put('g_fear',s,rand(.05,.3)),
            put('g_territory',s,rand(.65,.99)),
        ], [if_(lt(mod(s,7),3), [
            put('g_diet',s,rand(.4,.65)),put('g_jaw',s,rand(.4,.7)),
            put('g_size',s,rand(25,37)),put('g_speed',s,rand(2.4,3.7)),
            put('g_aggression',s,rand(.5,.9)),put('g_fear',s,rand(.2,.55)),
        ], [put('g_diet',s,rand(.02,.24)),put('g_jaw',s,rand(.1,.4)),
            put('g_aggression',s,rand(.25,.75)),put('g_fear',s,rand(.35,.8))])]),
        if_(eq(I('g_eyes',s),0),[put('g_antenna',s,rand(.65,.99))]),
    ]
    return [('primitive_genome', ('s',), primitive),
            ('inherit_genome', ('s', 'a', 'b'), inherited)]
