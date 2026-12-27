// Static map of classic browser scripts and the optional Worker. Resolve direct
// lexical references in their actual scope, then map bundle offsets to source files.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {parse} from 'acorn';
import {analyze} from 'eslint-scope';
import postcss from 'postcss';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
const html=read('index.html').replace(/<!--[\s\S]*?-->/g,'');
const assets=[...html.matchAll(/<(script|link)\b[^>]*?\b(?:src|href)=["']\.\/([\w.-]+\.(?:js|css))(?=[?#"'])[^"']*["'][^>]*>/gi)];
const scripts=assets.filter(x=>x[1]==='script').sort((x,y)=>Number(/\bdefer\b/.test(x[0]))-Number(/\bdefer\b/.test(y[0]))).map(x=>x[2]);
const styles=assets.filter(x=>x[1]==='link').map(x=>x[2]);
const manifest=JSON.parse(read('build.json'));
const map={scripts,styles,manifest,files:{},edges:{},duplicates:[],unusedCandidates:[],cssOverrides:[],issues:[]};
function check(test,msg){if(!test)map.issues.push(msg)}
const core=fs.readdirSync(root);
const parts=Object.values(manifest).flat();
check(scripts.length>0&&styles.length>0,'Missing local assets');
check(new Set([...scripts,...styles]).size===assets.length,'Repeated script or stylesheet');
check(parts.length===new Set(parts).size,'Part included more than once');
for(const f of core.filter(f=>f.endsWith('.js')||f.endsWith('.css'))){
  check(f==='sw.js'||scripts.includes(f)||styles.includes(f)||parts.includes(f),'Unmapped '+f);
  if(f.startsWith('part-'))check(parts.includes(f)&&!scripts.includes(f),'Orphan part '+f);
}
for(const [bundle,inputs] of Object.entries(manifest)){
  check(scripts.includes(bundle),'Unused bundle '+bundle);
  check(inputs.map(read).join('')===read(bundle),'Outdated bundle '+bundle);
}
const bodies=new Map();
function inspect(group,units,sourceType){
  let text='';
  const offsets=[];
  for(const [unit,files] of units){
    if(sourceType==='script')new vm.Script(read(unit),{filename:unit});
    for(const file of files){
      const data=read(file);
      offsets.push([text.length,file,data]);
      map.files[file]={unit,group,sha256:hash(data),bytes:Buffer.byteLength(data),functions:0};
      text+=data+(sourceType==='module'?'\n':'');
    }
    text+='\n;\n';
  }
  const at=n=>offsets.findLast(([offset])=>offset<=n.start);
  const loc=n=>{const [start,file,data]=at(n);return file+':'+data.slice(0,n.start-start).split('\n').length};
  const ast=parse(text,{ecmaVersion:'latest',sourceType,ranges:true});
  const scopes=analyze(ast,{ecmaVersion:2024,sourceType,optimistic:true,ignoreEval:true});
  for(const scope of scopes.scopes)for(const v of scope.variables){
    const defs=v.defs.filter(x=>x.type==='FunctionName');
    if(defs.length>1)map.issues.push('Duplicate function '+v.name+' '+defs.map(x=>loc(x.name)).join(' '));
    if(!v.identifiers.length)continue;
    const to=at(v.identifiers[0])[1];
    if(defs.length&&scope.type==='function'&&!v.references.length)map.unusedCandidates.push([v.name,loc(v.identifiers[0])]);
    for(const ref of v.references){
      const from=at(ref.identifier)[1];
      if(from===to)continue;
      const edge=(map.edges[from]??={})[to]??=[];
      if(!edge.includes(v.name))edge.push(v.name);
    }
  }
  function walk(node){
    if(!node?.type)return;
    if(['FunctionDeclaration','ArrowFunctionExpression','FunctionExpression'].includes(node.type)){
      map.files[at(node)[1]].functions++;
      if(node.id&&node.body.end-node.body.start>=180){
        const key=hash(text.slice(node.body.start,node.body.end));
        if(!bodies.has(key))bodies.set(key,[]);
        bodies.get(key).push([node.id.name,loc(node)]);
      }
    }
    if(node.type==='ObjectExpression'){
      const keys=new Set();
      for(const p of node.properties){
        if(p.type!=='Property'||p.computed||p.kind!=='init')continue;
        const key=String(p.key.name??p.key.value);
        check(!keys.has(key),'Duplicate property '+key+' '+loc(p));keys.add(key);
      }
    }
    for(const value of Object.values(node)){
      if(Array.isArray(value))value.forEach(walk);
      else if(value?.type)walk(value);
    }
  }
  walk(ast);
}
inspect('FE',scripts.map(f=>[f,manifest[f]||[f]]),'script');
inspect('SW',[['sw.js',['sw.js']]],'script');
if(process.argv.includes('--full')){
  const api=['../auditpro-api-main','../auditpro-api'].find(f=>fs.existsSync(path.join(root,f,'worker.js')));
  if(!api)throw Error('Missing sibling API repository');
  const files=fs.readdirSync(path.join(root,api,'src')).filter(f=>f.endsWith('.js')).sort().map(f=>api+'/src/'+f);
  check(files.map(read).join('\n')===read(api+'/worker.js'),'Worker source differs');
  inspect('API',[[api+'/worker.js',files]],'module');
}
map.duplicates=[...bodies.values()].filter(g=>g.length>1);
const declarations=new Map();
for(const f of styles){
  const css=read(f);
  const row=map.files[f]={group:'CSS',sha256:hash(css),bytes:Buffer.byteLength(css),rules:0,important:0};
  postcss.parse(css,{from:f}).walkRules(rule=>{
    row.rules++;
    if(rule.parent.type!=='root')return;
    for(const d of rule.nodes){
      if(d.type!=='decl')continue;
      if(d.important)row.important++;
      const key=JSON.stringify([rule.selector,d.prop,d.important||false]);
      const prev=declarations.get(key);
      if(prev&&prev.file!==f&&prev.value!==d.value)map.cssOverrides.push([rule.selector,d.prop,prev.file+':'+prev.line,f+':'+d.source.start.line]);
      declarations.set(key,{file:f,line:d.source.start.line,value:d.value});
    }
  });
}
const dest=process.env.AUDIT_MAP;
if(dest)fs.writeFileSync(dest,JSON.stringify(map,null,2),{flag:"wx"});
console.log('Files',Object.keys(map.files).length,'possible clones',map.duplicates.length,'unused candidates',map.unusedCandidates.length,'CSS cascade candidates',map.cssOverrides.length);
if(map.issues.length){console.error(map.issues);process.exitCode=1}
