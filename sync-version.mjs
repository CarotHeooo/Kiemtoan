// Release classic scripts, styles and manifest under a single cache version.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('./',import.meta.url));
const page=path.join(root,'index.html'),worker=path.join(root,'sw.js');
const arg=process.argv[2]??'--check';
const update=arg!=='--check';
if(process.argv.length>3||update&&!/^[1-9]\d+\.?\d{2}$/.test(arg)){
  console.error('Dùng --check hoặc mã phát hành như 1245 hay 12.45');
  process.exit(1);
}
let html=fs.readFileSync(page,'utf8'),sw=fs.readFileSync(worker,'utf8');
const cache=/^const\s+CACHE_NAME\s*=\s*'auditpro-cache-v([1-9]\d+)\.(\d{2})'\s*;/m;
const header=sw.match(cache);
const version=update?arg.replace('.',''):header?.slice(1).join('');
const errors=[];
if(!header)errors.push('CACHE_NAME');
const versioned=/(\.\/[\w.-]+\.(?:js|css|json))\?v=[\w.-]+(?=['"])/g;
if(update){
  html=html.replace(versioned,'$1?v='+version);
  sw=sw.replace(versioned,'$1?v='+version).replace(cache,"const CACHE_NAME = 'auditpro-cache-v"+version.slice(0,-2)+'.'+version.slice(-2)+"';");
}
function inventory(urls,source){
  const files=new Set();
  for(const url of urls){
    if(/^(?:https?:)?\/\//i.test(url)||!/\.(?:js|css|json)(?:[?#]|$)/i.test(url))continue;
    const file=url.split(/[?#]/)[0].replace(/^\.\//,'');
    if(files.has(file)||!/^[\w-][\w.-]*$/.test(file)||url!=='./'+file+'?v='+version||!fs.statSync(path.join(root,file),{throwIfNoEntry:false})?.isFile())errors.push(source+' '+url);
    files.add(file);
  }
  if(!files.size)errors.push(source+' trống');
  return files;
}
const tags=html.replace(/<!--[\s\S]*?-->/g,'').matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi);
const core=sw.match(/^const\s+CORE_ASSETS\s*=\s*\[([\s\S]*?)\]\s*;/m)?.[1]||'';
const urls=core.replace(/^\s*\/\/.*$/gm,'').replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/['"]([^'"]+)['"]/g);
const hm=inventory(Array.from(tags,x=>x[1]),'index.html');
const sm=inventory(Array.from(urls,x=>x[1]),'CORE_ASSETS');
for(const file of new Set([...hm,...sm]))if(!hm.has(file)||!sm.has(file))errors.push('Thiếu '+file);
console.log('CACHE_NAME:',sw.match(cache)?.[0],'TOTAL_ASSETS:',hm.size,'MISMATCHES:',errors.length);
if(errors.length){console.error(errors);process.exit(1)}
if(update){
  fs.writeFileSync(page,html);
  fs.writeFileSync(worker,sw);
}
