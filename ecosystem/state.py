"""Shared entity schema. Fixed slots avoid invalidating IDs and parent records."""
# name: (minimum, maximum, primitive initial minimum, initial maximum, mutation step)
GENES = {
 'territory': (0, 1, .25, .8, .14),
 'limb_type': (0, 2, 0, 2, 1),
 'segments': (1, 3, 1, 2, 1),
 'tail': (0, 1, .1, .8, .15),
 'size': (14, 65, 18, 26, 2),
 'speed': (0.7, 5.5, 1.5, 2.8, .25),
 'armor': (0, 1, .05, .5, .14),
 'spike': (0, 1, .02, .45, .15),
 'jaw': (.05, 1, .08, .28, .12),
 'limbs': (0, 4, 0, 3, 1),
 'antenna': (0, 1, .05, .9, .16),
 'body': (0, 2, 0, 2, 1),
 'hue': (0, 190, 0, 35, 6),
 'aspect': (.7, 1.5, .9, 1.1, .08),
 'reach': (.5, 1.6, .7, .9, .08),
 'eyes': (0, 3, 0, 2, 1),
 'asymmetry': (-.25, .25, 0, 0, .04),
 'diet': (0, 1, .02, .22, .12),
 'aggression': (0, 1, .1, .4, .06),
 'fear': (0, 1, .4, .8, .06),
 'vision': (65, 190, 90, 145, 8),
 'turn': (3, 22, 7, 14, 1.5),
 'efficiency': (.65, 1.4, .9, 1.1, .05),
 'fertility': (.5, 1.5, .9, 1.1, .06),
 'lifespan': (160, 420, 210, 290, 15),
 'mutation': (.05, .55, .22, .35, .06),
}
ENTITY = ['alive','uid','x','y','heading','age','growth','energy','health','wound_limb','wound_mouth','wound_armor','generation','parent_a','parent_b','lineage','cooldown','behavior','target','target_kind','dx','dy','next','lost_left','lost_right','lost_jaw','lost_armor','lost_antenna','lost_eye','flash','attack_timer','last_attacker','attacker_uid','kills']
LISTS = {name: [] for name in ENTITY}
LISTS.update({'g_'+name: [] for name in GENES})
LISTS.update({name: [] for name in ['FoodX','FoodY','FoodKind','FoodEnergy','FoodNext','CellHead','FoodHead','PopulationHistory','DebrisX','DebrisY','DebrisLife','DebrisPart','DebrisAngle','DebrisScale','DebrisHue']})
VARIABLES = {
 'Capacity':80, 'InitialPopulation':42,'FoodCapacity':500,'AlgaeRate':2,
 'WorldWidth':2400,'WorldHeight':1800,'CellSize':200,'Columns':12,'Rows':9,
 'Attacks':0,'Hits':0,'CombatDeaths':0,'Severed':0,'DebrisCursor':0,
 'Tick':0,'NextID':0,'Population':0,'Births':0,'Deaths':0,'Algae':0,
 'Mean size':0,'Mean gen':0,'Herbivores':0,'Omnivores':0,'Carnivores':0,
 'Paused':0,'Steps':1,'Selected':0,'SelectedID':0,'Follow':0,
 'CameraX':1200,'CameraY':900,'Zoom':.8,'TargetZoom':.8,
 'i':0,'j':0,'k':0,'f':0,'cell':0,'cx':0,'cy':0,'neighbor':0,
}
