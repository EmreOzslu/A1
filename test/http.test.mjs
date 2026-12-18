import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const origin=process.env.SEA_TEST_ORIGIN||'http://127.0.0.1:8874';
const child=process.env.SEA_TEST_ORIGIN?null:spawn(process.execPath,['local.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'8874'},stdio:'pipe'});
await (child?new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',()=>reject(Error('test server exited')));child.stdout.once('data',resolve);}):Promise.resolve());
try{
 const html=await fetch(origin).then(r=>{assert.equal(r.status,200);return r.text();});
 assert.match(html,/Ortak Deniz/);
 async function say(route,value,token){const r=await fetch(origin+'/api/sea/'+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(value)});assert.ok(r.ok,`${route} ${r.status}`);return r.json();}
 const a=await say('join',{name:'İskele'}),b=await say('join',{name:'Sancak'});
 assert.notDeepEqual([a.you.x,a.you.z],[b.you.x,b.you.z]);
 assert.equal(a.bots.length,4);assert.equal(b.players.find(p=>p.id===a.id).name,'İskele');
 for (const snapshot of [a,b]) {assert.equal(snapshot.crates.length,75);assert.equal(new Set(snapshot.crates.map(c=>c.id)).size,75);}
 assert.ok(b.revision>=a.revision);
 await new Promise(r=>setTimeout(r,345));
 const s=await say('sync',{seq:1,x:a.you.x+.38,z:a.you.z,yaw:a.you.yaw,speed:1},a.token);
 assert.equal(s.players.find(p=>p.id===b.id).name,'Sancak');assert.ok(s.you.x>a.you.x);
 const t=await say('sync',{seq:1,x:b.you.x,z:b.you.z,yaw:b.you.yaw,speed:0},b.token);
 assert.equal(t.players.find(p=>p.id===a.id).x,s.you.x);
 await Promise.all([say('leave',{},a.token),say('leave',{},b.token)]);
 console.log('PASS: served HTML and two real HTTP clients in one room, separate spawns, mirrored movement, same crates and four bots.');
}finally{child?.kill();}
