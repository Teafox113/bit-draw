import {parts} from './series.js';
import {normalizeCommand} from './command-contracts.js';

const $=id=>document.getElementById(id);
export const patchName=id=>({keep:'保留原樣',structure:'眼口結構',smooth:'線條整理',resample:'重新取樣',contrast:'強化明暗'})[id]??id;

export function seriesControls(change){
  let pinned,candidate;
  const root=$('seriesTools');
  root.innerHTML=`<div class="lineRule">
    <label>內輪廓<select id="lineWidth"><option value="0">保留</option><option value="1" selected>1 px</option><option value="2">2 px</option></select></label>
    <label>輪廓色<input type="color" value="#27162f" id="lineColor"></label>
  </div>
  <button id="pinStyle" type="button" disabled>固定這張的色盤和輪廓</button>
  <div class="styleActions"><button type="button" id="exportStyle" disabled>匯出規則</button>
    <button type="button" id="importStyle">讀取規則</button></div>
  <input hidden type="file" id="styleFile" accept=".json,application/json">
  <small id="styleNote" role="status"></small><div id="partKey"></div>`;
  const note=v=>$('styleNote').textContent=v;
  const ready=()=>{
    $('lineColor').disabled=$('lineWidth').disabled=!!pinned;
    $('pinStyle').textContent=pinned?'解除共用 · 改用目前圖片':'固定這張的色盤和輪廓';
    $('pinStyle').disabled=$('exportStyle').disabled=!pinned&&!candidate;
    if(pinned){
      $('lineColor').value=pinned.style.line.color;
      $('lineWidth').value=pinned.style.line.width;
    }
    note(pinned?'已固定，切換圖片後繼續套用。':'請先預演，再固定或匯出規則。');
  };
  const activate=job=>{pinned=job;candidate=null;ready();change(job);};
  $('pinStyle').onclick=()=>activate(pinned?null:candidate);
  $('exportStyle').onclick=()=>{
    const a=document.createElement('a');
    a.download='bitdraw-series.json';
    a.href=URL.createObjectURL(new Blob([JSON.stringify(pinned??candidate,null,2)],{type:'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  $('importStyle').onclick=()=>$('styleFile').click();
  $('styleFile').oninput=e=>e.stopPropagation();
  $('styleFile').onchange=async e=>{
    e.stopPropagation();
    const f=e.target.files[0];e.target.value='';
    if(!f)return;
    try{
      if(f.size>65536)throw Error('設定檔超過 64 KB');
      const job=normalizeCommand({op:'asset.repair',strategy:'series',...JSON.parse(await f.text())});
      if(job.op!=='asset.repair'||job.strategy!=='series'||!job.style||job.line||job.ramps||
        !job.width||!job.height)throw Error('請使用系列匯出的規則');
      activate(job);
    }catch(err){note('讀取失敗 · '+err.message);}
  };
  ready();
  return {
    active:()=>pinned,
    options:()=>pinned?{style:pinned.style}:{line:{width:+$('lineWidth').value,color:$('lineColor').value}},
    clear(){
      candidate=null;$('partKey').replaceChildren();ready();
    },
    show(data,cmd,size){
      const {line,...settings}=cmd;
      candidate={...settings,width:size[0],height:size[1],style:data.style};
      ready();
      const key=$('partKey');key.replaceChildren();
      for(const [role,[name,color]] of Object.entries(parts)){
        const n=data.counts[role];if(!n)continue;
        const tag=document.createElement('span');tag.textContent=name+' '+n;
        tag.style.borderLeftColor=color;key.append(tag);
      }
      const miss=data.missing.map(k=>parts[k][0]).join('、');
      note((pinned?'共用中':'已從本圖建立')+' · 可見眼睛候選 '+data.eyes+' 個'+
        (miss?' · 缺少'+miss+'色階，沿用共用近色':'')+(!data.face?' · 臉部位置待確認':''));
    }
  };
}
