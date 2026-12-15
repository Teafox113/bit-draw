// Copy only the trial entry points and local static ESM dependencies.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const root=new URL('../',import.meta.url),out=new URL('.trial-site/',root);
const files=new Set(['try.html','try.css','try.js','vendor/facefinder-LICENSE','LICENSE','.nojekyll']);
let bytes=0,gzip=0;
for(const name of files){
  if(!/^(vendor\/)?[\w.-]+$/.test(name))throw Error('Unexpected path '+name);
  const data=name==='.nojekyll'?Buffer.alloc(0):await readFile(new URL(name==='LICENSE'?name:'dist/'+name,root));
  if(name.endsWith('.js')){
    for(const match of data.toString().matchAll(/\bfrom\s*['"]\.\/([\w./-]+\.js)['"]/g))files.add(match[1]);
  }
  const file=new URL(name==='try.html'?'index.html':name,out);
  await mkdir(new URL('.',file),{recursive:true});
  await writeFile(file,data);
  bytes+=data.length;gzip+=gzipSync(data).length;
}
console.log({files:files.size,bytes,gzip});
