// E11: what a hostile opponent sends must not make the rollback session store without limit.
// Honest play under delay and loss is covered by scripts/rollback-smoke.mjs.
import {describe,expect,it} from 'vitest';
import {createState} from '../src/core';
import {MAX_REMOTE_LEAD,RollbackSession} from '../src/net/rollback';

const make=()=>{
 const session=new RollbackSession(createState('rivet','versus','vela'),{localSlot:0,inputDelay:2});
 const inner=session as unknown as{remoteInputs:Map<number,number>;remoteChecksums:Map<number,number>};
 return{session,inputs:inner.remoteInputs,checksums:inner.remoteChecksums};
};

describe('packets from a hostile peer (E11)',()=>{
 it('stores nothing for frames far ahead',()=>{
  const{session,inputs,checksums}=make();
  for(let i=0;i<5000;i++)session.receivePacket({start:1e6+i*32,frame:4e9,ack:2e9,advantage:-128,inputs:Array(32).fill(65535),
   checksums:[[5e6+i*4,1],[5e6+i*4+1,1],[5e6+i*4+2,1],[5e6+i*4+3,1]],stamp:1,echo:0},i);
  expect([inputs.size,checksums.size]).toEqual([0,0]);
 });
 it('stays bounded when every frame near the present is claimed, while the match runs or is stalled',()=>{
  const{session,inputs,checksums}=make();
  let most=0;
  for(let i=0;i<600;i++){
   // Frame 400 never comes, so the session stalls there.
   if(i!==400&&i<=session.frame+1)session.addRemoteInputs(Math.min(i,399),[0],i,i);
   for(let f=0;f<600;f+=7)session.addRemoteChecksum(f===29?1:f,1);
   for(let f=401;f<2000;f+=32)session.addRemoteInputs(f,Array(32).fill(0),i,i);
   session.addLocalInput(0);session.advance();
   most=Math.max(most,inputs.size,checksums.size);
  }
  expect(session.confirmedFrame).toBeGreaterThan(300);
  expect(session.stalled).toBe(true);
  expect(most).toBeLessThan(2*MAX_REMOTE_LEAD+64);
 });
 it('still takes an input or a checksum that arrives early, and still finds a desync',()=>{
  const{session,checksums}=make();
  session.addRemoteInputs(8,[1],0,0);
  session.addRemoteChecksum(29,123);
  expect(checksums.size).toBe(1);
  for(let i=0;i<40;i++){session.addRemoteInputs(i,[i===8?1:0],i,i);session.addLocalInput(0);session.advance();}
  expect(session.confirmedInputs[8]).toEqual([0,1]);
  expect(session.desync).toMatchObject({frame:29,remote:123});
  expect(checksums.size).toBe(0);
 });
});
