const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1440,height:1000}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(process.env.EDITOR_URL||'http://127.0.0.1:8601/');await p.waitForFunction(()=>window.projectLoaded);
  await p.getByTitle('Go',{exact:true}).click();
  const val=async n=>p.evaluate(n=>vm.runtime.getTargetForStage().variables['v:'+n].value,n);
  await p.waitForFunction(()=>Number(vm.runtime.getTargetForStage().variables['v:Tick'].value)>5);
  const startTick=Number(await val('Tick')), startTime=Date.now();await p.waitForTimeout(2500);
  console.log('Standard Scratch interactive ticks/sec',((Number(await val('Tick'))-startTick)*1000/(Date.now()-startTime)).toFixed(1));
  async function press(k){await p.keyboard.down(k);await p.waitForTimeout(230);await p.keyboard.up(k);await p.waitForTimeout(230);}
  await press('Space');assert.equal(Number(await val('Paused')),1);
  const pausedTick=Number(await val('Tick'));await p.waitForTimeout(500);assert.equal(Number(await val('Tick')),pausedTick);
  const z=Number(await val('Zoom'));await press('e');assert(Number(await val('Zoom'))>z);
  await press('2');assert.equal(Number(await val('Steps')),3);
  await press('r');assert(Math.abs(Number(await val('Zoom'))-.8)<1e-6);
  const target=await p.evaluate(()=>{
   const s=vm.runtime.getTargetForStage();const item=n=>s.variables['l:'+n].value[0];
   s.variables['l:alive'].value.fill(0);s.variables['l:alive'].value[0]=1;
   s.variables['l:g_size'].value[0]=40;s.variables['l:growth'].value[0]=1;
   s.variables['v:CameraX'].value=item('x');s.variables['v:CameraY'].value=item('y');
   s.variables['v:Zoom'].value=1.5;s.variables['v:TargetZoom'].value=1.5;
   const r=vm.renderer.canvas.getBoundingClientRect();
   return {x:r.left+175*r.width/480,y:r.top+160*r.height/360,id:item('uid')};
  });
  await p.waitForTimeout(350);await p.mouse.move(target.x,target.y);await p.mouse.down();await p.waitForTimeout(250);await p.mouse.up();await p.waitForTimeout(350);
  assert.equal(Number(await val('SelectedID')),Number(target.id));
  await p.mouse.move(target.x+22,target.y);await p.mouse.down();await p.waitForTimeout(250);await p.mouse.up();await p.waitForTimeout(350);
  assert.equal(Number(await val('SelectedID')),Number(target.id),'Close-up body edge must also select the organism');
  await press('f');assert.equal(Number(await val('Follow')),1);
  const oldX=Number(await val('CameraX'));
  await p.mouse.move(target.x,target.y);await p.mouse.down();await p.waitForTimeout(150);
  await p.mouse.move(target.x+35,target.y+20,{steps:8});await p.waitForTimeout(350);await p.mouse.up();await p.waitForTimeout(350);
  assert.equal(Number(await val('Follow')),0);assert.equal(Number(await val('SelectedID')),Number(target.id));
  assert(Math.abs(Number(await val('CameraX'))-oldX)>2);
  const rate=Number(await val('AlgaeRate'));await press(']');assert.equal(Number(await val('AlgaeRate')),rate+.25);
  // Reusing a dead slot must not silently follow the replacement animal.
  await p.evaluate(()=>{const s=vm.runtime.getTargetForStage();s.variables['l:uid'].value[0]=99999;});
  await p.waitForTimeout(400);assert.equal(Number(await val('Selected')),0);
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS pause, speed, zoom, reset, click selection, follow, drag separation, algae adjustment and stable IDs');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
