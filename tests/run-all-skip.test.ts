// A-7: run-all.mjs labels a check that skipped itself SKIP, not PASS, and a skip does not fail the run.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {expect,it} from 'vitest';

const root=fileURLToPath(new URL('..',import.meta.url));
const runAll=(filter:string,env:Record<string,string|undefined>)=>spawnSync(process.execPath,['scripts/run-all.mjs',filter],{cwd:root,encoding:'utf8',env:{...process.env,...env}});

it('says SKIP and why, counts it apart and exits 0',()=>{
 for(const [filter,env] of [['audio-qa',{}],['hub-replay',{NAKAMA_URL:undefined}]] as const){
  const run=runAll(filter,env);
  expect(run.stdout).toMatch(new RegExp(`^SKIP .*${filter}`,'m'));
  expect(run.stdout).not.toMatch(/^PASS/m);
  expect(run.stdout).toContain('0/1 checks passed, 1 skipped');
  expect(run.stdout).toMatch(new RegExp(`^Skipped: ${filter}.*\\(.+\\)$`,'m'));
  expect(run.status).toBe(0);
 }
},30_000);
it('still says PASS for a check that ran, and FAIL with exit 1 for one that failed',()=>{
 const pass=runAll('guard-observer',{});
 expect(pass.stdout).toMatch(/^PASS .*guard-observer/m);
 expect(pass.stdout).toContain('1/1 checks passed in');
 const fail=runAll('hub-replay',{NAKAMA_URL:'http://127.0.0.1:1'});
 expect(fail.stdout).toMatch(/^FAIL .*hub-replay/m);
 expect(fail.stdout).toContain('0/1 checks passed in');
 expect(fail.status).toBe(1);
},60_000);
