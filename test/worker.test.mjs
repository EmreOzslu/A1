import assert from 'node:assert/strict';
import worker,{SeaRoom,SeaState,HALF,CRATE_COUNT,safeWater,delta,wrap} from '../worker.mjs';
let clock=100000, serial=0;
const state=new SeaState({now:()=>clock,makeId:()=>String(++serial).padStart(24,'a')});
const room=new SeaRoom({}, {}, {state});
const env={SEA_ROOM:{idFromName:x=>{assert.equal(x,'keelful-main-v1');return x;},get:()=>room}};
const call=async(name,data,token='',extra={})=>{
 const req=new Request('https://play.example/api/sea/'+name,{
  method:'POST',headers:{origin:'https://play.example','content-type':'application/json',
   ...(token?{authorization:'Bearer '+token}:{}),...extra},
  body:data===undefined?undefined:typeof data==='string'?data:JSON.stringify(data)});
 const res=await worker.fetch(req,env);return {status:res.status,json:await res.json(),headers:res.headers};
};
assert.ok(Math.abs(HALF-354.9)<1e-9);
assert.ok(Math.abs(delta(-HALF+2,HALF-2)-4)<1e-9);
assert.ok(Math.abs(wrap(HALF+6)-(-HALF+6))<1e-9);
assert.equal((await call('join',{name:'Injection'},'',{origin:'https://evil.example'})).status,403);
assert.equal((await call('join',{name:'<>'})).status,400);
assert.equal((await call('join','{ invalid')).status,400);
assert.equal((await call('join',JSON.stringify({name:'Q'.repeat(2100)}))).status,413);
const a=await call('join',{name:' Ada <test> ',x:100});
const b=await call('join',{name:'Bora'});
assert.equal(a.status,201);assert.equal(b.status,201);
assert.equal(a.json.you.name,'Ada test');assert.equal(a.json.you.rank,1);
assert.notEqual(a.json.you.id,b.json.you.id);assert.notEqual(a.json.you.x,b.json.you.x);
assert.equal(a.json.crates.length,CRATE_COUNT);
assert.equal(new Set(a.json.crates.map(x=>x.id)).size,CRATE_COUNT);
assert.ok([...a.json.crates,...a.json.bots,a.json.you,b.json.you].every(x=>safeWater(x.x,x.z)));
assert.deepEqual(a.json.bots.map(x=>x.id),['bot-1','bot-2','bot-3','bot-4']);
assert.equal(b.json.players.length,1);
assert.equal((await call('sync',{seq:1,x:2,z:0,yaw:0,speed:0},'madeup'.repeat(4))).status,401);
clock+=200;
let move=await call('sync',{seq:1,x:12,z:.5,yaw:1.2,speed:4,rank:200,score:9999},a.json.token);
assert.equal(move.status,200);assert.ok(move.json.you.x>2&&move.json.you.x<3.2);
assert.equal(move.json.you.rank,1);assert.equal(move.json.you.score,0);
assert.equal((await call('sync',{seq:2,x:2,z:0,yaw:0,speed:0},a.json.token)).status,429);
clock+=200;
assert.equal((await call('sync',{seq:2,x:'2',z:0,yaw:0,speed:0},a.json.token)).status,400);
const disconnected=await call('sync',{seq:2,x:move.json.you.x,z:move.json.you.z,yaw:0,speed:0,claim:move.json.crates[0].id},a.json.token);
assert.equal(disconnected.status,200);assert.equal(disconnected.json.claimed,false);
const c=state.crates.find(q=>safeWater(q.x,q.z,1));
for(const p of state.sessions.values()) {p.x=c.x;p.z=c.z;}
clock+=400;
const s0=await call('sync',{seq:3,x:c.x,z:c.z,yaw:0,speed:0,claim:c.id},a.json.token);
const s1=await call('sync',{seq:1,x:c.x,z:c.z,yaw:0,speed:0,claim:c.id},b.json.token);
assert.equal(s0.status,200);assert.equal(s1.status,200);
assert.equal(s0.json.claimed,true);assert.equal(s1.json.claimed,false);
assert.equal(s0.json.you.rank,2);assert.equal(s1.json.you.rank,1);
assert.equal(s1.json.crates.length,CRATE_COUNT);
assert.ok(!s1.json.crates.some(x=>x.id===c.id));
const replay=await call('sync',{seq:3,x:c.x,z:c.z,yaw:0,speed:0,claim:c.id},a.json.token);
assert.equal(replay.json.claimed,true);assert.equal(replay.json.you.score,1);
// Boundary continuation uses nearest image instead of a 710-metre teleport.
const p=state.sessions.get(a.json.token);
p.x=HALF-.14;p.z=0;clock+=200;
move=await call('sync',{seq:4,x:-HALF+.2,z:0,yaw:1.57,speed:2},a.json.token);
assert.ok(Math.abs(move.json.you.x-(-HALF+.2))<.002);assert.equal(move.json.you.rank,2);
// Stale/slow clients cannot fly through an obstacle.
p.x=5;p.z=-18;p.score=200;clock+=1300;
move=await call('sync',{seq:5,x:26,z:-18,yaw:1.57,speed:12},a.json.token);
assert.equal(move.json.you.x,5);
assert.equal((await call('leave',undefined,b.json.token)).json.ok,true);
clock+=50001;
assert.equal((await call('sync',{seq:6,x:0,z:0,yaw:0,speed:0},a.json.token)).status,401);
function simulation(multiple){
 let t=200000,j=0;
 const a=new SeaState({now:()=>t,seed:7,makeId:()=>String(++j).padStart(23,'a')});
 for(let i=0;i<multiple;i++)assert.equal(a.join('test-'+i,'ip-'+i)[0],201);
 for(let k=1;k<=1200;k++) {
  t=200000+k*200;a.advanceBots(t);
  if(multiple===2)a.advanceBots(t);
 }
 for(const q of a.bots)assert.ok(safeWater(q.x,q.z,.03));
 return [a.bots.map(q=>[q.x,q.z,q.score]),a.crates.length];
}
const single=simulation(1),double=simulation(2);
assert.deepEqual(single,double);
assert.ok(single[0].every(q=>q[2]>0));assert.equal(single[1],CRATE_COUNT);
const proofState=new SeaState({now:()=>clock,identityOnly:true});
const gated=new SeaRoom({}, {}, {state:proofState});
const proofEnv={SEA_ROOM:{idFromName:x=>x,get:()=>gated}};
let guarded=await worker.fetch(new Request('https://peer.example/api/sea/join',{method:'POST',headers:{origin:'https://peer.example','content-type':'application/json','x-sea-verified-uid':'fakeuid'},body:'{"name":"test"}'}),proofEnv);
assert.equal(guarded.status,401);
console.log('PASS: room HTTP, origin/header guard, token, malformed/oversize, rate guard, torus, shoreline sweep, 75 safe crates, atomic race/idempotent retry and 4 advancing deterministic shared bots; scores',single[0].map(q=>q[2]));
