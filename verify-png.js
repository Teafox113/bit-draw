import {audit} from './asset.js';

// Verify the bytes that will be downloaded, including compositing and alpha conversion.
export async function verifyPng({width,height},pixels,goal) {
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.putImageData(new ImageData(Uint8ClampedArray.from(pixels),width,height),0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob) throw Error('PNG 編碼失敗');
  const decoded=await createImageBitmap(blob);
  try {
    if(decoded.width!==width || decoded.height!==height) throw Error('PNG 尺寸不符');
    ctx.clearRect(0,0,width,height);ctx.drawImage(decoded,0,0);
    const data=ctx.getImageData(0,0,width,height).data;
    const report=audit({width,height},data,goal);
    let changed=0;
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]!==pixels[i+3] || (data[i+3] &&
        (data[i]!==pixels[i] || data[i+1]!==pixels[i+1] || data[i+2]!==pixels[i+2]))) changed++;
    }
    if(changed){report.pass=false;report.issues.push('png-diff');}
    return {blob,report:{...report,pngChanged:changed}};
  } finally {decoded.close();}
}
