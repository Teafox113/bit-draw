import {readFile} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';

// Simulate the 8-bit premultiplied canvas round trip for translucent edges.
export function canvasSource(source){
  const pixels=source.pixels.slice();
  for(let i=0;i<pixels.length;i+=4){
    const a=pixels[i+3];
    if(a===255)continue;
    for(let j=i;j<i+3;j++)pixels[j]=a?Math.round(Math.round(pixels[j]*a/255)*255/a):0;
  }
  return {...source,pixels};
}

// Minimal decoder limited to the pinned, non-interlaced 8-bit test originals.
const ids={poses:'4e3217d8692e50998490c9d4d72bf836dce8aa4a93c29247a97640b588c891af',
  courier:'6ff9f1db8cdb2ea663ef4add15f6b4159633e88677f155842fba495630a750bd',
  herbalist:'9741a72bd0b2945a20086b200d3f24d4bbed675b089f776f6dbb2273d0a6439c',
  panda:'5d46e634ccd60fad7fc7a6d69e0e2910bc490fdc122de73b6b8d543985cc004c',
  kettle:'d8b12ba599e1b345a5f364369bedb98b373fecd2e91d858ffafe2b31d2911226'};
export async function aiSource(name){
  if(!Object.hasOwn(ids,name))throw Error('Unknown fixture');
  const b=await readFile(new URL('../dist/examples/'+name+'.png',import.meta.url));
  if(createHash('sha256').update(b).digest('hex')!==ids[name])throw Error('Unexpected fixture');
  const width=b.readUInt32BE(16),height=b.readUInt32BE(20),n=b[25]===6?4:3,chunks=[];
  for(let p=8;p<b.length;){
    const end=p+8+b.readUInt32BE(p);
    if(b.toString('ascii',p+4,p+8)==='IDAT')chunks.push(b.subarray(p+8,end));
    p=end+4;
  }
  const data=inflateSync(Buffer.concat(chunks)),pixels=new Uint8Array(width*height*4);
  const stride=width*n+1;
  for(let y=0,p=0;y<height;y++){
    const filter=data[p++];
    for(let x=0;x<width*n;x++,p++){
      const a=x<n?0:data[p-n],b=y?data[p-stride]:0,c=y&&x>=n?data[p-stride-n]:0;
      const l=Math.abs(b-c),u=Math.abs(a-c),d=Math.abs(a+b-2*c);
      const paeth=l<=u&&l<=d?a:u<=d?b:c;
      data[p]+=filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>1:paeth;
    }
    for(let x=0;x<width;x++){
      const i=(y*width+x)*4,j=y*stride+1+x*n;
      pixels[i]=data[j];pixels[i+1]=data[j+1];pixels[i+2]=data[j+2];pixels[i+3]=n===4?data[j+3]:255;
    }
  }
  return {width,height,pixels};
}
