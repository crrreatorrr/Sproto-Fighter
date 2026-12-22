// E5: the socket can stop accepting sends a moment before Nakama fires ondisconnect. A send in that
// gap must not end a match that can rejoin, and the inputs from the gap must reach the hub afterwards.
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {Client,MatchData,Session} from '@heroiclabs/nakama-js';
import {HubDuel,OP,REJOIN_WINDOW_MS} from '../src/net/hubDuel';
import {OnlineMatch} from '../src/net/onlineMatch';

/** A hub that keeps one seat's stream like sproto_duel: a gap is refused, a join and every batch are ACKed. */
function fakeHub(){
 const held:number[]=[],sockets:ReturnType<typeof makeSocket>[]=[];
 let joins=0;
 const hub={held,sockets,refuseJoin:null as string|null,refuseHello:false};
 function makeSocket(){
  const socket={
   /** 'closing': isOpen() is false and sends are refused, but ondisconnect has not fired yet. */
   state:'open' as 'open'|'closing'|'closed',
   onmatchdata:(_:MatchData)=>{},onmatchmakermatched:(_:unknown)=>{},ondisconnect:(_:unknown)=>{},
   connect:async()=>{},disconnect(){socket.state='closed';},
   addMatchmaker:async()=>({ticket:'t'}),removeMatchmaker:async()=>{},leaveMatch:async()=>{},
   joinMatch:async(id?:string)=>{
    if(joins++&&hub.refuseJoin)throw new Error(hub.refuseJoin);
    if(joins>1)socket.deliver(OP.ACK,{have:held.length});
    return{match_id:id??'m1'};
   },
   sendMatchState:async(_:string,op:number,text:string)=>{
    // nakama-js rejects with this string, not an Error.
    if(socket.state!=='open'||(op===OP.HELLO&&hub.refuseHello))throw 'Socket connection has not been established yet.';
    if(op!==OP.INPUTS)return;
    const{start,masks}=JSON.parse(text) as{start:number;masks:number[]};
    if(start<=held.length)held.push(...masks.slice(held.length-start));
    socket.deliver(OP.ACK,{have:held.length});
   },
   deliver(op:number,body:unknown){socket.onmatchdata({match_id:'m1',op_code:op,data:new TextEncoder().encode(JSON.stringify(body))} as unknown as MatchData);},
  };
  sockets.push(socket);return socket;
 }
 return Object.assign(hub,{client:{createSocket:()=>makeSocket()} as unknown as Client});
}
const flush=async(n=40)=>{for(let i=0;i<n;i++)await Promise.resolve();};

async function joined(hub:ReturnType<typeof fakeHub>){
 const events:string[]=[];
 const duel=new HubDuel(hub.client,{user_id:'u1'} as Session,{
  onStart(){},onSignal(){},onRelay(){},onOutcome:()=>events.push('outcome'),
  onError:e=>events.push('error:'+(e instanceof Error?e.message:String(e))),
  onReconnecting:()=>events.push('reconnecting'),onReconnected:()=>events.push('reconnected'),
 });
 await duel.connect(false);await duel.queue({wager:false,fighter:'rivet',stage:'ranch'});
 hub.sockets[0]!.onmatchmakermatched({match_id:'m1'});await flush();
 return{duel,events};
}

afterEach(()=>{vi.useRealTimers();});

describe('a send while the hub socket is closing (E5)',()=>{
 it('rejoins the match instead of reporting an error',async()=>{
  const hub=fakeHub(),{duel,events}=await joined(hub),old=hub.sockets[0]!;
  old.state='closing';
  duel.sendInputs(0,[1,2,3]);duel.sendInputs(3,[4]);
  await flush();
  old.ondisconnect({});await flush();
  expect(events).toEqual(['reconnecting','reconnected']);
  expect(hub.sockets).toHaveLength(2);
 });
 it('still reports a loss that outlasts the rejoin window, once',async()=>{
  vi.useFakeTimers();
  const hub=fakeHub(),{duel,events}=await joined(hub);
  hub.sockets[0]!.state='closing';hub.refuseJoin='socket error';
  duel.sendInputs(0,[1]);
  await vi.advanceTimersByTimeAsync(REJOIN_WINDOW_MS+2000);
  expect(events).toEqual(['reconnecting','error:disconnected from hub']);
 });
 it('still reports a HELLO that could not be sent',async()=>{
  const hub=fakeHub();hub.refuseHello=true;
  const{events}=await joined(hub);
  expect(events).toEqual(['error:Socket connection has not been established yet.']);
 });
 it('says nothing about sends after the outcome',async()=>{
  const hub=fakeHub(),{duel,events}=await joined(hub);
  hub.sockets[0]!.deliver(OP.OUTCOME,{status:'settled',reason:'verified',winnerSeat:0});
  hub.sockets[0]!.state='closing';duel.sendInputs(0,[1]);await flush();
  expect(events).toEqual(['outcome']);
 });
 it('OnlineMatch stays in play and the hub ends up with every input, including the gap',async()=>{
  const hub=fakeHub(),phases:string[]=[];
  const match=new OnlineMatch({onPhase:p=>phases.push(p),onStart(){},onEvent(){},onOutcome(){}},2);
  const inner=match as unknown as{duel:HubDuel;peer:unknown;setReconnecting(on:boolean):void;receiveAck(have:number):void;begin(start:unknown):void;setPhase(phase:string):void};
  const duel=new HubDuel(hub.client,{user_id:'u1'} as Session,{
   onStart(){},onSignal(){},onRelay(){},onOutcome(){},
   // The handlers OnlineMatch.queue() installs.
   onError:()=>inner.setPhase('failed'),onAck:have=>inner.receiveAck(have),
   onReconnecting:()=>inner.setReconnecting(true),onReconnected:()=>inner.setReconnecting(false),
  });
  await duel.connect(false);await duel.queue({wager:false,fighter:'rivet',stage:'ranch'});
  hub.sockets[0]!.onmatchmakermatched({match_id:'m1'});await flush();
  inner.duel=duel;
  inner.begin({seat:0,fighters:['rivet','vela'],stage:'ranch',names:['a','b'],wager:null});
  inner.peer={send(){},close(){},kind:'direct'};
  match.play();
  const session=match.session!;
  for(let i=0;i<120;i++){
   if(i===40)hub.sockets[0]!.state='closing';
   if(i===45)hub.sockets[0]!.ondisconnect({});
   match.tick(i+1);
   session.addRemoteInputs(0,new Array(Math.min(session.frame,32)).fill(0),session.frame,session.frame-1);
   session.addRemoteInputs(Math.max(0,session.frame-32),new Array(32).fill(0),session.frame,session.frame-1);
   await flush();
  }
  expect(phases).not.toContain('failed');
  expect(match.status().reconnecting).toBe(false);
  expect(hub.sockets).toHaveLength(2);
  expect(hub.held.length).toBeGreaterThan(100);
  // Input delay 2, then 1, 2, 3, ... without a hole.
  expect(hub.held).toEqual([0,0,...Array.from({length:hub.held.length-2},(_,i)=>i+1)]);
 });
});
