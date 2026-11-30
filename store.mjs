import { mkdir, readFile, writeFile, rename, realpath, stat, unlink, copyFile } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute, join, basename } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

import {validateReview} from './quality.mjs';

export const hash = b => createHash('sha256').update(b).digest('hex');
export const terminal = new Set(['done', 'error', 'cancelled', 'undone']);
export async function atomic(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2), {mode: 0o600});
  await rename(tmp, path);
}
export class Store {
  constructor(dir, config) { this.dir = dir; this.config = config; this.jobs = []; }
  async init() {
    await mkdir(this.dir, {recursive:true});
    try { this.jobs = JSON.parse(await readFile(join(this.dir,'jobs.json'),'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    return this;
  }
  async save(job) { job.updatedAt = Date.now(); await atomic(join(this.dir,'jobs.json'), this.jobs); return job; }
  get(id) { const j=this.jobs.find(x=>x.id===id); if(!j) throw Error('작업을 찾을 수 없습니다.'); return j; }
  async create(input) {
    if(this.jobs.some(j=>!terminal.has(j.stage))) throw Error('진행 중인 작업을 먼저 마쳐 주세요.');
    if(new URL(input.pageUrl).origin !== new URL(this.config.url).origin) throw Error('연결된 화면에서만 실행할 수 있습니다.');
    if(typeof input.prompt !== 'string' || input.prompt.length>4000) throw Error('요청은 4,000자 이내로 적어 주세요.');
    if(!input.selection || typeof input.selection.selector!=='string' || input.selection.selector.length>2000) throw Error('수정할 요소를 선택해 주세요.');
    const action=input.action||'redesign';if(!['redesign','text-image'].includes(action))throw Error('지원하지 않는 수정 방식입니다.');
    if(action==='text-image'&&(!input.selection.text?.trim()||input.selection.text.trim().length>120))throw Error('이미지로 바꿀 짧은 텍스트를 선택해 주세요.');
    const job={id:randomUUID(),stage:'queued',createdAt:Date.now(),updatedAt:Date.now(),prompt:input.prompt,
      action, pageUrl:input.pageUrl, selection:input.selection, autoApply:input.autoApply!==false,
      viewport:input.viewport, history:[], snapshots:[], artifacts:{}, cancelRequested:false};
    this.jobs.push(job); await this.save(job); return job;
  }
  async phase(job, stage, message='') {
    const transitions={queued:['analyzing','error','cancelled'],analyzing:['generating','error','cancelled'],generating:['preview','error','cancelled'],preview:['implementing','error','cancelled'],implementing:['checking','error','cancelled'],checking:['implementing','done','error','cancelled']};
    if(stage==='done') throw Error('complete 명령과 구조화된 검수 보고서로만 완료할 수 있습니다.');
    if(stage!==job.stage && !transitions[job.stage]?.includes(stage)) throw Error(`단계를 건너뛸 수 없습니다: ${job.stage} → ${stage}`);
    if(job.cancelRequested && !['cancelled','error'].includes(stage)) throw Error('중단 요청이 있습니다. 파일을 더 수정하지 마세요.');
    if(stage==='preview' && (!job.artifacts.concept || !job.generationPrompt)) throw Error('실제 이미지 시안 파일과 생성 프롬프트가 필요합니다.');
    if(stage==='implementing' && (!job.artifacts.concept || !job.snapshots.length || (!job.autoApply && !job.approved))) throw Error('시안, 변경 전 파일 보관, 적용 승인이 필요합니다.');
    if(stage==='done' && (!job.artifacts.after || !job.verification)) throw Error('실제 화면 캡처와 검증 결과가 필요합니다.');
    if(stage==='implementing') delete job.review;
    job.stage=stage;job.message=message;job.history.push({stage,at:Date.now()});return this.save(job);
  }
  async allowedFile(path) {
    const absolute=resolve(path);
    let actual;
    try { actual=await realpath(absolute); }
    catch(e) { if(e.code!=='ENOENT') throw e; actual=join(await realpath(dirname(absolute)),basename(absolute)); }
    const roots=await Promise.all([this.config.project,this.config.previewRoot].map(p=>realpath(p)));
    if(!roots.some(root=>{const rel=relative(root,actual);return rel && !rel.startsWith('..')&&!isAbsolute(rel)&&!rel.split(/[\\/]/).some(x=>['.git','.local','.aws'].includes(x));})) throw Error('연결된 소스 범위 밖의 파일입니다.');
    return absolute;
  }
  async snapshot(job, files) {
    if(!['preview','checking'].includes(job.stage)) throw Error('시안을 만든 뒤 수정 전에 파일을 보관하세요.');
    for(const path of files) {
      const file=await this.allowedFile(path); if(job.snapshots.some(x=>x.path===file))continue;
      let data=null;try{data=await readFile(file);}catch(e){if(e.code!=='ENOENT')throw e;}
      const item={path:file,before:data?.toString('base64')??null,beforeHash:data?hash(data):null};
      job.snapshots.push(item);
    }
    return this.save(job);
  }
  async image(job, kind, path) {
    if(!['before','concept','after','comparison','overlay','diff','adjacent'].includes(kind))throw Error('이미지 종류 오류');
    if((kind==='concept'&&job.stage!=='generating')||(['after','comparison','overlay','diff'].includes(kind)&&job.stage!=='checking'))throw Error('이 단계에서는 이미지를 등록할 수 없습니다.');
    const b=await readFile(path);
    const ext=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':b[0]===255&&b[1]===216?'jpg':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'webp':null;
    if(!ext)throw Error('PNG/JPEG/WebP 이미지 파일이 필요합니다.');
    const dest=join(this.dir,job.id,`${kind}.${ext}`);await mkdir(dirname(dest),{recursive:true});await copyFile(path,dest);
    delete job.review; job.artifacts[kind]=dest;return this.save(job);
  }
  async evidenceStamp(job, report) {
    const files = [...job.snapshots.map(f=>f.path), ...Object.values(job.artifacts)];
    for (const asset of report.assets) files.push(await this.allowedFile(asset.path));
    const entries=[];
    for (const file of [...new Set(files)].sort()) {
      try { entries.push([file,hash(await readFile(file))]); }
      catch(e) { if(e.code!=='ENOENT'||!job.snapshots.some(f=>f.path===file)||report.assets.some(a=>a.path===file))throw e;entries.push([file,null]); }
    }
    return hash(JSON.stringify(entries));
  }
  async review(job, report) {
    if(job.stage!=='checking'||job.cancelRequested)throw Error('검수 단계에서만 보고서를 등록할 수 있습니다.');
    validateReview(report);
    if(!job.artifacts.concept||!job.artifacts.after||!job.artifacts.comparison)throw Error('시안·실제 화면·비교 캡처가 필요합니다.');
    if(report.checks.adjacentTone.status==='pass'&&!job.artifacts.adjacent)throw Error('인접 화면 캡처가 필요합니다.');
    job.review={report:structuredClone(report),stamp:await this.evidenceStamp(job,report)};
    return this.save(job);
  }
  async complete(job, verification) {
    if(job.stage!=='checking'||job.cancelRequested)throw Error('검수 단계에서만 완료할 수 있습니다.');
    if(!job.artifacts.after)throw Error('실제 화면 캡처가 필요합니다.');
    if(!verification?.trim()||!job.review)throw Error('구조화된 검수 보고서와 완료 설명이 필요합니다.');
    validateReview(job.review.report);
    if(job.review.stamp!==await this.evidenceStamp(job,job.review.report))throw Error('검수 후 파일이 바뀌었습니다. 다시 비교하고 검수하세요.');
    for(const f of job.snapshots) { await this.allowedFile(f.path);try{f.afterHash=hash(await readFile(f.path));}catch(e){if(e.code!=='ENOENT')throw e;f.afterHash=null;} }
    job.verification=verification;job.stage='done';job.message='시안에 맞춰 적용하고 확인했어요.';job.history.push({stage:'done',at:Date.now()});return this.save(job);
  }
  async undo(job) {
    if(job.stage!=='done')throw Error('완료한 작업만 되돌릴 수 있습니다.');
    // Validate every file before writing any; preserve later user/agent edits.
    for(const f of job.snapshots) {
      await this.allowedFile(f.path);let current=null;try{current=hash(await readFile(f.path));}catch(e){if(e.code!=='ENOENT')throw e;}
      if(current!==f.afterHash)throw Error('이후 수정된 파일이 있어 되돌리기를 멈췄습니다: '+f.path);
    }
    for(const f of job.snapshots){if(f.before===null){try{await unlink(f.path);}catch(e){if(e.code!=='ENOENT')throw e;}}else await writeFile(f.path,Buffer.from(f.before,'base64'));}
    job.stage='undone';job.message='이 작업의 수정만 되돌렸어요.';return this.save(job);
  }
  public(job) {
    if(!job)return null;
    const {snapshots,artifacts,review,pendingDelivery,...data}=job;
    return {...data,artifacts:Object.fromEntries(Object.entries(artifacts).map(([k,p])=>[k,`/artifacts/${job.id}/${basename(p)}`])),changedFiles:snapshots.map(f=>relative(this.config.project,f.path))};
  }
}
