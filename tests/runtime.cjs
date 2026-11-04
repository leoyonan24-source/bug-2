/* Actual Scratch VM + Chromium integration checks. Requires playwright-core. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright-core');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => {if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);});
  try {
    await page.addInitScript(() => {
      let seed = 20261104;
      Math.random = () => {seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296;};
    });
    await page.goto(process.env.EDITOR_URL || 'http://127.0.0.1:8601/');
    await page.waitForFunction(() => window.projectLoaded, null, {timeout: 60000});
    await page.getByTitle('Go', {exact: true}).click();
    await page.waitForFunction(() => Number(vm.runtime.getTargetForStage().variables['v:Tick'].value) > 4);
    await page.evaluate(() => {
      window.testStage = vm.runtime.getTargetForStage();
      window.testTarget = vm.runtime.targets.find(t => t.getName() === 'Ecosystem');
      window.value = name => testStage.variables['v:' + name].value;
      window.list = name => testStage.variables['l:' + name].value;
      window.setValue = (name, v) => {testStage.variables['v:' + name].value = v;};
      window.setItem = (name, index, v) => {list(name)[index - 1] = v;};
      window.testCount = 0;
      // Inject a caller, not replacement simulation logic. The genuine Scratch
      // sequencer executes the generated procedure and its argument reporters.
      window.startCall = (name, args = []) => {
        const blocks = testTarget.blocks;
        const proto = Object.values(blocks._blocks).find(b => b.opcode === 'procedures_prototype' && b.mutation.proccode.split(' %s')[0] === name);
        if (!proto) throw Error('Procedure missing: ' + name);
        const id = '__test_call_' + (++testCount);
        const ids = JSON.parse(proto.mutation.argumentids);
        if (ids.length !== args.length) throw Error('Argument count: ' + name);
        const inputs = {};
        ids.forEach((arg, i) => {
          const number = id + '_arg' + i;
          blocks.createBlock({id: number, opcode: 'text', next: null, parent: id,
            inputs: {}, fields: {TEXT: {name: 'TEXT', value: String(args[i])}}, shadow: true, topLevel: false});
          inputs[arg] = {name: arg, block: number, shadow: number};
        });
        blocks.createBlock({id, opcode: 'procedures_call', next: null, parent: null,
          inputs, fields: {}, shadow: false, topLevel: true, mutation: {...proto.mutation}});
        vm.runtime._pushThread(id, testTarget, {stackClick: true});
        return id;
      };
      // Batch calls through one additional warp procedure to measure the real
      // engine without wall-clock waits or renderer cost between every tick.
      window.addBatch = () => {
        const b = testTarget.blocks;
        const code = '__test_advance';
        b.createBlock({id: code + '_def', opcode:'procedures_definition', next:code + '_repeat', parent:null, topLevel:true, shadow:false,
          inputs:{custom_block:{name:'custom_block',block:code+'_proto',shadow:code+'_proto'}},fields:{}});
        b.createBlock({id:code+'_proto',opcode:'procedures_prototype',next:null,parent:code+'_def',topLevel:false,shadow:true,inputs:{},fields:{},
          mutation:{tagName:'mutation',children:[],proccode:code,argumentids:'[]',argumentnames:'[]',argumentdefaults:'[]',warp:'true'}});
        b.createBlock({id:code+'_count',opcode:'math_number',next:null,parent:code+'_repeat',topLevel:false,shadow:true,inputs:{},fields:{NUM:{name:'NUM',value:100}}});
        b.createBlock({id:code+'_tick',opcode:'procedures_call',next:null,parent:code+'_repeat',topLevel:false,shadow:false,inputs:{},fields:{},
          mutation:{tagName:'mutation',children:[],proccode:'simulate_tick',argumentids:'[]',warp:'true'}});
        b.createBlock({id:code+'_repeat',opcode:'control_repeat',next:null,parent:code+'_def',topLevel:false,shadow:false,
          inputs:{TIMES:{name:'TIMES',block:code+'_count',shadow:code+'_count'},SUBSTACK:{name:'SUBSTACK',block:code+'_tick',shadow:null}},fields:{}});
      };
      vm.stopAll();
      // Temporary callers do not exist in the Blockly workspace. Suppress only
      // editor highlighting, whose callbacks otherwise reject those test IDs.
      for (const event of ['SCRIPT_GLOW_ON','SCRIPT_GLOW_OFF','BLOCK_GLOW_ON','BLOCK_GLOW_OFF']) vm.removeAllListeners(event);
      addBatch();
    });
    async function call(name, ...args) {
      const id = await page.evaluate(({name, args}) => startCall(name, args), {name, args});
      await page.waitForFunction(id => !vm.runtime.threads.some(t => t.topBlock === id), id, {timeout: 120000, polling: 25});
    }
    async function state() {
      return page.evaluate(() => ({...Object.fromEntries(['Tick','Population','Births','Deaths','Algae','Mean gen','Carnivores','Attacks','Hits','CombatDeaths','Severed'].map(n => [n, value(n)])),Carnivores:list('alive').filter((v,i)=>Number(v)===1&&Number(list('g_diet')[i])>.7).length}));
    }
    await call('initialize');
    assert.equal((await state()).Population, 42);
    assert.equal((await state()).Algae, 140);
    await call('update_stats');assert.equal(Number((await state()).Carnivores),6,'Mixed founders must include real carnivores');
    assert(await page.evaluate(()=>list('g_eyes').slice(0,42).some(v=>Number(v)===0)),'Eyeless founders must be possible');
    const before = await page.evaluate(() => ({x:[...list('x')],energy:[...list('energy')],growth:[...list('growth')]}));
    await call('__test_advance');
    const after = await page.evaluate(() => ({x:[...list('x')],energy:[...list('energy')],growth:[...list('growth')]}));
    assert(after.x.some((x,i) => Number(x) !== Number(before.x[i])), 'Organisms must move');
    assert(after.growth.some((x,i) => Number(x) > Number(before.growth[i])), 'Organisms must grow');
    assert(after.energy.some((x,i) => Number(x) > Number(before.energy[i])), 'Natural foraging must increase some energies');
    console.log('PASS actual VM initialization, movement, natural feeding and growth', await state());

    await call('initialize');
    await page.evaluate(() => {
      for (const s of [1,2]) {
        setItem('growth',s,1);setItem('age',s,40);setItem('energy',s,170);
        setItem('x',s,1200+s);setItem('y',s,900);setItem('cooldown',s,0);
      }
    });
    await call('birth', 1, 2);
    const child = await page.evaluate(() => ({births:value('Births'),pop:value('Population'),pa:list('parent_a')[42],pb:list('parent_b')[42],
      gen:list('generation')[42],growth:list('growth')[42],e1:list('energy')[0],e2:list('energy')[1],id:list('uid')[42]}));
    assert.equal(Number(child.births),1);assert.equal(Number(child.pop),43);
    assert.equal(Number(child.pa),1);assert.equal(Number(child.pb),2);assert.equal(Number(child.gen),1);
    assert(Number(child.growth)<.4 && Number(child.e1)<135 && Number(child.e2)<135);
    await call('birth',1,2);assert.equal(Number((await state()).Births),1,'Cooldown prevents free repeated births');
    console.log('PASS actual VM two-parent inheritance, newborn, parental costs and cooldown');

    await page.evaluate(() => {
      setItem('x',2,1800);setItem('energy',1,170);setItem('energy',2,170);setItem('cooldown',1,0);setItem('cooldown',2,0);
    });
    await call('birth',1,2);assert.equal(Number((await state()).Births),1,'Distant parents cannot reproduce');
    await call('die', 3);await call('die',3);assert.equal(Number((await state()).Deaths),1,'Death is idempotent');
    await page.evaluate(() => {setItem('health',4,0);setItem('energy',4,170);});
    await call('life_cycle',4);
    assert.equal(await page.evaluate(() => Number(list('alive')[3])),0,'Zero-health organism cannot resurrect through healing');
    console.log('PASS contact requirement, death and zero-health handling');

    await call('initialize');
    await page.evaluate(() => {
      for(const s of [1,2]) {setItem('x',s,1200+s);setItem('y',s,900);setItem('growth',s,1);setItem('health',s,100);}
      setItem('g_size',1,60);setItem('g_size',2,16);setItem('g_jaw',1,1);setItem('g_diet',1,1);
      setItem('g_armor',2,0);setItem('g_spike',2,0);setItem('g_aggression',1,1);
    });
    await call('attack',1,2);
    assert.equal(await page.evaluate(() => Number(list('alive')[1])),0,'Suitable large jaw can swallow tiny prey');
    console.log('PASS actual VM predation/swallowing');

    await call('initialize');
    await page.evaluate(() => {
      for(const s of [1,2]) {setItem('growth',s,1);setItem('g_size',s,30);setItem('health',s,100);setItem('energy',s,150);setItem('g_jaw',s,.4);}
      setItem('g_armor',2,.5);setItem('g_spike',2,.7);setItem('g_aggression',2,.6);
    });
    for(let n=0;n<8;n++) await call('attack',1,2);
    const injuries=await page.evaluate(()=>({a:Number(list('health')[0]),b:Number(list('health')[1]),
      wounds:['wound_limb','wound_mouth','wound_armor'].reduce((sum,n)=>sum+Number(list(n)[1]),0)}));
    assert(injuries.a<100&&injuries.b<100&&injuries.wounds>0,'Combat must injure and retaliate');
    console.log('PASS actual VM injuries and defensive retaliation',injuries);

    await call('initialize');
    await page.evaluate(()=>{setItem('g_limbs',1,2);setItem('g_limb_type',1,0);setItem('g_jaw',1,.8);setItem('g_armor',1,.8);setItem('g_antenna',1,.8);setItem('g_eyes',1,2);});
    await call('detach_part',1,0);await call('detach_part',1,0);await call('detach_part',1,0);
    await call('detach_part',1,2);await call('detach_part',1,3);await call('detach_part',1,4);await call('detach_part',1,5);
    const loss=await page.evaluate(()=>({left:Number(list('lost_left')[0]),right:Number(list('lost_right')[0]),jaw:Number(list('lost_jaw')[0]),armor:Number(list('lost_armor')[0]),antenna:Number(list('lost_antenna')[0]),eye:Number(list('lost_eye')[0]),total:Number(value('Severed')),debris:list('DebrisLife').filter(v=>Number(v)>0).length}));
    assert.equal(loss.left,2);assert.equal(loss.right,0);assert.equal(loss.jaw,1);assert.equal(loss.armor,1);assert.equal(loss.antenna,1);assert.equal(loss.eye,1);assert.equal(loss.total,6);assert.equal(loss.debris,6);
    await call('life_cycle',1);assert.equal(await page.evaluate(()=>Number(list('lost_left')[0])),2,'Healing must not restore severed limbs');
    await page.evaluate(()=>{list('alive').fill(0);setItem('alive',1,1);list('FoodKind').fill(0);list('FoodEnergy').fill(0);setItem('wound_limb',1,0);setItem('lost_left',1,0);setItem('lost_right',1,0);setItem('g_fear',1,0);setItem('energy',1,100);setItem('x',1,1200);setItem('y',1,900);});
    await call('rebuild_grid');await call('decide',1);const intactSpeed=await page.evaluate(()=>Number(value('ai_speed')));
    await page.evaluate(()=>{setItem('lost_left',1,2);setItem('lost_right',1,2);setItem('x',1,1200);setItem('y',1,900);});
    await call('decide',1);assert((await page.evaluate(()=>Number(value('ai_speed'))))<intactSpeed,'Permanent paddle loss must reduce propulsion');
    assert.equal(await page.evaluate(()=>Array.from(vm.runtime._monitorState.values()).filter(m=>m.visible).length),0,'No Scratch variables or lists should be visible');
    console.log('PASS permanent part loss, exact detached debris, eye/antenna loss, healing persistence, propulsion penalty and monitor-free UI',loss);
    await call('initialize');
    await page.evaluate(()=>{setItem('energy',3,0);setItem('health',3,.1);});
    await call('life_cycle',3);assert.equal(await page.evaluate(()=>Number(list('alive')[2])),0,'Starvation must kill');
    await page.evaluate(()=>{setItem('age',4,Number(list('g_lifespan')[3])+1);setItem('health',4,.1);setItem('energy',4,100);});
    await call('life_cycle',4);assert.equal(await page.evaluate(()=>Number(list('alive')[3])),0,'Senescence must kill');
    console.log('PASS actual VM starvation and senescence');

    await call('initialize');
    await page.evaluate(()=>{list('alive').fill(0);setValue('AlgaeRate',.25);});
    for(let n=0;n<4;n++) await call('simulate_tick');
    assert.equal(Number((await state()).Algae),141,'Fractional regeneration must accumulate across ticks');
    await page.evaluate(()=>setValue('AlgaeRate',2));
    console.log('PASS fractional algae regeneration');

    await call('initialize');
    const naturalStart=Date.now();
    const naturalBatches=Number(process.env.NATURAL_BATCHES || 40);
    for(let batch=0;batch<naturalBatches;batch++) {
      await call('__test_advance');
      if ((batch+1)%10===0) console.log('Natural ecology progress',await state());
    }
    await call('update_ui');
    const natural = await state();
    const invariants = await page.evaluate(() => {
      const numeric=['x','y','health','energy','growth','g_size','g_speed','g_diet','g_armor','g_mutation'];
      const finite=numeric.every(n=>list(n).every(v=>Number.isFinite(Number(v))));
      return {finite,alive:list('alive').filter(v=>Number(v)===1).length,
        inside:list('x').every(v=>v>=0&&v<=value('WorldWidth'))&&list('y').every(v=>v>=0&&v<=value('WorldHeight')),
        maxgen:Math.max(...list('generation').map(Number))};
    });
    assert(invariants.finite&&invariants.inside);assert.equal(invariants.alive,Number(natural.Population));
    assert(Number(natural.Births)>0,'Natural autonomous mating must occur');
    assert(invariants.maxgen>0);
    if (naturalBatches>=40) assert(Number(natural.Deaths)>0,'Aging and mortality must operate over a full life cycle');
    console.log(`PASS natural ${naturalBatches*100}-tick ecology, births, finite state and bounds`,natural,invariants,`elapsed ${Date.now()-naturalStart}ms`);

    // Render a diagnostic specimen with expressed traits, without injecting it
    // into the delivered founder population or claiming it evolved naturally.
    await page.evaluate(() => {
      setItem('alive',1,1);setItem('x',1,1200);setItem('y',1,900);setItem('growth',1,1);
      setItem('g_size',1,45);setItem('g_armor',1,.65);setItem('g_spike',1,.6);setItem('g_jaw',1,.8);
      setItem('g_limbs',1,2);setItem('g_antenna',1,.8);setItem('g_eyes',1,2);setItem('health',1,100);
      setValue('CameraX',1200);setValue('CameraY',900);setValue('Zoom',2.2);setValue('TargetZoom',2.2);
      setValue('Selected',1);setValue('SelectedID',list('uid')[0]);
    });
    await call('render_world');await call('update_ui');await call('draw_ui');
    await page.getByTitle('Full Screen Control',{exact:true}).click();
    const artifactDir=process.env.ARTIFACT_DIR || '/tmp/ecosystem-runtime';fs.mkdirSync(artifactDir,{recursive:true});
    await page.screenshot({path:path.join(artifactDir,'detailed-specimen.png')});
    assert.equal(errors.length,0,errors.join('\n'));
    console.log('PASS detailed rendering and UI; no browser errors', artifactDir);
  } finally {await browser.close();}
})().catch(e => {console.error(e);process.exitCode=1;});
