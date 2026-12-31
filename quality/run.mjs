// Default: complete local release gate. Isolated GitHub repositories use --frontend-only.
import {runSuite} from '../audit-rules.mjs';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2);
if(args.length && (args.length!==1||args[0]!=='--frontend-only'))throw Error('Use --frontend-only or no arguments');
const full=!args.length;
const api=['auditpro-api-main','auditpro-api'].map(d=>path.resolve(root,'..',d)).find(p=>existsSync(path.join(p,'worker.js')));
if(full&&!api)throw Error('Cần kho auditpro-api hoặc auditpro-api-main bên cạnh frontend. Chỉ kiểm tra FE dùng --frontend-only.');
const node=process.execPath;
function run(cmd,argv,cwd=root){
  console.log('>',cmd,...argv);
  const result=spawnSync(cmd,argv,{cwd,stdio:'inherit',env:{...process.env,AUDIT_FULL:full?'1':'0'}});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status||1);
}
run(node,['build.mjs','--check']);
run(node,['sync-version.mjs','--check']);
if(full)run(node,['script/build.mjs','--check'],api);
run(node,['quality/inventory.mjs',...(full?['--full']:[])]);
run(node,['verify.mjs',...args]);
const env={...process.env,AUDIT_FULL:full?'1':'0'};
for(const [file,min] of [['accounting.test.mjs',266],['director.test.mjs',34],['static.test.mjs',4],
    ['quality/contracts.test.mjs',full?13:10]])runSuite(file,min,root,env);
if(full)runSuite('test/api.test.mjs',121,api,env);
run(process.env.PYTHON||'python3',['quality/browser.py']);
console.log(full?'PASS full local':'PASS frontend only. API and 13 cross-repository checks excluded.');
