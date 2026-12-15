import {batchSeries} from './agent-series.mjs';
import {commandSchema,normalizeCommand} from './dist/command-contracts.js';
import {readFile,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {capabilities} from './dist/workspace.js';
const args=process.argv.slice(2);
async function readJson(file){if((await stat(file)).size>160*1024*1024)throw Error('JSON file exceeds 160 MB');return JSON.parse(await readFile(file,'utf8'));}
async function main(){
  if(args[0]==='normalize'){if(!args[1]||!args[2])throw Error('需輸入與輸出 JSON 路徑');const input=await readJson(args[1]),batch=Array.isArray(input)?input:[input];if(!batch.length||batch.length>1000)throw Error('需 1–1000 筆指令');const normalized=batch.map(normalizeCommand);await writeFile(args[2],JSON.stringify(Array.isArray(input)?normalized:normalized[0],null,2));console.log(JSON.stringify({ok:true,output:args[2],commands:normalized.length}));return;}
  if(args[0]==='schema'){console.log(JSON.stringify(commandSchema(args[1],args[2]===undefined?1:Number(args[2]))));return;}
  if(args[0]==='help'){console.log(JSON.stringify({usage:'node agent.mjs schema [OP [VERSION]] | normalize input.json output.json | sessions | SESSION list | SESSION inspect DOC | SESSION grid DOC | SESSION score DOC [LAYER] | SESSION series DOC REV [job.json] [--profile shared.json] [--preview map.png | --commit] | SESSION poses shared.json DOC@REV ... [--commit] | SESSION character DOC REV [job.json] [--preview crops.png | --commit] | SESSION patch DOC REV (eyes|face|mouth|left|right|x,y,w,h|job.json) [auto|contrast|resample|smooth|structure] [--preview crops.png | --commit] | SESSION local DOC REV [options.json] [--preview crops.png | --commit] | SESSION best DOC REV [options.json] [--commit] | SESSION audit DOC [goal.json] | SESSION deliver DOC REV goal.json output.png | SESSION repair DOC REV [options.json] [--commit] | SESSION focus DOC options.json | SESSION regions DOC [options.json] | SESSION labels DOC | SESSION segment-plan DOC options.json | SESSION atlas DOC output.png | SESSION rules | SESSION rule ID [output.json] | SESSION rule-save rules.json | SESSION rule-run run.json | SESSION pixel-plan DOC [options.json] | SESSION source DOC output.png | SESSION recipes | SESSION recipe ID [output.json] | SESSION recipe-save recipe.json | SESSION run request.json | SESSION backups | SESSION backup | SESSION restore BACKUP_ID | SESSION apply request.json | SESSION request request.json [outputPath] | SESSION open project.json | SESSION import image.png [--brief] | SESSION save DOC output.json | SESSION export DOC output.png',...capabilities()}));return;}
  const runtime=JSON.parse(await readFile(new URL('./.bitdraw-runtime.json',import.meta.url),'utf8'));
  const call=async(route,data)=>{const res=await fetch(runtime.url+'/api/'+route,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+runtime.token,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const result=await res.json();if(!res.ok||result.ok===false){const e=Error(result.error||'Request failed');e.uncertain=result.uncertain;throw e;}return result;};
  if(args[0]==='sessions'){console.log(JSON.stringify(await call('sessions')));return;}
  const [sessionId,action,arg]=args;
  let output=args[3],previewPath,profilePath;
  if(action==='poses'){
    const targets=args.slice(3),commit=targets.at(-1)==='--commit';
    if(commit)targets.pop();
    console.log(JSON.stringify(await batchSeries(call,sessionId,await readJson(arg),targets,commit)));
    return;
  }
  if(!sessionId||!action)throw Error('Usage: node agent.mjs sessions | <sessionId> <list|inspect|apply|request|open|save|export> [documentId or request.json or project.json] [outputPath]');
  let request;
  if(action==='list')request={action:'documents.list'};
  else if(action==='recipes')request={action:'recipe.list'};
  else if(action==='segment-plan'){const inspect=await call('request',{sessionId,request:{action:'document.inspect',documentId:arg}});request={...(output?await readJson(output):{}),action:'document.segmentPlan',documentId:arg,expectedRevision:inspect.revision};}
  else if(action==='atlas'){const inspect=await call('request',{sessionId,request:{action:'document.inspect',documentId:arg}});request={action:'document.labelAtlas',documentId:arg,expectedRevision:inspect.revision};}
  else if(action==='labels')request={action:'document.labels',documentId:arg};
  else if(action==='rules')request={action:'rule.list'};
  else if(action==='rule')request={action:'rule.get',ruleId:arg};
  else if(action==='rule-save')request={action:'rule.save',rules:await readJson(arg)};
  else if(action==='rule-run')request={...await readJson(arg),action:'rule.run'};
  else if(action==='pixel-plan')request={...(output?await readJson(output):{}),action:'document.pixelPlan',documentId:arg};
  else if(action==='source'){if(!output)throw Error('Output PNG path required');request={action:'document.sourcePreview',documentId:arg};}
  else if(action==='recipe')request={action:'recipe.get',recipeId:arg};
  else if(action==='recipe-save')request={action:'recipe.save',recipe:await readJson(arg)};
  else if(action==='run')request={...await readJson(arg),action:'recipe.run'};
  else if(action==='backups')request={action:'backup.list'};
  else if(action==='backup')request={action:'backup.flush'};
  else if(action==='restore')request={action:'backup.restore',backupId:arg};
  else if(action==='regions')request={...(output?await readJson(output):{}),action:'document.regions',documentId:arg};
  else if(action==='focus'){const opts=output?await readJson(output):{};request={...opts,action:'document.focus',documentId:arg};}
  else if(action==='deliver'){
    if(args.length!==6||!/^\d+$/.test(output)||!args[5].toLowerCase().endsWith('.png'))throw Error('deliver DOC REV goal.json output.png');
    request={action:'document.deliver',documentId:arg,expectedRevision:Number(output),goal:await readJson(args[4])};
    output=args[5];
  }
  else if(action==='score')request={action:'document.score',documentId:arg,layerId:output};
  else if(['repair','best','local','character','series','patch'].includes(action)){
    const tail=args.slice(4),commit=tail.at(-1)==='--commit';
    if(commit)tail.pop();
    if(['series','character','local','patch'].includes(action)&&tail.at(-2)==='--preview'){
      previewPath=tail.pop();tail.pop();
      if(commit||!previewPath.toLowerCase().endsWith('.png'))throw Error('Preview only, specify a PNG path');
    }
    if(action==='series'&&tail.at(-2)==='--profile'){
      profilePath=tail.pop();tail.pop();
      if(commit||!profilePath.toLowerCase().endsWith('.json'))throw Error('--profile 僅限預演，請指定 JSON 路徑');
    }
    if(!/^\d+$/.test(output))throw Error('請指定 revision');
    let options;
    if(action==='patch'&&(/^(face|eyes|mouth|left|right)$/.test(tail[0])||/^\d+,\d+,\d+,\d+$/.test(tail[0]))){
      if(tail.length>2)throw Error('patch DOC REV TARGET [METHOD] [--preview file.png | --commit]');
      const [x,y,width,height]=tail[0].split(',').map(Number);
      options=Number.isInteger(x)?{region:{x,y,width,height}}:{target:tail[0]};
      if(tail[1])options.method=tail[1];
    }else{
      if(tail.length>1)throw Error('請提供單一 JSON 設定檔');
      options=tail.length?await readJson(tail[0]):{};
    }
    if(!options||typeof options!=='object'||Array.isArray(options)||options.op&&options.op!=='asset.repair')throw Error('Expected asset.repair options');
    if(action!=='repair'){
      if(options.strategy!==undefined&&options.strategy!==action)throw Error('Conflicting strategy');
      options.strategy=action;
    }
    request={action:'document.apply',documentId:arg,expectedRevision:Number(output),dryRun:!commit,visual:previewPath?true:undefined,commands:[normalizeCommand({...options,op:'asset.repair'})]};
  }
  else if(action==='grid')request={action:'document.grid',documentId:arg};
  else if(action==='audit')request={action:'document.audit',documentId:arg,goal:output?await readJson(output):{}};
  else if(action==='inspect')request={action:'document.inspect',documentId:arg};
  else if(action==='apply'||action==='request')request=await readJson(arg);
  else if(action==='open')request={action:'document.open',project:await readJson(arg)};
  else if(action==='import'){const mime={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'}[path.extname(arg).toLowerCase()];if(!mime)throw Error('Only PNG/JPG/WebP');if((await stat(arg)).size>20*1024*1024)throw Error('Image exceeds 20 MB');request={action:'document.import',name:path.basename(arg),mime,data:(await readFile(arg)).toString('base64')};}
  else if(action==='save'||action==='export'){if(!output)throw Error('Output path required');request={action:'document.'+action,documentId:arg};}
  else throw Error('Unknown action');
  const result=await call('request',{sessionId,request});
  if(action==='import'&&output==='--brief'){
    const {id,revision,source}=result;
    console.log(JSON.stringify({id,revision,size:[source.width,source.height]}));
  }else if(['series','character','local','patch'].includes(action)){
    const {revision,dryRun,asset:{pass,size,colors,selected,quality,local,character,patch,series,review}}=result;
    if(result.png&&previewPath)await writeFile(previewPath,Buffer.from(result.png,'base64'));
    if(series){
      if(profilePath){
        const {line,style,...config}=request.commands[0];
        await writeFile(profilePath,JSON.stringify({...config,width:size[0],height:size[1],style:series.style},null,2)+'\n',{flag:'wx'});
      }
      console.log(JSON.stringify({revision,dryRun,pass,size,colors,score:quality.score,eyes:series.eyes,
        parts:series.counts,missing:series.missing,profile:profilePath,preview:result.png?previewPath:undefined,review}));
      return;
    }
    console.log(JSON.stringify({revision,dryRun,pass,size,colors,base:selected,score:quality.score,
      ...(patch?{method:patch.method,ranks:patch.ranks,changed:patch.changed,prior:patch.prior}:local?{features:local.features,ink:local.ink,changed:local.changed,tiles:local.used,fallback:local.fallback}:{native:true}),
      ...(character?{details:character.details,smooth:character.smoothed,prior:character.prior,ramps:character.ramps,reverted:character.reverted}:{}),
      ...(result.png?{preview:previewPath,rows:(patch??local).regions.map(r=>action==='local'?r.name:[r.name,r.x,r.y,r.width,r.height])}:{}),review}));
  }else if(action==='best'){
    const {revision,dryRun,asset:{pass,size,colors,selected,ranks,review}}=result;
    console.log(JSON.stringify({revision,dryRun,pass,size,colors,selected,ranks,review}));
  }else if(action==='save'){
    // Only acknowledge saved after the requested disk write succeeds.
    await writeFile(output,JSON.stringify(result.project));const ack=await call('request',{sessionId,request:{action:'document.markSaved',documentId:arg,expectedRevision:result.revision}});
    console.log(JSON.stringify({ok:true,output,revision:result.revision,saved:ack.ok}));
  }else if(action==='export'||result.png){if(!output)throw Error('PNG response requires outputPath to avoid printing base64');await writeFile(output,Buffer.from(result.png,'base64'));console.log(JSON.stringify({ok:true,output,width:result.width,height:result.height,revision:result.revision,...(result.audit?{audit:result.audit}:{}),...(result.mask?{mask:result.mask,preview:result.preview}:{}),...(result.legend?{legend:result.legend}:{})}));}
  else if(result.project){if(!output)throw Error('Project response requires outputPath; use save to write and mark saved');await writeFile(output,JSON.stringify(result.project));console.log(JSON.stringify({ok:true,output,revision:result.revision}));}
  else if(result.recipe&&output){await writeFile(output,JSON.stringify(result.recipe,null,2));console.log(JSON.stringify({ok:true,output,id:result.recipe.id}));}
  else if(result.rules&&output){await writeFile(output,JSON.stringify(result.rules,null,2));console.log(JSON.stringify({ok:true,output,id:result.rules.id}));}
  else console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(JSON.stringify({ok:false,error:error.message,...(error.uncertain!==undefined?{uncertain:error.uncertain}:{})}));process.exitCode=1;});
