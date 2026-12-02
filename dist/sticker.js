import {styledOutline} from './outline-styles.js';
export function stickerPixels(p,source,c){
 const {innerWidth=1,outerWidth=2,allowClipping=false,exteriorOnly=true,color='#252333',lightColor='#ffffff',geometry='diamond'}=c;
 if(![innerWidth,outerWidth].every(v=>Number.isInteger(v)&&v>=1&&v<=4)||typeof allowClipping!=='boolean')throw Error('貼紙內／外圈各需 1–4 px，allowClipping 需布林值');
 let margin=Infinity;const mask=Uint8Array.from({length:p.width*p.height},(_,i)=>source[i*4+3]?1:0);for(let i=0;i<mask.length;i++)if(mask[i])margin=Math.min(margin,i%p.width,Math.floor(i/p.width),p.width-1-i%p.width,p.height-1-Math.floor(i/p.width));if(!Number.isFinite(margin))throw Error('沒有可描邊的主體');
 const total=innerWidth+outerWidth,clipped=margin<total;if(clipped&&!allowClipping)throw Error(`輪廓需要至少 ${total} px 透明留白，目前只有 ${margin} px；請提高像素化 padding 或明確 allowClipping`);
 const pixels=source.slice(),outlined=styledOutline(p,pixels,{style:'double',mode:'outer',thickness:total,innerThickness:innerWidth,exteriorOnly,color,lightColor,geometry},mask,new Uint8Array(mask.length));for(let i=0;i<mask.length;i++)if(mask[i])pixels.fill(0,i*4,i*4+4);
 if(!outlined)throw Error('沒有可用的描邊空間');return {pixels,summary:{outlined,innerWidth,outerWidth,exteriorOnly,clipped}};
}
