// A checkout whose path has a space must work: `URL.pathname` is percent-encoded ("a%20b"), so using it as a
// file path looks for a folder that does not exist. fileURLToPath() decodes it.
import {spawnSync} from 'node:child_process';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {expect,it} from 'vitest';

const root=fileURLToPath(new URL('..',import.meta.url));

it('scripts/lib/load.mjs bundles source from a folder with a space in its path',()=>{
 const temp=mkdtempSync(join(tmpdir(),'sproto-path-'));
 try{
  const clone=join(temp,'with a space');
  mkdirSync(join(clone,'scripts/lib'),{recursive:true});mkdirSync(join(clone,'src'));
  copyFileSync(join(root,'scripts/lib/load.mjs'),join(clone,'scripts/lib/load.mjs'));
  symlinkSync(join(root,'node_modules'),join(clone,'node_modules'),'junction');
  writeFileSync(join(clone,'src/core.ts'),'export const answer: number = 42;\n');
  const code=`const m=await import(${JSON.stringify(pathToFileURL(join(clone,'scripts/lib/load.mjs')).href)});
   const core=await m.loadCore(),again=await import(m.dataUrl(await m.bundle('src/core.ts')));
   console.log(core.answer,again.answer);`;
  const run=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8'});
  expect(run.stdout.trim(),run.stderr).toBe('42 42');
 }finally{rmSync(temp,{recursive:true,force:true});}
},30_000);

it('no script or test uses the pathname of an import.meta.url address as a file path',()=>{
 const files=(dir:string):string[]=>readdirSync(dir).flatMap(name=>{const path=join(dir,name);return statSync(path).isDirectory()?files(path):/\.(mjs|mts|ts)$/.test(name)?[path]:[];});
 const wrong=['scripts','tests','tools'].flatMap(dir=>files(join(root,dir))).filter(path=>path!==fileURLToPath(import.meta.url))
  .flatMap(path=>readFileSync(path,'utf8').split('\n').flatMap((line,i)=>/new URL\([^;]*\b(import\.meta\.url|root)\)\.pathname/.test(line)?[`${path.slice(root.length)}:${i+1}`]:[]));
 expect(wrong).toEqual([]);
});
