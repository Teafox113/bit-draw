// One registry for core validation, CLI discovery and workflow parameters.
const int=(minimum,maximum)=>({type:'integer',minimum,maximum});
const num=(minimum,maximum)=>({type:'number',minimum,maximum});
const str=(maxLength=80,minLength=1)=>({type:'string',minLength,maxLength});
const en=(...values)=>({enum:values});const bool={type:'boolean'};
const obj=(properties,required=[])=>({type:'object',additionalProperties:false,required,properties});
const arr=(items,minItems=1,maxItems=64)=>({type:'array',items,minItems,maxItems});
const nullable=s=>({anyOf:[s,{type:'null'}]});const optionalFalse=s=>({anyOf:[s,{const:false}]});
const color={type:'string',pattern:'^#[0-9a-fA-F]{6}$'},id=str(),point=obj({x:int(0,1023),y:int(0,1023)},['x','y']);
const sourceRect=obj({x:int(0,8191),y:int(0,8191),width:int(1,8192),height:int(1,8192)},['x','y','width','height']);
export const rectangleSchema=obj({x:int(0,1023),y:int(0,1023),width:int(1,1024),height:int(1,1024)},['x','y','width','height']);
export const maskHintsSchema=obj({keep:arr(point),remove:arr(point)},['keep','remove']);
export const partialMaskHintsSchema=obj({keep:arr(point,0),remove:arr(point,0)});
const polygon=arr(obj({x:int(0,1024),y:int(0,1024)},['x','y']),3,64),protect=arr(rectangleSchema,0,32),ids=arr(id,1,128),colors=arr(color,1,256);
const commonRegion={region:nullable(rectangleSchema)},regionOptions={tolerance:int(0,255),connectivity:en(4,8)};
const groups=arr(obj({name:str(),category:str(40),points:arr(point,1,256),polygon},['name','category','points']),1,32);
const rules=obj({format:{const:'bitdraw-region-rules'},version:{const:1},name:str(),categories:arr(obj({category:str(40),colors:arr(color),mode:en('nearest','ramp')},['category','colors']),1,32)},['format','version','name','categories']);
const focus={kind:en('auto','photo','illustration'),subjectMode:en('fast','model','quality','anime'),subjectThreshold:num(.1,.9)};
const outline={mode:en('inner','outer'),style:en('solid','adaptive','selective','double'),geometry:en('diamond','square'),thickness:int(1,8),innerThickness:int(1,7),exteriorOnly:bool,color,lightColor:color,light:en('top-left','top','top-right','left','right','bottom-left','bottom','bottom-right'),labelIds:ids};
const finish={...focus,autoProtect:bool,protect,restoreDetails:bool,detailMode:en('balanced','strong','crisp','natural'),detailStrength:num(0,100),despeckle:optionalFalse(obj({maxArea:int(1,32),passes:int(1,3)})),outline:optionalFalse(obj(outline))};
const pixel={...focus,targetSize:int(1,1024),width:int(1,1024),height:int(1,1024),fit:en('contain','cover','stretch'),padding:int(0,511),crop:sourceRect,framing:en('full','face','subject'),colors:int(2,64),preset:en('photo','illustration','ai-pixel'),removeBackground:en(false,'fast','model','quality','anime'),preserveFeatures:bool,featureMode:en('balanced','crisp','natural'),featureStrength:num(0,100),paletteMethod:en('median','refined'),protect,finish:obj(finish)};
const matte=obj({width:int(1,512),height:int(1,512),method:str(),encoding:{const:'runs-v1'},runs:arr(int(0,262144),0,524288)},['width','height','method','encoding','runs']);
const grid=obj({cellWidth:int(1,8192),cellHeight:int(1,8192),offsetX:int(0,8191),offsetY:int(0,8191),method:en('dominant','center','average'),alphaThreshold:int(1,255),output:nullable(obj({width:int(1,1024),height:int(1,1024),fit:en('contain','cover','stretch'),padding:int(0,511),crop:sourceRect,matte,adaptive:en('adaptive','detail','clean')},['width','height']))});
const labelPatch={name:str(),category:str(40),palette:nullable(arr(color)),paletteName:str(60,0)};
const partition={layerId:id,groups,maxRegions:int(2,32),uncertainty:num(0,.9),edgeWeight:num(0,20),spatial:num(.001,1),tolerance:int(0,255),replace:bool};
const registry={};function add(op,properties={},required=[],coordinateSpace='none'){registry[op]={$schema:'https://json-schema.org/draft/2020-12/schema',title:`BIT DRAW ${op} v1`,'x-bitdraw-coordinateSpace':coordinateSpace,...obj({op:{const:op},version:{const:1},...properties},['op','version',...required])};}
add('mask.refine',{space:{const:'output'},layerId:id,region:rectangleSchema,hints:maskHintsSchema,uncertainty:{...num(0,.9),default:.08},edgeWeight:{...num(0,20),default:3},maxRemoveFraction:{...num(0,1),default:.35}},['space','layerId','region','hints'],'output');
export const MASK_REFINE_SCHEMA=registry['mask.refine'];
export const MASK_REFINE_V2_SCHEMA={...structuredClone(MASK_REFINE_SCHEMA),title:'BIT DRAW mask.refine v2',required:['op','version','space','layerId','region'],properties:{...MASK_REFINE_SCHEMA.properties,version:{const:2},hints:partialMaskHintsSchema,autoHints:{...bool,default:true},edgeGuard:{...num(0,.3),default:.015}}};
const seriesLine=obj({width:int(0,2),color},['width','color']);
const seriesRamps=obj(Object.fromEntries(['hair','skin','clothes','accessory','shadow','eyes','mouth','outline','background'].map(k=>[k,arr(color)])));
const seriesStyle=obj({version:{const:1},line:seriesLine,ramps:seriesRamps},['version','line','ramps']);
add('asset.repair',{strategy:en('fixed','adaptive','detail','clean','best','local','character','series','patch'),
  line:seriesLine,style:seriesStyle,
  features:bool,ink:bool,smooth:bool,
  ramps:obj({hair:arr(color,2,5),skin:arr(color,2,5),clothes:arr(color,2,5)}),
  target:en('face','eyes','left','right','mouth'),region:rectangleSchema,
  method:en('auto','structure','resample','smooth','contrast'),
  width:pixel.width,height:pixel.height,preset:pixel.preset,maxColors:pixel.colors,margin:pixel.padding,sticker:bool},[],'mixed');
add('image.cleanIslands',{maxArea:int(1,64),keepDistance:int(0,16),protect},[],'output');
add('outline.sticker',{innerWidth:int(1,4),outerWidth:int(1,4),allowClipping:bool,exteriorOnly:bool,color,lightColor:color,geometry:en('diamond','square')});
add('image.autoFocus',focus,[],'source');add('detail.protect',{regions:protect},['regions'],'output');add('image.finish',finish,[],'output');
add('image.cutout',{...focus,autoSubject:bool,allowUncertain:bool,labelIds:ids,polygon},[],'output');
add('image.pixelize',pixel,[],'mixed');add('image.pipeline',{...pixel,...partition,rules,reference:en('source','current')},[],'mixed');
add('region.autolabel',partition,[],'output');
add('region.mask',{id,action:en('add','subtract','intersect','split','merge','grow','shrink','fillHoles','keepLargest','constrain'),points:arr(point,1,256),polygon,regionIds:arr(id,1,1024),tolerance:int(0,255),radius:int(0,32),overlap:en('reject','transfer'),ids,name:str(),category:str(40),outsideId:id},['id','action'],'output');
add('region.label',{...labelPatch,...regionOptions,id,layerId:id,regionIds:arr(id,1,1024),polygon,mode:en('replace','add')},[],'output');
add('region.label.update',{id,patch:obj(labelPatch)},['id','patch']);add('region.label.delete',{id},['id']);
add('region.rules.apply',{rules,layerId:id,labelIds:ids,reference:en('source','current')},['rules']);
add('project.rename',{name:str(200)},['name']);add('grid.set',{grid},['grid'],'source');add('rebuild',{grid},[],'source');
add('palette.reduce',{...commonRegion,count:int(2,64),method:en('median','refined')},['count'],'output');add('palette.map',{...commonRegion,colors},[],'output');
add('palette.analyze',{count:int(2,64),name:str()},[],'source');add('palette.mix',{a:color,b:color,percent:num(0,100)},['a','b']);
add('color.replace',{...commonRegion,from:colors,color,tolerance:int(0,255)},['from','color'],'output');
for(const op of ['region.paint','region.paintVerified'])add(op,{...commonRegion,...regionOptions,x:int(0,1023),y:int(0,1023),color,...(op.endsWith('Verified')?{layerId:id,regionId:id}:{})},['x','y','color',...(op.endsWith('Verified')?['layerId','regionId']:[])],'output');
add('outline.auto',{...commonRegion,mode:en('outer','inner','regions'),color,thickness:int(1,4),...regionOptions},['color'],'output');
for(const op of ['paint.stroke','erase.stroke'])add(op,{...commonRegion,points:arr(point,1,65536),...(op==='paint.stroke'?{color}:{})},['points',...(op==='paint.stroke'?['color']:[])],'output');
add('paint.rect',{...commonRegion,...rectangleSchema.properties,color,filled:bool},['x','y','width','height','color'],'output');
add('paint.line',{...commonRegion,from:point,to:point,color},['from','to','color'],'output');add('fill',{...commonRegion,x:int(0,1023),y:int(0,1023),color},['x','y','color'],'output');
for(const op of ['undo','redo','layer.delete','layer.mergeDown'])add(op);
for(const op of ['layer.add','layer.duplicate'])add(op,{name:str()});add('layer.select',{id},['id']);add('layer.move',{index:int(0,15)},['index']);
add('layer.update',{id,patch:obj({name:str(),visible:bool,locked:bool,opacity:num(0,1)})},['patch']);
add('swatch.save',{id,name:str(60),colors:arr(color,0,256)},['name','colors']);add('swatch.replace',{from:colors,color},['from','color']);add('swatch.select',{id},['id']);add('swatch.delete',{id});
add('adjust',{...commonRegion,brightness:int(-100,100),contrast:int(-100,100)},[],'output');add('outline',{...commonRegion,color},['color'],'output');add('selection.clear',commonRegion,[],'output');
export const COMMAND_NAMES=Object.freeze(Object.keys(registry));
export function validateContract(s,v,path='command'){
 const fail=()=>{throw Error(`${path} 不符合指令規格`);};
 if(s.anyOf){if(!s.anyOf.some(a=>{try{validateContract(a,v,path);return true;}catch{return false;}}))fail();return v;}
 if('const'in s&&v!==s.const)fail();if(s.enum&&!s.enum.includes(v))fail();
 if(s.type==='null'&&v!==null)fail();if(s.type==='boolean'&&typeof v!=='boolean')fail();
 if(s.type==='object'){if(!v||typeof v!=='object'||Array.isArray(v))fail();for(const k of s.required??[])if(!Object.hasOwn(v,k))fail();for(const k of Object.keys(v)){if(!Object.hasOwn(s.properties,k)){if(s.additionalProperties===false)throw Error(`${path}.${k} 為未知欄位`);}else validateContract(s.properties[k],v[k],path+'.'+k);}}
 if(s.type==='array'){if(!Array.isArray(v)||v.length<s.minItems||v.length>s.maxItems)fail();v.forEach((x,i)=>validateContract(s.items,x,`${path}[${i}]`));}
 if(s.type==='integer'||s.type==='number'){if(!Number.isFinite(v)||s.type==='integer'&&!Number.isInteger(v)||v<s.minimum||v>s.maximum)fail();}
 if(s.type==='string'&&(typeof v!=='string'||v.length<s.minLength||v.length>s.maxLength||s.pattern&&!new RegExp(s.pattern).test(v)))fail();return v;
}
export function commandCatalog(){return {protocol:1,commands:COMMAND_NAMES.map(op=>({op,versions:op==='mask.refine'?[1,2]:[1],space:registry[op]['x-bitdraw-coordinateSpace']})),legacy:'省略 version 的舊指令以 v1 驗證；mask.refine 必須明確指定版本'};}
export function commandSchema(op,version=1){if(op===undefined||op==='list')return commandCatalog();const s=op==='mask.refine'&&version===2?MASK_REFINE_V2_SCHEMA:version===1?registry[op]:null;if(!s)throw Error('未知指令或版本');return structuredClone(s);}
// JS UI callers omit optional values via undefined; JSON wire callers naturally omit them.
function clean(v){if(Array.isArray(v))return v.map(clean);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>[k,clean(x)]));return v;}
export function normalizeCommand(input){if(!input||typeof input.op!=='string')throw Error('指令缺少 op');if(!COMMAND_NAMES.includes(input.op))throw Error('未知指令');const c=clean(input);if(c.version===undefined&&c.op!=='mask.refine')c.version=1;validateContract(commandSchema(c.op,c.version),c);return c;}
