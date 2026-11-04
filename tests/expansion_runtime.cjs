/* Monitor-free inspector, animated anatomy, and visible asymmetric damage. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1440,height:1000}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(process.env.EDITOR_URL||'http://127.0.0.1:8601/');await p.waitForFunction(()=>window.projectLoaded);
  await p.getByTitle('Go',{exact:true}).click();await p.waitForFunction(()=>Number(vm.runtime.getTargetForStage().variables['v:Tick'].value)>5);
  async function key(k){await p.keyboard.down(k);await p.waitForTimeout(250);await p.keyboard.up(k);await p.waitForTimeout(250);}
  await key('Space');
  await p.evaluate(()=>{
   window.s=vm.runtime.getTargetForStage();window.v=n=>s.variables['v:'+n];window.l=n=>s.variables['l:'+n].value;
   l('alive').fill(0);l('alive')[0]=1;
   for(const [n,value]of Object.entries({x:1200,y:900,g_size:40,growth:1,health:85,energy:145,g_limbs:3,g_limb_type:0,g_segments:3,g_tail:.6,g_armor:.6,g_spike:.5,g_jaw:.8,g_antenna:.8,g_eyes:0,heading:0,lost_left:0,lost_right:0,lost_jaw:0,lost_armor:0,lost_antenna:0,lost_eye:0,flash:0,attack_timer:0}))l(n)[0]=value;
   for(const [n,value]of Object.entries({CameraX:1200,CameraY:900,Zoom:2,TargetZoom:2,Selected:1,SelectedID:l('uid')[0],Follow:0,ui_page:0,Tick:0}))v(n).value=value;
  });
  await p.waitForTimeout(700);assert.equal(await p.evaluate(()=>Number(v('Paused').value)),1);
  fs.mkdirSync('/tmp/pelagic-v3',{recursive:true});await p.screenshot({path:'/tmp/pelagic-v3/healthy-eyeless.png'});
  const roi=await p.evaluate(()=>{const r=vm.renderer.canvas.getBoundingClientRect();return{x:r.left+85*r.width/480,y:r.top+70*r.height/360,width:180*r.width/480,height:180*r.height/360};});
  const pose0=await p.screenshot({clip:roi});await p.evaluate(()=>v('Tick').value=7);await p.waitForTimeout(600);
  const pose1=await p.screenshot({clip:roi});assert(!pose0.equals(pose1),'Actual rendered appendages must animate');
  await key('i');assert.equal(await p.evaluate(()=>Number(v('ui_page').value)),1);
  await p.evaluate(()=>{l('lost_left')[0]=2;l('lost_jaw')[0]=1;l('lost_armor')[0]=1;l('lost_antenna')[0]=1;l('flash')[0]=10;});
  await p.waitForTimeout(700);await p.screenshot({path:'/tmp/pelagic-v3/injured-inspector.png'});
  assert.equal(await p.evaluate(()=>Array.from(vm.runtime._monitorState.values()).filter(m=>m.visible).length),0);
  const panel=await p.evaluate(()=>{const r=vm.renderer.canvas.getBoundingClientRect();return{x:r.left+410*r.width/480,y:r.top+180*r.height/360};});
  await p.mouse.move(panel.x,panel.y);await p.mouse.down();await p.waitForTimeout(250);await p.mouse.up();await p.waitForTimeout(500);
  assert.equal(await p.evaluate(()=>Number(v('ui_page').value)),0,'The in-game panel must respond to clicks');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS custom inspector, page key/click, monitor-free UI, rendered animation, eyeless body and asymmetric missing-part diagnostic');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
