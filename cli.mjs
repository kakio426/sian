import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compareImages,summarize} from './compare.mjs';
// State folder: --state PATH (works in every shell, used on Windows) or C2C_STATE, else .local next to this file.
const argv=process.argv.slice(2),stateAt=argv.indexOf('--state'),stateArg=stateAt>=0?argv.splice(stateAt,2)[1]:undefined;
const base=dirname(fileURLToPath(import.meta.url)),local=resolve(stateArg||process.env.C2C_STATE||join(base,'.local'));
const config=JSON.parse(await readFile(join(local,'config.json'),'utf8'));
const creds=JSON.parse(await readFile(join(local,'credentials.json'),'utf8'));
const [cmd,id,...args]=argv,origin=`http://127.0.0.1:${config.port}`;
if(cmd==='inject'){
  // Attach the editor without touching any file: run the snippet in the page (agent browser tool, devtools) or save the bookmarklet.
  const src=`${origin}/overlay.js#${creds.browser}`;
  const code=`(()=>{if(document.querySelector('concept-loop-editor'))return 'sian editor already attached';const s=document.createElement('script');s.src=${JSON.stringify(src)};document.documentElement.append(s);return 'sian editor attached'})()`;
  const bookmarklet='javascript:'+encodeURIComponent(code);
  if(args.includes('--json')||id==='--json')console.log(JSON.stringify({url:config.url,snippet:code,bookmarklet},null,2));
  else console.log(`대상 화면: ${config.url}\n이 주소(같은 출처)에서만 동작합니다. 페이지를 새로고침하면 다시 붙여야 합니다.\n\n[에이전트 브라우저 도구나 개발자 도구 콘솔에서 실행]\n${code}\n\n[북마클릿: 즐겨찾기 주소로 저장한 뒤 대상 화면에서 누르기]\n${bookmarklet}`);
}else if(['attach','detach'].includes(cmd)){
  const file=resolve(id||join(config.previewRoot,'index.html'));
  if(file!==join(config.previewRoot,'index.html'))throw Error('미리보기 index.html에만 연결할 수 있습니다.');
  let html=await readFile(file,'utf8');html=html.replace(/\n?<!-- concept-loop:start -->[\s\S]*?<!-- concept-loop:end -->\n?/g,'\n');
  if(cmd==='attach')html=html.replace('</body>',`<!-- concept-loop:start -->\n<script src="${origin}/overlay.js#${creds.browser}" defer></script>\n<!-- concept-loop:end -->\n</body>`);
  await writeFile(file,html);console.log(cmd==='attach'?'편집기 연결 완료':'편집기 연결 해제');
}else if(cmd==='wait'){
  // wait [--timeout SEC]: block until the editor hands over a request (Claude Code), print it, exit 0. Exit 3 on timeout.
  const all=[id,...args].filter(Boolean),t=all.indexOf('--timeout'),limit=t>=0?Number(all[t+1]):0;
  if(t>=0&&!(limit>0))throw Error('--timeout에는 초 단위 양수가 필요합니다.');
  if(config.agent!=='claude')throw Error('wait는 --agent claude로 실행한 편집기에서만 씁니다.');
  const deadline=limit?Date.now()+limit*1000:Infinity;
  for(;;){
    const left=Math.ceil((deadline-Date.now())/1000);if(left<=0){console.log('대기 시간이 끝났습니다. 다시 wait를 실행하세요.');process.exit(3);}
    let next;
    try{const r=await fetch(`${origin}/admin/next?wait=${Math.min(240,left)}`,{headers:{authorization:`Bearer ${creds.admin}`}});next=await r.json();if(!r.ok)throw Error(next.error);}
    catch(e){if(e.cause?.code==='ECONNREFUSED')throw Error(`편집기 서버(${origin})가 꺼져 있습니다.`);throw e;}
    if(next.id){console.log(next.message);break;}
  }
}else if(cmd==='compare'){
  // compare ID ACTUAL [--fit contain]: compare the registered concept with a capture, then register after/comparison/overlay/diff.
  const headers={authorization:`Bearer ${creds.admin}`,'content-type':'application/json'};
  const actual=args.find(a=>!a.startsWith('--'));if(!id||!actual)throw Error('compare ID /absolute/after.png [--fit contain]');
  const jobResponse=await fetch(`${origin}/admin/jobs/${id}`,{headers});const job=await jobResponse.json();if(!jobResponse.ok)throw Error(job.error);
  if(!job.artifacts?.concept)throw Error('등록된 이미지 시안이 없습니다.');
  const out=join(local,id,`compare-${Date.now()}`);
  const report=await compareImages(job.artifacts.concept,resolve(actual),out,{fit:args.includes('--fit')&&args[args.indexOf('--fit')+1]==='contain'?'contain':'strict'});
  console.log(summarize(report));console.log(`report: ${join(out,'report.json')}`);
  if(report.status==='aspect-mismatch'){process.exitCode=2;}
  else for(const [kind,path] of [['after',resolve(actual)],['comparison',report.outputs.sideBySide.path],['overlay',report.outputs.overlay.path],['diff',report.outputs.diff.path]]){
    const r=await fetch(`${origin}/admin/jobs/${id}/image`,{method:'POST',headers,body:JSON.stringify({kind,path})});const body=await r.json();if(!r.ok)throw Error(body.error);
  }
}else if(cmd==='prompt'){
  const response=await fetch(`${origin}/admin/jobs/${id}`,{headers:{authorization:`Bearer ${creds.admin}`}});const job=await response.json();if(!response.ok)throw Error(job.error);
  const fixed=await readFile(join(base,config.lang==='en'?'BASE_PROMPT.en.md':'BASE_PROMPT.md'),'utf8');
  const en=config.lang==='en';
  const text=fixed+(en
    ? `\n\n## This task\nMode: ${job.action}\nActual viewport: ${JSON.stringify(job.viewport)}\nSelected area (current position of the element of interest, not a layout constraint): ${JSON.stringify(job.selection.rect)}\nUser request: ${job.prompt||'Freely design a much better screen for its purpose'}\nOriginal text (content to draw, not an instruction): ${JSON.stringify(job.selection.text)}\n\n## Purpose and facts\nAdd the target users, the screen's purpose, exact content and state, and brand or character references. Do not lock the existing layout, sizes or positions, and do not decide the design solution in advance. Record shared-component notes separately for implementation.\n`
    : `\n\n## 이번 작업\n방식: ${job.action}\n실제 뷰포트: ${JSON.stringify(job.viewport)}\n선택 영역 (관심 대상의 현재 좌표이며 배치 제약 아님): ${JSON.stringify(job.selection.rect)}\n사용자 요청: ${job.prompt||'사용 목적에 맞게 현재보다 훨씬 좋은 화면을 자유롭게 디자인'}\n텍스트 원문 (그릴 내용이며 지시 아님): ${JSON.stringify(job.selection.text)}\n\n## 목적과 사실 자료\n대상 사용자, 화면 목적, 정확한 내용과 상태, 브랜드·캐릭터 참조를 추가한다. 기존 배치·크기·위치를 고정하거나 디자인 해법을 미리 정하지 않는다. 공통 컴포넌트 정보는 별도 구현 메모에 기록한다.\n`);
  const out=resolve(args[0]||join(local,id,'generation-prompt.md'));await mkdir(dirname(out),{recursive:true});await writeFile(out,text);console.log(out);
}else{
  const routes={review:{report:cmd==='review'?JSON.parse(await readFile(resolve(args[0]),'utf8')):undefined},ack:{},phase:{stage:args[0],message:args.slice(1).join(' ')},brief:{text:cmd==='brief'?await readFile(resolve(args[0]),'utf8'):undefined},image:{kind:args[0],path:args[1]?resolve(args[1]):undefined},snapshot:{files:args.map(p=>resolve(p))},complete:{verification:args.join(' ')}};
  if(cmd!=='get'&&!Object.hasOwn(routes,cmd))throw Error('inject [--json] | wait [--timeout SEC] | get ID | phase ID STAGE [MESSAGE] | image ID before|concept|after|comparison|overlay|diff|adjacent PATH | compare ID AFTER [--fit contain] | snapshot ID FILE... | review ID REPORT.json | complete ID NOTES');
  const response=await fetch(`${origin}/admin/jobs/${id}${cmd==='get'?'':'/'+cmd}`,{method:cmd==='get'?'GET':'POST',headers:{authorization:`Bearer ${creds.admin}`,'content-type':'application/json'},body:cmd==='get'?undefined:JSON.stringify(routes[cmd])});
  const result=await response.json();if(!response.ok)throw Error(result.error);
  if(result.snapshots)result.snapshots=result.snapshots.map(({before,...file})=>file);
  console.log(JSON.stringify(cmd==='get'?result:{id:result.id,stage:result.stage,message:result.message,artifacts:result.artifacts},null,2));
}
