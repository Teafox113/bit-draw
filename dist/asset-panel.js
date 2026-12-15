const $=id=>document.getElementById(id);
export function gridText(g) {
  if(g.estimate)return '非規則格距約 '+g.estimate.pitch+' px · 建議 '+g.estimate.size.join(' × ')+'，請預演確認。';
  if(g.mode==='review') return '格線待確認，請指定尺寸或手動校準。'+(g.cell?'候選 '+g.cell.join(' × ')+' px，邊緣有不完整格。':'');
  return (g.mode==='native'?'原生尺寸已保護':'每格 '+g.cell.join(' × ')+'，起點 '+g.offset.join(', '))+' · '+g.size.join(' × ')+' px';
}
export function initAssetPanel(documents,request) {
  let preview=null;
  const reset=()=>{
    preview=null;$('assetApply').disabled=true;
    $('assetGoal').hidden=$('assetMode').value==='auto';
    $('assetInfo').textContent='可先辨識原圖或驗收目前成品。';
  };
  const goal=()=>$('assetMode').value==='auto'?{}:{
    width:+$('assetW').value,height:+$('assetH').value,maxColors:+$('assetColors').value,margin:+$('assetMargin').value
  };
  $('assetPanel').oninput=reset;
  for(const action of ['Detect','Score','Audit','Preview','Apply']) $('asset'+action).onclick=async()=>{
    const d=documents.get(),documentId=d.id,expectedRevision=d.revision;
    const log=text=>{if(documents.activeId===documentId)$('assetInfo').textContent=text;};
    try {
      const target=goal(),commands=[{op:'asset.repair',strategy:$('assetStrategy').value,...target,...(target.width!==undefined?{sticker:$('assetSticker').checked}:{})}];
      const key=JSON.stringify([documentId,expectedRevision,commands]);
      if(action==='Apply' && preview!==key) throw Error('文件或設定已變動，請重新預演。');
      reset();
      if(action==='Detect') return log(gridText(await request({action:'document.grid',documentId})));
      if(action==='Score'){
        const q=await request({action:'document.score',documentId,expectedRevision});
        return log('主體 '+q.score+' 分 · 邊緣 '+q.edges+' · 顏色 '+q.color+' · 形狀 '+q.shape+' · 潔淨度 '+q.clean+' · 可疑孤點 '+q.isolated);
      }
      if(action==='Audit'){
        const r=await request({action:'document.audit',documentId,expectedRevision,goal:target});
        return log((r.pass?'PNG 通過':'待修正 · '+r.issues.join(', '))+' · '+r.size.join(' × ')+' · '+r.colors+' 色 · 半透明 '+r.partial+' 格 · 回讀差異 '+r.pngChanged+' 格');
      }
      const dryRun=action==='Preview';
      const {asset:r}=await request({action:'document.apply',documentId,expectedRevision,commands,dryRun});
      if(dryRun && documents.activeId===documentId){preview=key;$('assetApply').disabled=false;}
      const scores=Object.entries(r.ranks).map(([id,s])=>({fixed:'固定',adaptive:'校準',detail:'細節',clean:'清理'})[id]+(id===r.selected?' ✓ ':' ')+(s??'未通過')).join(' / ');
      log((dryRun?'預演通過':'已套用')+' · '+r.size.join(' × ')+' · '+r.colors+' 色 · 留白 '+r.margin+' px'+(r.fixes.some(f=>f.bodyBudget)?' · 已為輪廓重新縮色':'')+' · '+scores+(r.review?' · 建議看圖':''));
    } catch(e){log(e.message);}
  };
  return reset;
}
