import {normalizeCommand} from './dist/command-contracts.js';

// No image buffers in the reply. Validate the complete list before the first
// write and report the exact committed subset on a late revision conflict.
export async function batchSeries(call,sessionId,job,targets,commit){
  if(!job?.style||job.strategy&&job.strategy!=='series'||job.op&&job.op!=='asset.repair')
    throw Error('請提供 series --profile 匯出的共用設定');
  const command=normalizeCommand({...job,op:'asset.repair',strategy:'series'});
  if(!targets.length||targets.length>8)throw Error('請指定 1–8 份文件');
  const seen=new Set();
  const plan=targets.map(value=>{
    const m=/^(doc-\d+)@(\d+)$/.exec(value);
    if(!m||seen.has(m[1])||!Number.isSafeInteger(Number(m[2])))throw Error('需提供不重複的 DOC@REV');
    seen.add(m[1]);
    return {action:'document.apply',documentId:m[1],expectedRevision:Number(m[2]),commands:[command]};
  });
  const results=[];
  for(const dryRun of commit?[true,false]:[true]){
    results.length=0;
    for(const request of plan){
      try{
        const {asset:r,revision}=await call('request',{sessionId,request:{...request,dryRun}});
        if(!r.pass||!r.series)throw Error('未通過系列驗收');
        results.push({id:request.documentId,revision,colors:r.colors,eyes:r.series.eyes,missing:r.series.missing,score:r.quality.score});
      }catch(error){
        const done=dryRun?[]:results.map(r=>r.id);
        throw Error(JSON.stringify({at:request.documentId,dryRun,committed:done,error:error.message,inspect:true}));
      }
    }
  }
  return {dryRun:!commit,results};
}
