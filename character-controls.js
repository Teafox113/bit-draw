const $=id=>document.getElementById(id);
const groups={hair:'頭髮',skin:'皮膚',clothes:'服裝'};
export const patches={face:'五官',eyes:'雙眼',left:'畫面左眼',right:'畫面右眼',mouth:'嘴部',region:'指定矩形'};
export function controls(lite=false){
  $('characterTools').innerHTML=`
  <label class="check"><input type="checkbox" id="smoothLines" checked> 整理鋸齒與多餘轉角</label>
  <details><summary>角色色階</summary>
  <p class="hint">依眼口位置估算。每組可填 2–5 個 HEX 色號，以空格分隔。留空保留原色。</p>
  <div id="toneList"></div>
  <div class="rampActions"><button type="button" id="toneExample">試用紫髮綠衣</button><button type="button" id="toneClear">還原配色</button></div>
  </details>`;
  for(const [key,name] of Object.entries(groups)){
    const label=document.createElement('label');
    label.innerHTML=name+' <span id="chips-'+key+'"></span><input type="text" id="tone-'+key+'" placeholder="自動" maxlength="45" spellcheck="false">';
    $('toneList').append(label);
  }
  $('patchTools').innerHTML=`
    <label>修正範圍<select id="patchTarget"></select></label>
    <div id="patchBox" hidden><label>輸出格座標 x, y, 寬, 高<input type="text" id="patchRect" placeholder="12,8,10,6"></label></div>
    <label id="methodLabel">修正方法<select id="patchMethod">
    <option value="auto">自動選優</option><option value="structure">眼口結構</option><option value="resample">原圖重新取樣</option>
    <option value="smooth">線條整理</option><option value="contrast">強化明暗</option></select></label>`;
  if(lite)$('patchTarget').add(new Option('不再修正',''));
  for(const [key,name] of Object.entries(patches))$('patchTarget').add(new Option(name,key));
  const sync=()=>{
    const target=$('patchTarget').value;
    $('patchBox').hidden=target!=='region';
    $('methodLabel').hidden=!target;
    if(target==='region'&&$('patchMethod').value==='structure')$('patchMethod').value='resample';
  };
  $('patchTarget').oninput=sync;
  const setTones=example=>{
    for(const key of Object.keys(groups))$('tone-'+key).value=example?
      ({hair:'#37325d #91508c #ffbdab',clothes:'#153549 #147f83 #9ae8b9'}[key]??''):'';
    $('characterTools').dispatchEvent(new Event(lite?'change':'input',{bubbles:true}));
  };
  $('toneClear').onclick=()=>setTones(false);
  $('toneExample').onclick=()=>setTones(true);
  sync();
  return {
    reset(){
      if(lite)$('patchTarget').value='';
      $('patchRect').value='';sync();
      for(const key of Object.keys(groups))$('tone-'+key).value='';
    },
    show(ramps={}){
      for(const key of Object.keys(groups)){
        const row=$('chips-'+key);row.replaceChildren();
        for(const color of ramps[key]??[]){
          const chip=document.createElement('i');
          chip.style.backgroundColor=color;chip.title=color;row.append(chip);
        }
        $('tone-'+key).placeholder=ramps[key]?.join(' ')||'自動';
      }
    },
    options(){
      const ramps={};
      for(const key of Object.keys(groups)){
        const value=$('tone-'+key).value.trim();
        if(!value)continue;
        const list=value.split(/[ ,，\s]+/).map(s=>s.startsWith('#')?s:'#'+s);
        if(list.length<2||list.length>5||list.some(c=>!/^#[a-f0-9]{6}$/i.test(c)))
          throw Error(groups[key]+'請填入 2–5 個六位 HEX 色號');
        ramps[key]=list;
      }
      return {smooth:$('smoothLines').checked,...(Object.keys(ramps).length?{ramps}:{})};
    },
    patch(){
      const target=$('patchTarget').value;
      if(!target)return;
      const job={op:'asset.repair',strategy:'patch',method:$('patchMethod').value};
      if(target!=='region')return {...job,target};
      const parts=$('patchRect').value.trim().split(/[ ,，\s]+/);
      if(parts.length!==4||parts.some(s=>!/^\d+$/.test(s)))throw Error('請輸入四個整數，例如 12,8,10,6');
      const [x,y,width,height]=parts.map(Number);
      return {...job,region:{x,y,width,height}};
    }
  };
}
