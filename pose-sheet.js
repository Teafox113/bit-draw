// Each square cell retains its own transparent border and the shared baseline.
export function poseCell(sheet,index){
  const {width:w,height,pixels:rgba}=sheet,width=w/3;
  if(!Number.isInteger(width)||!Number.isInteger(index)||index<0||index>2)throw Error('動作表需為三等欄');
  const pixels=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++){
    const start=4*(y*w+index*width);
    pixels.set(rgba.subarray(start,start+width*4),y*width*4);
  }
  return {width,height,pixels};
}
