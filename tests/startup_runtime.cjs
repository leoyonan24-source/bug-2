/* Regress the real File > Load from your computer > green flag journey. */
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1440,height:1000}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(process.env.EDITOR_URL||'http://127.0.0.1:8601/');await p.waitForFunction(()=>window.projectLoaded);
  await p.evaluate(()=>{const original=vm.loadProject.bind(vm);vm.loadProject=(...args)=>{
   window.importedBinary=args[0] instanceof ArrayBuffer||ArrayBuffer.isView(args[0]);
   return original(...args).then(result=>{window.fileImportComplete=true;return result;});
  };});
  await p.getByText('File',{exact:true}).click();
  const chooser=p.waitForEvent('filechooser');
  await p.getByText('Load from your computer',{exact:true}).click();
  await (await chooser).setFiles(path.resolve(__dirname,'../dist/Evolving-Ecosystem.sb3'));
  await p.waitForFunction(()=>window.fileImportComplete);
  const opening=await p.evaluate(()=>({binary:window.importedBinary,editing:vm.editingTarget?.getName(),
   backdrop:vm.runtime.getTargetForStage().getCostumes()[vm.runtime.getTargetForStage().currentCostume].name,
   visible:Array.from(vm.runtime._monitorState.values()).filter(m=>m.visible).length}));
  assert(opening.binary);assert.equal(opening.editing,'START HERE');assert.equal(opening.backdrop,'Start here');assert.equal(opening.visible,0);
  fs.mkdirSync('/tmp/pelagic-startup',{recursive:true});await p.screenshot({path:'/tmp/pelagic-startup/opening.png'});
  await p.getByTitle('Go',{exact:true}).click();
  await p.waitForFunction(()=>Number(vm.runtime.getTargetForStage().variables['v:Tick'].value)>5);
  const before=await p.evaluate(()=>Number(vm.runtime.getTargetForStage().variables['v:Tick'].value));
  const start=Date.now();await p.waitForTimeout(3000);
  const live=await p.evaluate(()=>({tick:Number(vm.runtime.getTargetForStage().variables['v:Tick'].value),
   pop:Number(vm.runtime.getTargetForStage().variables['v:Population'].value),zoom:Number(vm.runtime.getTargetForStage().variables['v:Zoom'].value),
   backdrop:vm.runtime.getTargetForStage().getCostumes()[vm.runtime.getTargetForStage().currentCostume].name,
   visible:Array.from(vm.runtime._monitorState.values()).filter(m=>m.visible).length}));
  assert(live.tick>before);assert(live.pop>0);assert.equal(live.backdrop,'Microscopic water');assert.equal(live.visible,0);assert.equal(live.zoom,.8);
  console.log('PASS actual file import, guide, splash, green flag, live HUD and progressing simulation',opening,live);
  console.log('Interactive simulation ticks/sec:',((live.tick-before)*1000/(Date.now()-start)).toFixed(1));
  await p.getByTitle('Full Screen Control',{exact:true}).click();await p.waitForTimeout(500);await p.screenshot({path:'/tmp/pelagic-startup/running.png'});
  assert.equal(errors.length,0,errors.join('\n'));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
