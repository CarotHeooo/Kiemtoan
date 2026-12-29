import {checkRules} from './audit-rules.mjs';
checkRules('FE');
// Validate the entire manifest and all scripts before replacing any bundle.
import {readFileSync,readdirSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {Script} from 'node:vm';
const root=new URL('./',import.meta.url);
const read=f=>readFileSync(new URL(f,root),'utf8');
const manifest=JSON.parse(read('build.json'));
const targets={'accounting-pro.js':'accounting-pro','smart-scan-accounting.js':'smart-scan-accounting','js-app-init.js':'init'};
const sources=new Set(readdirSync(root).filter(f=>/^part-.*\.js$/.test(f)));
const bundles=[];
if(Object.keys(manifest).length!==Object.keys(targets).length)throw Error('Kiểm tra ba tệp đích trong build.json.');
for(const [target,group] of Object.entries(targets)){
  const parts=manifest[target];
  if(!Array.isArray(parts)||!parts.length)throw Error('Thiếu danh sách nguồn cho '+target);
  if(group==='accounting-pro')for(const required of ['02a-book-store','06a-review']){
    const file='part-accounting-pro-'+required+'.js';
    if(!parts.includes(file))throw Error('Thiếu '+file+' trong build.json.');
  }
  const chunks=parts.map(file=>{
    if(!file.startsWith('part-'+group+'-')||!sources.delete(file))throw Error('Thiếu, trùng hoặc sai nhóm '+file+' trong '+target);
    const code=read(file);
    if(!code.trim())throw Error('Tệp nguồn rỗng '+file);
    return code;
  });
  const out=chunks.join('');
  new Script(out,{filename:target});
  bundles.push({target,parts,chunks,out});
}
if(sources.size)throw Error('Chưa khai báo trong build.json: '+[...sources].join(', '));
for(const {target,parts,chunks,out} of bundles){
  const dest=new URL(target,root);
  const current=existsSync(dest)?read(target):'';
  if(current===out)continue;
  if(process.argv.includes('--check')){
    let offset=0;
    const index=chunks.findIndex(chunk=>{
      if(!current.startsWith(chunk,offset))return true;
      offset+=chunk.length;return false;
    });
    console.error(target+' không khớp nguồn. Kiểm tra '+(parts[index]||'cuối tệp')+' và build.json trước khi chạy node build.mjs.');
    process.exitCode=1;
  }else{
    const temp=new URL('.'+target+'.'+process.pid+'.tmp',root);
    writeFileSync(temp,out,{flag:'wx'});
    renameSync(temp,dest);
  }
}
