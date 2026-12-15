import {Engine,makeProject,composite} from './core.js';

self.onmessage=({data:{source,cmd}})=>{
  try{
    const e=new Engine(makeProject(source,'Trial',{compactSource:true}));
    e.wantFeedback=true;
    e.dispatch(cmd);
    const p=e.project,pixels=Uint8ClampedArray.from(composite(p));
    self.postMessage({width:p.width,height:p.height,palette:p.palette.slice(0,64),pixels,result:e.assetResult,feedback:e.feedback},[pixels.buffer]);
  }catch(e){self.postMessage({error:e.message});}
};
