(() => {
  if(document.querySelector('concept-loop-editor'))return;
  const script=new URL(document.currentScript.src),endpoint=script.origin,token=script.hash.slice(1);
  const host=document.createElement('concept-loop-editor');document.documentElement.append(host);
  const root=host.attachShadow({mode:'open'});
  const icons={edit:'M15 5l4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z',arrow:'M5 12h14M13 6l6 6-6 6',close:'M6 6l12 12M6 18L18 6',up:'M6 14l6-6 6 6',select:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',undo:'M9 5L4 10l5 5M4 10h9a6 6 0 0 1 0 12',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12m7 0a3 3 0 1 0 6 0 3 3 0 0 0-6 0'};
  const svg=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[n]}"/></svg>`;
  root.innerHTML=`<style>
  :host{all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#20242c;font-size:14px;--blue:#2563eb;--muted:#556070;--shadow:0 4px 20px #10203826}
  *,*::before,*::after{box-sizing:border-box}button,input{font:inherit}button{cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;color:inherit;background:#fff;border:0;min-height:36px;padding:7px 10px;border-radius:8px;white-space:nowrap}button:hover{background:#eef3fa}button:disabled{cursor:wait;opacity:.5}button:focus-visible,input:focus-visible{outline:2px solid var(--blue);outline-offset:2px}svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}::selection{background:#dbeafe}input{caret-color:var(--blue)}[hidden]{display:none!important}
  .outline{position:fixed;outline:1.5px solid var(--blue);outline-offset:2px;border-radius:4px;pointer-events:none}
  .toolbar,.composer,.dock,.status{position:fixed;pointer-events:auto;background:#fff;border-radius:12px;box-shadow:var(--shadow);display:flex;align-items:center;padding:3px;gap:2px}
  .toolbar{max-width:calc(100vw - 16px)}.composer{width:min(390px,calc(100vw - 16px));height:48px}.composer input{min-width:0;flex:1;border:0;background:transparent;outline:none;padding:9px;color:#20242c;font-size:14px}.composer input::placeholder{color:var(--muted)}.primary{background:var(--blue);color:#fff}.primary:hover{background:#1d4ed8}
  .dock{left:12px;bottom:12px}.dock button[aria-pressed=true]{background:#e8effd;color:#174da7}.dock .divider{height:18px;width:1px;background:#d8dee8}.status{right:12px;bottom:12px;max-width:calc(100vw - 160px);font-size:13px}.status.error{color:#b42318}.status #status-text{max-width:45vw;overflow:hidden;text-overflow:ellipsis}.status button{font-size:13px}
  .notice{position:fixed;bottom:64px;left:12px;max-width:min(430px,calc(100vw - 24px));padding:10px 14px;background:#20242c;color:#fff;border-radius:8px;font-size:13px;line-height:1.5;pointer-events:auto}
  dialog{padding:0;border:0;border-radius:12px;background:#fff;color:#20242c;width:min(900px,calc(100vw - 32px));max-height:90vh;box-shadow:var(--shadow);pointer-events:auto}dialog::backdrop{background:#10182888}dialog header,dialog footer{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;gap:8px}dialog h2{font-size:16px;margin:0}dialog p{font-size:14px;line-height:1.5;margin:0;padding:0 16px 12px}dialog img{display:block;max-width:100%;max-height:65vh;object-fit:contain;margin:auto}dialog .tabs{display:flex;gap:4px;padding:0 12px 8px}.tabs button[aria-pressed=true]{background:#e8effd;color:#174da7}
  @media(max-width:500px){.status{bottom:64px;left:12px;right:auto;max-width:calc(100vw - 24px)}.status #status-text{max-width:60vw}}
  @media(prefers-reduced-motion:no-preference){button{transition:background 140ms ease-out}}
  </style>
  <div class="outline" hidden></div>
  <div class="toolbar" hidden><button id="change">${svg('edit')}바꾸기</button><button id="text-image" title="글자를 이미지로 생성해 바꾸기">이미지로</button><button id="parent" title="상위 영역 선택" aria-label="상위 영역 선택">${svg('up')}</button></div>
  <form class="composer" hidden><input aria-label="수정 요청" placeholder="원하는 수정 · 비워 두면 알아서" maxlength="4000"><button type="button" id="preview-only" aria-pressed="false" title="시안만 먼저 보기" aria-label="시안만 먼저 보기">${svg('eye')}</button><button class="primary" type="submit" title="이미지 시안 만들고 적용" aria-label="이미지 시안 만들고 적용">${svg('arrow')}</button></form>
  <div class="dock"><button id="toggle" aria-pressed="true" title="요소를 클릭해 수정 · Esc로 선택 해제">${svg('edit')}편집</button><span class="divider"></span><button id="whole" title="현재 화면 전체 선택" aria-label="현재 화면 전체 선택">${svg('select')}</button></div>
  <div class="status" hidden><button id="status-text" title="시안과 상태 보기"></button><button id="undo" hidden aria-label="이번 수정 되돌리기" title="이번 수정 되돌리기">${svg('undo')}</button><button id="cancel" hidden aria-label="작업 중단 요청" title="작업 중단 요청">${svg('close')}</button></div>
  <div class="notice" role="status" hidden></div>
  <dialog aria-label="이미지 시안 비교"><header><h2>시안과 실제 화면</h2><button id="close-preview" aria-label="시안 닫기">${svg('close')}</button></header><div class="tabs"></div><img alt="생성한 이미지 시안"><p id="preview-message"></p><footer><span></span><button id="approve" class="primary" hidden>이 시안으로 적용</button></footer></dialog>`;
  const $=s=>root.querySelector(s);let enabled=true,selected=null,busy=false,job=null,signature='',noticeTimer,previewURL;
  const esc=CSS.escape;
  function selector(el){if(el.id&&document.querySelectorAll('#'+esc(el.id)).length===1)return '#'+esc(el.id);const parts=[];while(el&&el!==document.body){let s=el.localName;if(!s)break;if(el.id){parts.unshift('#'+esc(el.id));break;}const peers=[...el.parentElement.children].filter(n=>n.localName===el.localName);if(peers.length>1)s+=`:nth-of-type(${peers.indexOf(el)+1})`;parts.unshift(s);el=el.parentElement;}return parts.join(' > ')||'body';}
  function notice(text){$('.notice').textContent=text;$('.notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('.notice').hidden=true,6000);}
  async function api(path,data){const response=await fetch(endpoint+path,{signal:AbortSignal.timeout(10000),method:data?'POST':'GET',headers:{authorization:'Bearer '+token,...(data?{'content-type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});const value=await response.json();if(!response.ok)throw Error(value.error||'연결하지 못했어요.');return value;}
  function clear(){selected=null;$('.outline').hidden=$('.toolbar').hidden=$('.composer').hidden=true;}
  function position(){if(!selected||!selected.isConnected){clear();return;}const r=selected.getBoundingClientRect();Object.assign($('.outline').style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});for(const name of ['.toolbar','.composer']){const el=$(name),width=el.hidden?(name==='.composer'?390:140):el.getBoundingClientRect().width;Object.assign(el.style,{left:Math.max(8,Math.min(r.right-width,innerWidth-width-8))+'px',top:Math.max(8,r.top>62?r.top-54:Math.min(innerHeight-60,r.bottom+8))+'px'});}}
  function select(el){selected=el;$('.outline').hidden=$('.toolbar').hidden=false;$('.composer').hidden=true;$('#text-image').hidden=!el.textContent.trim()||el.textContent.trim().length>120||!!el.querySelector('img,input,textarea,select,button')||['INPUT','TEXTAREA','SELECT'].includes(el.tagName);position();}
  function own(e){return e.composedPath().includes(host);}
  function pick(e){
    const hit=e.target instanceof Element?e.target:document.body;
    // Game scenes often mark decorative text and portraits pointer-events:none.
    // Recover the visible descendant, rather than selecting the entire stage.
    const decorative=[...hit.querySelectorAll('*')].reverse().find(el=>{
      if(['SCRIPT','STYLE','LINK'].includes(el.tagName))return false;
      const s=getComputedStyle(el),r=el.getBoundingClientRect();
      return s.pointerEvents==='none'&&s.visibility==='visible'&&s.display!=='none'&&Number(s.opacity)>0&&r.width>0&&r.height>0&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
    });
    const target=decorative||hit;
    return target;
  }
  document.addEventListener('click',e=>{if(!enabled||own(e))return;e.preventDefault();e.stopImmediatePropagation();select(pick(e));},true);
  document.addEventListener('pointerdown',e=>{if(enabled&&!own(e)){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open){clear();enabled=false;$('#toggle').setAttribute('aria-pressed','false');}},true);
  addEventListener('resize',position);document.addEventListener('scroll',position,true);
  $('#toggle').onclick=()=>{enabled=!enabled;$('#toggle').setAttribute('aria-pressed',String(enabled));clear();if(enabled)notice('바꿀 요소를 클릭하세요.');};
  $('#whole').onclick=()=>{enabled=true;$('#toggle').setAttribute('aria-pressed','true');select(document.querySelector('main')||document.body);};
  $('#parent').onclick=()=>{if(selected?.parentElement&&selected.parentElement!==document.documentElement)select(selected.parentElement);};
  $('#change').onclick=()=>{$('.toolbar').hidden=true;$('.composer').hidden=false;position();$('.composer input').focus();};
  $('#preview-only').onclick=()=>{const on=$('#preview-only').getAttribute('aria-pressed')!=='true';$('#preview-only').setAttribute('aria-pressed',String(on));notice(on?'시안까지만 만들어요. 적용은 시안을 보고 누르세요.':'시안을 만들고 실제 화면까지 자동으로 바꿔요.');};
  async function submit(action='redesign'){if(!selected)return;if(busy){notice('현재 수정을 진행 중이에요. 요소 선택과 입력은 가능하며, 완료 후 요청을 보내주세요.');return;}const r=selected.getBoundingClientRect();const selection={selector:selector(selected),tag:selected.localName,text:selected.textContent.trim().slice(0,2500),html:selected.outerHTML.slice(0,16000),rect:{x:r.x,y:r.y,width:r.width,height:r.height}};busy=true;$('.composer button[type=submit]').disabled=true;try{job=await api('/api/jobs',{action,pageUrl:location.href,prompt:action==='text-image'?'선택한 텍스트를 현재 그림체에 맞는 투명 배경 글자 이미지로 생성하고 대체해 주세요.':$('.composer input').value,autoApply:$('#preview-only').getAttribute('aria-pressed')!=='true',selection,viewport:{width:innerWidth,height:innerHeight}});clear();$('.composer input').value='';notice('시안 요청을 '+agentName+'에 전달했어요.');await poll();}catch(err){notice(err.message);busy=false;}finally{$('.composer button[type=submit]').disabled=false;}}
  $('.composer').onsubmit=e=>{e.preventDefault();submit();};$('#text-image').onclick=()=>submit('text-image');
  async function showImage(kind){if(!job?.artifacts[kind])return;const response=await fetch(endpoint+job.artifacts[kind],{headers:{authorization:'Bearer '+token}});if(!response.ok)throw Error('이미지를 불러오지 못했어요.');if(previewURL)URL.revokeObjectURL(previewURL);previewURL=URL.createObjectURL(await response.blob());$('dialog img').alt=({before:'수정 전 화면',concept:'생성한 이미지 시안',after:'수정된 실제 화면',comparison:'시안과 실제 화면 나란히 비교',diff:'시안과 다른 영역 표시'})[kind];$('dialog img').src=previewURL;$('dialog img').hidden=false;for(const b of $('.tabs').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));}
  async function openPreview(){if(!job)return;$('.tabs').replaceChildren();$('dialog img').hidden=true;for(const [kind,label] of [['before','수정 전'],['concept','이미지 시안'],['after','실제 화면'],['comparison','비교'],['diff','차이']])if(job.artifacts[kind]){const b=document.createElement('button');b.textContent=label;b.dataset.kind=kind;b.onclick=()=>showImage(kind).catch(e=>notice(e.message));$('.tabs').append(b);}$('#preview-message').textContent=job.message||job.label||agentName+' 실행을 기다리고 있어요.';$('#approve').hidden=job.stage!=='preview'||job.autoApply||job.approved;if(!$('dialog').open)$('dialog').showModal();if(job.stage==='done'&&job.artifacts.after)await showImage('after');else if(job.artifacts.concept)await showImage('concept');}
  $('#status-text').onclick=()=>openPreview().catch(e=>notice(e.message));$('#close-preview').onclick=()=>$('dialog').close();
  $('#approve').onclick=async()=>{try{await api(`/api/jobs/${job.id}/approve`,{});$('dialog').close();notice('이 이미지 시안을 기준으로 구현해요.');await poll();}catch(e){notice(e.message);}};
  $('#cancel').onclick=async()=>{try{await api(`/api/jobs/${job.id}/cancel`,{});notice('중단을 요청했어요. 진행 중인 작업이 확인하면 멈춥니다.');await poll();}catch(e){notice(e.message);}};
  $('#undo').onclick=async()=>{try{await api(`/api/jobs/${job.id}/undo`,{});notice('이번 작업을 되돌렸어요. 화면을 다시 확인해 주세요.');await poll();}catch(e){notice(e.message);}};
  // Remember the revision before navigating so completion cannot cause a reload loop.
  const refreshKey='c2c:displayed:'+endpoint+location.pathname;
  let observedRevision=null;
  function refreshCompleted(nextJob){
    const revision=nextJob.id+':'+nextJob.stage+':'+nextJob.updatedAt;
    const terminal=['done','undone'].includes(nextJob.stage);
    if(observedRevision===null){observedRevision=revision;return false;}
    if(!terminal||observedRevision===revision)return false;
    observedRevision=revision;
    if(sessionStorage.getItem(refreshKey)===revision)return false;
    sessionStorage.setItem(refreshKey,revision);
    // The application saves its own state; do not replay clicks or fabricate progress.
    window.dispatchEvent(new Event('concept-loop:before-refresh'));
    location.reload();return true;
  }
  let agentName='코덱스';
  let polling=false;
  async function poll(){if(polling)return;polling=true;try{const s=await api('/api/state');agentName=s.agentName||agentName;job=s.jobs.at(-1)||null;if(!job){busy=false;$('.status').hidden=true;return;}if(refreshCompleted(job))return;busy=!['done','error','cancelled','undone'].includes(job.stage);const next=JSON.stringify([job.id,job.stage,job.updatedAt,job.cancelRequested,Date.now()-job.createdAt>90000]);if(signature===next)return;signature=next;$('.status').hidden=false;$('.status').classList.toggle('error',job.stage==='error');$('#status-text').textContent=job.cancelRequested&&busy?'중단 요청됨':job.label;$('#undo').hidden=job.stage!=='done';$('#cancel').hidden=!busy;if(job.stage==='queued'&&Date.now()-job.createdAt>90000)$('#status-text').textContent=agentName+' 응답 대기 · 눌러서 확인';if($('dialog').open)await openPreview();}catch(e){signature='';$('.status').hidden=false;$('.status').classList.add('error');$('#status-text').textContent='편집기 연결 끊김';$('#cancel').hidden=true;$('#undo').hidden=true;}finally{polling=false;}}
  poll();setInterval(poll,2000);
})();
