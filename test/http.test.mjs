import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {Store} from '../store.mjs';
import {visualChecks,interactionChecks} from '../quality.mjs';
test('HTTP completion rejects bypass and accepts evidence-bound review',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pp-http-')),project=join(dir,'project'),state=join(dir,'state');await mkdir(project);
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const store=await new Store(state,{project,previewRoot:project,url:'http://127.0.0.1:18771/'}).init();const job=await store.create({pageUrl:'http://127.0.0.1:18771/',prompt:'fixture',selection:{selector:'main'}});
 const pic=join(project,'p.png');await writeFile(pic,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64'));
 job.stage='generating';job.generationPrompt='test';await store.image(job,'concept',pic);await store.phase(job,'preview');await store.snapshot(job,[pic]);await store.phase(job,'implementing');await store.phase(job,'checking');await store.image(job,'after',pic);await store.image(job,'comparison',pic);
 const child=spawn(process.execPath,['server.mjs','--project',project,'--preview-root',project,'--url','http://127.0.0.1:18771/','--thread','test-unused','--port',String(port),'--state',state],{cwd:new URL('..',import.meta.url),stdio:['ignore','pipe','pipe']});
 try {
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('server exited')}),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('server timeout')),5000);timer.unref();})]);
  const creds=JSON.parse(await readFile(join(state,'credentials.json')));const url=`http://127.0.0.1:${port}/admin/jobs/${job.id}`;
  const post=(action,body,token=creds.admin)=>fetch(url+'/'+action,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await post('phase',{stage:'done'})).status,400);
  assert.equal((await post('complete',{verification:'looks good'})).status,400);
  assert.equal((await post('review',{},creds.browser)).status,400);
  const report={version:1,sameSceneAndState:true,sameComparisonSize:true,differences:[],assets:[{path:pic,source:'unit fixture',role:'test'}],checks:Object.fromEntries([...visualChecks,...interactionChecks].map(k=>[k,{status:k==='adjacentTone'?'not-applicable':'pass',evidence:'synthetic protocol test'}])),viewports:[{width:1280,height:800,status:'pass',evidence:'fixture',fit:{tool:'sian-fit',width:1280,height:800,status:'pass',problems:[],text:{bodyMedianPx:16,minFontPx:13,smallTextPercent:2,horizontalOverflow:false}}},{width:1024,height:768,status:'pass',evidence:'fixture',fit:{tool:'sian-fit',width:1024,height:768,status:'pass',problems:[],text:{bodyMedianPx:16,minFontPx:13,smallTextPercent:2,horizontalOverflow:false}}}]};
  assert.equal((await post('review',{report})).status,200);
  const response=await post('complete',{verification:'protocol fixture only'});assert.equal(response.status,200);assert.equal((await response.json()).stage,'done');
 } finally {child.kill();await once(child,'exit');await rm(dir,{recursive:true,force:true});}
});
