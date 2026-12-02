import {readFile,writeFile} from 'node:fs/promises';
const template=await readFile('qa/sampling-review-template.html','utf8'),data=await readFile('qa/sampling-review/data.json','utf8');
await writeFile('dist/sampling-review.html',template.replace('/* DATA */',data));
