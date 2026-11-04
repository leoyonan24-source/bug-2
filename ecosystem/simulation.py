"""Fixed-slot life cycle, renewable resources, spatial index and sexual reproduction."""
from .dsl import *
from .state import ENTITY, GENES, LISTS as STATE_LISTS

VARIABLES = {
    'life_slot': 0, 'life_init': 0, 'life_cells': 0, 'life_index': 0,
    'life_maturity': 0, 'life_cost': 0, 'life_diameter': 0,
    'food_slot': 0, 'food_scan': 0, 'food_patch': 0,
    'food_spawn_x': 0, 'food_spawn_y': 0, 'food_accumulator': 0,
    'birth_slot': 0, 'birth_scan': 0, 'birth_dx': 0, 'birth_dy': 0,
    'birth_range': 0, 'birth_ok': 0, 'grid_slot': 0, 'grid_cell': 0,
    'grid_x': 0, 'grid_y': 0,
}
LISTS = {}


def both(a, b):
    return and_(a, b)


def clamp_list(name, slot, lo, hi):
    return [if_(lt(I(name, slot), lo), [put(name, slot, lo)]),
            if_(gt(I(name, slot), hi), [put(name, slot, hi)])]


def procedures():
    s, a, b = A('s'), A('a'), A('b')
    init = [command('pen_clear'),
            command('looks_switchbackdropto', BACKDROP=Expr('looks_backdrops', fields={'BACKDROP': 'Microscopic water'}))]
    init += [Stmt('data_hidevariable', fields={'VARIABLE': name}) for name in
             ('Population', 'Algae', 'Status', 'Tick', 'Births', 'Deaths', 'Mean gen')]
    init += [clear(name) for name in STATE_LISTS]
    init += [set_(name, value) for name, value in {
        'Tick': 0, 'NextID': 0, 'Population': 0, 'Births': 0, 'Deaths': 0,
        'Algae': 0, 'Mean size': 0, 'Mean gen': 0, 'Herbivores': 0,
        'Omnivores': 0, 'Carnivores': 0, 'Selected': 0, 'SelectedID': 0,
        'Follow': 0, 'Paused': 0, 'food_accumulator': 0,
        'Attacks':0,'Hits':0,'CombatDeaths':0,'Severed':0,'DebrisCursor':0,
    }.items()]
    init += [set_('Columns', math('ceiling', div(V('WorldWidth'), V('CellSize')))),
             set_('Rows', math('ceiling', div(V('WorldHeight'), V('CellSize'))))]
    init += [repeat(V('Capacity'), [append(name, 0) for name in ENTITY] +
                   [append('g_' + name, 0) for name in GENES])]
    init += [repeat(V('FoodCapacity'), [append(name, 0) for name in
                                     ('FoodX', 'FoodY', 'FoodKind', 'FoodEnergy', 'FoodNext')])]
    init += [repeat(mul(V('Columns'), V('Rows')), [append('CellHead', 0), append('FoodHead', 0)])]
    init += [set_('life_init', 1), repeat(V('InitialPopulation'), [
        if_(not_(gt(V('life_init'), V('Capacity'))), [
            call('primitive_genome', V('life_init')),
            call('reset_entity', V('life_init')),
            put('x', V('life_init'), add(div(V('WorldWidth'), 2), rand(-270, 270))),
            put('y', V('life_init'), add(div(V('WorldHeight'), 2), rand(-220, 220))),
            # Founder juveniles start small and need food to become adults.
            put('growth', V('life_init'), rand(.48, .72)),
            put('age', V('life_init'), rand(6, 18)),
            put('energy', V('life_init'), rand(100, 140)),
            if_(gt(I('g_diet',V('life_init')),.7),[put('growth',V('life_init'),.8),put('age',V('life_init'),25)]),
            put('generation', V('life_init'), 0),
            put('lineage', V('life_init'), add(floor(div(sub(V('life_init'),1),7)),1)),
            change('Population', 1),
        ]),
        change('life_init', 1),
    ])]
    init += [repeat(24,[append(n,0) for n in ('DebrisX','DebrisY','DebrisLife','DebrisPart','DebrisAngle','DebrisScale','DebrisHue')])]
    init += [repeat(140, [call('grow_algae')]), call('rebuild_grid')]

    reset = [put(name, s, 0) for name in ENTITY]
    reset += [change('NextID', 1), put('uid', s, V('NextID')), put('alive', s, 1),
              put('heading', s, rand(0, 359)), put('growth', s, .28),
              put('health', s, 100), put('energy', s, 55),
              put('behavior', s, 'newborn')]

    # Inputs are copied by Scratch procedure argument reporters, so nested calls
    # cannot invalidate the parent's slot while finding a free food slot.
    spawn = [set_('food_slot', 0), set_('food_scan', 1),
             until(or_(gt(V('food_scan'), V('FoodCapacity')), gt(V('food_slot'), 0)), [
                 if_(not_(gt(I('FoodEnergy', V('food_scan')), 0)), [set_('food_slot', V('food_scan'))]),
                 change('food_scan', 1),
             ]),
             # Carrion gets a slot even in an algae-saturated world; otherwise a
             # thriving grazer bloom would make scavenging physically impossible.
             if_(and_(eq(V('food_slot'), 0), eq(A('kind'), 2)), [
                 set_('food_scan', 1),
                 until(or_(gt(V('food_scan'), V('FoodCapacity')), gt(V('food_slot'), 0)), [
                     if_(eq(I('FoodKind', V('food_scan')), 1), [
                         set_('food_slot', V('food_scan')), change('Algae', -1),
                     ]), change('food_scan', 1),
                 ]),
             ]),
             if_(gt(V('food_slot'), 0), [
                 put('FoodX', V('food_slot'), A('x')),
                 put('FoodY', V('food_slot'), A('y')),
                 put('FoodKind', V('food_slot'), A('kind')),
                 put('FoodEnergy', V('food_slot'), A('energy')),
                 put('FoodNext', V('food_slot'), 0),
                 if_(eq(A('kind'), 1), [change('Algae', 1)]),
             ])]

    # Regeneration is patchy but does not refill a creature's current cell.
    # The broad central patch makes the starting ecosystem immediately viable.
    algae = [set_('food_patch', rand(1, 4)),
             if_(lt(V('food_patch'), 3), [
                 set_('food_spawn_x', add(div(V('WorldWidth'), 2), rand(-600, 600))),
                 set_('food_spawn_y', add(div(V('WorldHeight'), 2), rand(-450, 450))),
             ], [set_('food_spawn_x', rand(20, sub(V('WorldWidth'), 20))),
                 set_('food_spawn_y', rand(20, sub(V('WorldHeight'), 20)))]),
             if_(lt(V('food_spawn_x'), 5), [set_('food_spawn_x', 5)]),
             if_(gt(V('food_spawn_x'), sub(V('WorldWidth'), 5)), [set_('food_spawn_x', sub(V('WorldWidth'), 5))]),
             if_(lt(V('food_spawn_y'), 5), [set_('food_spawn_y', 5)]),
             if_(gt(V('food_spawn_y'), sub(V('WorldHeight'), 5)), [set_('food_spawn_y', sub(V('WorldHeight'), 5))]),
             call('spawn_food', 1, V('food_spawn_x'), V('food_spawn_y'), rand(8, 13))]

    death = [if_(eq(I('alive', s), 1), [
        put('alive', s, 0), put('health', s, 0), put('behavior', s, 'dead'),
        change('Population', -1), change('Deaths', 1),
        call('spawn_food', 2, I('x', s), I('y', s),
             add(18, mul(I('g_size', s), I('growth', s)))),
    ])]
    eaten = [if_(eq(I('alive', s), 1), [
        put('alive', s, 0), put('health', s, 0), put('behavior', s, 'eaten'),
        change('Population', -1), change('Deaths', 1),
    ])]

    # Spatially indexed, doubly buffered decisions are unnecessary at 80 entities;
    # rebuilding once per tick bounds neighborhood scans while preserving live interactions.
    grid = [set_('grid_slot', 1),
            repeat(L('CellHead'), [put('CellHead', V('grid_slot'), 0), put('FoodHead', V('grid_slot'), 0), change('grid_slot', 1)]),
            set_('grid_slot', 1), repeat(V('Capacity'), [
                put('next', V('grid_slot'), 0),
                if_(eq(I('alive', V('grid_slot')), 1), [
                    call('world_cell', I('x', V('grid_slot')), I('y', V('grid_slot'))),
                    put('next', V('grid_slot'), I('CellHead', V('grid_cell'))),
                    put('CellHead', V('grid_cell'), V('grid_slot')),
                ]), change('grid_slot', 1),
            ]), set_('grid_slot', 1), repeat(V('FoodCapacity'), [
                put('FoodNext', V('grid_slot'), 0),
                if_(gt(I('FoodEnergy', V('grid_slot')), 0), [
                    call('world_cell', I('FoodX', V('grid_slot')), I('FoodY', V('grid_slot'))),
                    put('FoodNext', V('grid_slot'), I('FoodHead', V('grid_cell'))),
                    put('FoodHead', V('grid_cell'), V('grid_slot')),
                ]), change('grid_slot', 1),
            ])]
    cell = [set_('grid_x', floor(div(A('x'), V('CellSize')))),
            set_('grid_y', floor(div(A('y'), V('CellSize')))),
            if_(lt(V('grid_x'), 0), [set_('grid_x', 0)]),
            if_(lt(V('grid_y'), 0), [set_('grid_y', 0)]),
            if_(not_(lt(V('grid_x'), V('Columns'))), [set_('grid_x', sub(V('Columns'), 1))]),
            if_(not_(lt(V('grid_y'), V('Rows'))), [set_('grid_y', sub(V('Rows'), 1))]),
            set_('grid_cell', add(add(V('grid_x'), mul(V('grid_y'), V('Columns'))), 1))]

    parent_base = lambda p: and_(eq(I('alive', p), 1), and_(gt(I('growth', p), .78),
        and_(gt(I('age', p), add(18, mul(I('g_size', p), .2))),
             and_(gt(I('energy', p), 95), not_(gt(I('cooldown', p), 0))))))
    parent_ready = lambda p: and_(parent_base(p),gt(I('health',p),40))
    birth = [set_('birth_ok', 0),
             if_(and_(not_(eq(a, b)), and_(parent_ready(a), parent_ready(b))), [
                 set_('birth_dx', sub(I('x', a), I('x', b))),
                 set_('birth_dy', sub(I('y', a), I('y', b))),
                 set_('birth_range', add(div(add(mul(I('g_size', a), I('growth', a)), mul(I('g_size', b), I('growth', b))), 2), 8)),
                 if_(and_(lt(add(mul(V('birth_dx'), V('birth_dx')), mul(V('birth_dy'), V('birth_dy'))), mul(V('birth_range'), V('birth_range'))),
                          and_(lt(abs_(sub(I('g_diet', a), I('g_diet', b))), .5),
                               and_(lt(I('g_size', a), mul(I('g_size', b), 2)), lt(I('g_size', b), mul(I('g_size', a), 2))))), [
                     set_('birth_ok', 1),
                     # Direct parent/child pairings are disallowed. Sibling populations
                     # remain viable in small ecosystems without artificial founders.
                     if_(or_(eq(I('uid', a), I('parent_a', b)), eq(I('uid', a), I('parent_b', b))), [set_('birth_ok', 0)]),
                     if_(or_(eq(I('uid', b), I('parent_a', a)), eq(I('uid', b), I('parent_b', a))), [set_('birth_ok', 0)]),
                 ]),
             ]),
             if_(eq(V('birth_ok'), 1), [
                 set_('birth_slot', 0), set_('birth_scan', 1),
                 until(or_(gt(V('birth_scan'), V('Capacity')), gt(V('birth_slot'), 0)), [
                     if_(eq(I('alive', V('birth_scan')), 0), [set_('birth_slot', V('birth_scan'))]), change('birth_scan', 1),
                 ]),
                 if_(gt(V('birth_slot'), 0), [
                     call('inherit_genome', V('birth_slot'), a, b),
                     call('reset_entity', V('birth_slot')),
                     put('x', V('birth_slot'), div(add(I('x', a), I('x', b)), 2)),
                     put('y', V('birth_slot'), div(add(I('y', a), I('y', b)), 2)),
                     put('parent_a', V('birth_slot'), I('uid', a)),
                     put('parent_b', V('birth_slot'), I('uid', b)),
                     put('lineage', V('birth_slot'), I('lineage', a)),
                     put('generation', V('birth_slot'), add(I('generation', a), 1)),
                     if_(gt(I('generation', b), I('generation', a)), [put('generation', V('birth_slot'), add(I('generation', b), 1))]),
                     put('energy', a, sub(I('energy', a), add(35, mul(I('g_size', a), .15)))),
                     put('energy', b, sub(I('energy', b), add(35, mul(I('g_size', b), .15)))),
                     put('cooldown', a, div(140, I('g_fertility', a))),
                     put('cooldown', b, div(140, I('g_fertility', b))),
                     put('behavior', a, 'reproducing'), put('behavior', b, 'reproducing'),
                     change('Births', 1), change('Population', 1),
                 ]),
             ])]

    # Fitness costs are paid regardless of visibility. Armor, spikes, mouths,
    # appendages, vision and speed all have nonzero upkeep.
    cost = .032
    for term in (
        mul(mul(I('g_speed', s), I('g_speed', s)), .004),
        mul(I('g_size', s), .001), mul(I('g_armor', s), .028),
        mul(I('g_spike', s), .018), mul(I('g_jaw', s), .02),
        mul(I('g_limbs', s), .006), mul(I('g_vision', s), .00008),
        mul(I('g_antenna', s), .008), mul(I('g_reach', s), .006),
        mul(I('g_fertility', s), .008),mul(I('g_segments',s),.008),mul(I('g_tail',s),.01),
    ):
        cost = add(cost, term)
    lifecycle = [if_(gt(I('flash',s),0),[put('flash',s,sub(I('flash',s),1))]),if_(gt(I('attack_timer',s),0),[put('attack_timer',s,sub(I('attack_timer',s),1))]),put('age', s, add(I('age', s), .08)),
                 if_(gt(I('cooldown', s), 0), [put('cooldown', s, sub(I('cooldown', s), 1))]),
                 set_('life_cost', div(cost, I('g_efficiency', s))),
                 if_(gt(I('age', s), mul(I('g_lifespan', s), .75)), [change('life_cost', .04)]),
                 put('energy', s, sub(I('energy', s), V('life_cost'))),
                 if_(and_(lt(I('growth', s), 1), gt(I('energy', s), 35)), [
                     put('growth', s, add(I('growth', s), div(.052, I('g_size', s)))),
                     put('energy', s, sub(I('energy', s), .065)),
                 ]),
                 if_(gt(I('growth', s), 1), [put('growth', s, 1)]),
                 if_(and_(gt(I('energy', s), 65), gt(I('health', s), 0)), [
                     put('health', s, add(I('health', s), .075)),
                     put('wound_limb', s, sub(I('wound_limb', s), .0004)),
                     put('wound_mouth', s, sub(I('wound_mouth', s), .0004)),
                     put('wound_armor', s, sub(I('wound_armor', s), .0002)),
                 ]),
                 if_(lt(I('energy', s), 5), [put('health', s, sub(I('health', s), .22))]),
                 if_(gt(I('age', s), I('g_lifespan', s)), [put('health', s, sub(I('health', s), .2))]),
                 *clamp_list('energy', s, 0, 190), *clamp_list('health', s, 0, 100),
                 *clamp_list('wound_limb', s, 0, 1), *clamp_list('wound_mouth', s, 0, 1), *clamp_list('wound_armor', s, 0, 1),
                 if_(not_(gt(I('health', s), 0)), [call('die', s)])]

    tick = [call('age_debris'),change('Tick', 1), change('food_accumulator', V('AlgaeRate')),
            repeat(floor(V('food_accumulator')), [call('grow_algae')]),
            set_('food_accumulator', sub(V('food_accumulator'), floor(V('food_accumulator')))),
            # Carrion decays and cannot accumulate forever when predators disappear.
            set_('life_index', 1), repeat(V('FoodCapacity'), [
                if_(and_(eq(I('FoodKind', V('life_index')), 2), gt(I('FoodEnergy', V('life_index')), 0)), [
                    put('FoodEnergy', V('life_index'), sub(I('FoodEnergy', V('life_index')), .025)),
                    if_(lt(I('FoodEnergy', V('life_index')), 0), [put('FoodEnergy', V('life_index'), 0)]),
                ]), change('life_index', 1),
            ]), call('rebuild_grid'),
            set_('life_slot', 1), repeat(V('Capacity'), [
                if_(eq(I('alive', V('life_slot')), 1), [
                    call('life_cycle', V('life_slot')),
                    if_(eq(I('alive', V('life_slot')), 1), [call('decide', V('life_slot')), call('interact', V('life_slot'))]),
                ]), change('life_slot', 1),
            ])]
    return [
        ('initialize', (), init), ('reset_entity', ('s',), reset),
        ('spawn_food', ('kind', 'x', 'y', 'energy'), spawn), ('grow_algae', (), algae),
        ('die', ('s',), death), ('die_eaten', ('s',), eaten),
        ('world_cell', ('x', 'y'), cell), ('rebuild_grid', (), grid),
        ('birth', ('a', 'b'), birth), ('life_cycle', ('s',), lifecycle), ('simulate_tick', (), tick),
    ]
