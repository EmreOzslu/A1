// Same-origin HTTP multiplayer for A Keelful of Weather; no runtime dependencies.
// Cloudflare: Worker binding SEA_ROOM -> exported SeaRoom (one SQLite DO).
// This is server-bounded physical input, not deterministic simulation of the client wind;
// cargo/score, spawn, token, wrapping and obstacle acceptance are server-owned.
export const HALF=273*1.3, SPAN=HALF*2;
export const CRATE_COUNT=75, CAPACITY=16, TTL=45000;
const TAU=Math.PI*2, MAX_BYTES=2048, PATH='/api/sea/';
const OBSTACLES=Object.freeze([[16,-18,9.15],[-13,10,6.65],[26,17,5.75],
 [-63,-48,8.65],[94,32,7.05],[33,142,5.75],[159,-104,5.65],[-137,69,7.45],
 [-201,-132,8.55],[-74,227,6.95],[-22,-235,8.35],[210,159,6.35],[203,-222,6.15]]);
const PORTS=Object.freeze([[2,.5],[7,1],[-4,0],[-2,-6],[12,5],[11,-4],[6,8],[1,11],
 [-8,-6],[-13,-4],[-9,4],[-5,10],[13,11],[3,-9],[17,-2],[2,17],[20,5],[5,16],[7,-11]]);
const BOT_NAMES=['Koray · Martı','Ada · Kırlangıç','Bora · Sığlık','İdil · Akıntı'];
const BOT_PORTS=[[-16,-11],[12,23],[-30,5],[25,-8]];
const clamp=(a,b,c)=>Math.min(c,Math.max(b,a));
export function wrap(n){return n>=-HALF&&n<HALF?n:n-SPAN*Math.floor((n+HALF)/SPAN);}
export function delta(a,b){return wrap(a-b);}
const dist=(a,b)=>Math.hypot(delta(a.x,b.x),delta(a.z,b.z));
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const rounded=n=>Math.round(n*1000)/1000;
const nowDefault=()=>Date.now();
const uuid=()=>globalThis.crypto.randomUUID();
const stage=p=>clamp(p.score,0,199)/199;
const baseCap=p=>2.268*(1+.86*stage(p)**.68+2.01*stage(p)) *2;
export const safeWater=(x,z,pad=.3)=>OBSTACLES.every(([ox,oz,r])=>Math.hypot(delta(x,ox),delta(z,oz))>=r+pad);
function safePath(x,z,dx,dz,pad=.015){
 // A sweep prevents high-latency movement from tunneling through small islands.
 for(const [ox,oz,r] of OBSTACLES){
   const rx=delta(ox,x),rz=delta(oz,z),ll=dx*dx+dz*dz;
   const t=ll>1e-10?clamp((rx*dx+rz*dz)/ll,0,1):0;
   if(Math.hypot(rx-dx*t,rz-dz*t)<r+pad)return false;
 }
 return true;
}
function normName(input){
 if(typeof input!=='string')return '';
 // No control, bidi override, or HTML delimiters; consumers still use textContent.
 return [...input.normalize('NFKC').replace(/[\p{C}<>]/gu,'').trim().replace(/\s+/g,' ')].slice(0,28).join('');
}
function view(p){return {id:p.id,name:p.name,x:rounded(p.x),z:rounded(p.z),yaw:rounded(p.yaw),
 speed:rounded(p.speed),rank:1+Math.min(199,p.score),score:p.score,sailOn:p.sailOn===true,boost:p.boost===true};}
function randomer(seed){
 let x=seed>>>0||3168593;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
export class SeaState {
 constructor({now=nowDefault,makeId=uuid,seed=273013,identityOnly=false}={}){
  this.now=now;this.makeId=makeId;this.identityOnly=identityOnly;
  this.rand=randomer(seed);
  this.sessions=new Map();this.joinRates=new Map();this.serial=0;this.lastTick=0;this.revision=0;
  this.crates=[];this.bots=BOT_NAMES.map((name,i)=>{
   const [x,z]=BOT_PORTS[i];return{id:'bot-'+(i+1),name,x,z,yaw:i*1.2,speed:0,score:0,sailOn:true,boost:false,goal:null,thought:0,i};
  });
  for(let i=0;i<CRATE_COUNT;i++)this.crates.push(this.newCrate(i<22));
 }
 newCrate(near=false){
  const id='cargo-'+(++this.serial);
  const port=near?[2,.5]:null;
  for(let i=0;i<512;i++){
   const theta=this.rand()*TAU,r=21+49*this.rand();
   const p=port?{x:port[0]+Math.sin(theta)*r,z:port[1]+Math.cos(theta)*r}
    :{x:(this.rand()-.5)*(SPAN-12),z:(this.rand()-.5)*(SPAN-12)};
   if(safeWater(p.x,p.z,2.75)&&this.crates.every(q=>dist(p,q)>5.2))return {id,x:rounded(p.x),z:rounded(p.z),near};
  }
  for(let i=0;i<2916;i++){
   const p={x:-HALF+9+(id.length+i)%54*13,z:-HALF+9+Math.floor(i/54)*13};
   if(safeWater(p.x,p.z,2.8)&&this.crates.every(q=>dist(p,q)>5.3))return {id,x:rounded(p.x),z:rounded(p.z),near};
  }
  throw new Error('No safe cargo slot');
 }
 sweep(t){
  for(const [k,p] of this.sessions)if(t-p.seen>TTL){this.sessions.delete(k);this.revision++;}
  for(const [ip,r] of this.joinRates)if(t-r.t>60000)this.joinRates.delete(ip);
 }
 acceptClaim(p,id){
  if(typeof id!=='string'||!/^cargo-[1-9][0-9]{0,11}$/.test(id))return false;
  const i=this.crates.findIndex(q=>q.id===id);
  if(i<0||dist(p,this.crates[i])>2.55+stage(p)*.98)return false;
  const old=this.crates[i];
  const next=this.newCrate(old.near);
  this.crates[i]=next;p.score=Math.min(1000000,p.score+1);this.revision++;return true;
 }
 advanceBots(t){
  if(!this.sessions.size){this.lastTick=t;return;}
  let elapsed=clamp((t-this.lastTick)/1000,0,.6);
  this.lastTick=Math.max(this.lastTick,t);
  while(elapsed>.00001){
   const step=Math.min(elapsed,.10);elapsed-=step;
   for(const b of this.bots){
    b.thought-=step;
    if(b.thought<=0||!b.goal||!this.crates.includes(b.goal)){
      let best=null,nearest=Infinity;
      for(const q of this.crates){
       const d=dist(b,q)+this.bots.reduce((h,a)=>h+(a.goal===q&&a!==b?8:0),0);
       if(d<nearest){best=q;nearest=d;}
      }
      b.goal=best;b.thought=.53+.11*b.i;
    }
    if(!b.goal)continue;
    if(this.acceptClaim(b,b.goal.id)){b.goal=null;b.thought=0;continue;}
    const dx=delta(b.goal.x,b.x),dz=delta(b.goal.z,b.z);
    const goalYaw=Math.atan2(dx,dz), sign=b.i%2?1:-1;
    const cap=(1.13+b.i*.055)*(1+1.58*stage(b))+.22;
    b.speed+=(cap-b.speed)*(1-Math.exp(-step*1.47));
    let facing=angle(b.yaw+clamp(angle(goalYaw-b.yaw),-step*1.72,step*1.72));
    let chosen=false;
    for(const steer of [0,.62*sign,-.62*sign,1.2*sign,-1.2*sign,1.82*sign,-1.82*sign]){
      const y=angle(facing+steer),vx=Math.sin(y)*b.speed,vz=Math.cos(y)*b.speed;
      if(!safePath(b.x,b.z,vx*Math.max(.91,step),vz*Math.max(.91,step),.15))continue;
      b.x=wrap(b.x+vx*step);b.z=wrap(b.z+vz*step);b.yaw=y;chosen=true;break;
    }
    if(!chosen){b.speed*=.67;b.yaw=angle(b.yaw+step*sign*2.2);}
   }
  }
 }
 snapshot(p,t,claim=false){
  return {id:p.id,seq:p.seq,time:t,you:view(p),
   players:[...this.sessions.values()].filter(q=>q!==p).map(view),
   bots:this.bots.map(view),crates:this.crates.map(({id,x,z})=>({id,x,z})),claimed:claim,revision:this.revision,
   world:{half:HALF,span:SPAN,wrap:true}};
 }
 join(name,ip,sub=''){
  const t=this.now();this.sweep(t);this.advanceBots(t);
  if(this.identityOnly&&!sub)return [401,{error:'identity_required'}];
  if(!name)return [400,{error:'invalid_name'}];
  if(ip){
   const rate=this.joinRates.get(ip);
   if(rate&&rate.n>=9)return [429,{error:'join_rate'}];
   if(rate)rate.n++;else this.joinRates.set(ip,{t,n:1});
  }
  if(sub&&[...this.sessions.values()].some(p=>p.sub===sub))return [409,{error:'identity_in_room'}];
  if(this.sessions.size>=CAPACITY)return [503,{error:'room_full'}];
  const coords=PORTS.find(([x,z])=>safeWater(x,z,1.1)&&[...this.sessions.values(),...this.bots].every(p=>dist({x,z},p)>2.7));
  if(!coords)return [503,{error:'spawn_busy'}];
  const id=this.makeId(),token=this.makeId()+'.'+this.makeId();
  const p={id,name,x:coords[0],z:coords[1],yaw:1.65,speed:0,score:0,seq:0,seen:t,accepted:t,
   claimAt:-Infinity,claimId:null,lastClaim:false,charge:1,sub,sailOn:false,boost:false};
  this.sessions.set(token,p);this.lastTick=Math.max(this.lastTick,t);this.revision++;
  return [201,{...this.snapshot(p,t),token}];
 }
 sync(token,c){
  const t=this.now();this.sweep(t);
  const p=this.sessions.get(token);
  if(!p)return [401,{error:'session_missing'}];
  if(!c||typeof c!=='object'||!Number.isSafeInteger(c.seq)||c.seq<1||c.seq>0x3fffffff||
     ![c.x,c.z,c.yaw,c.speed].every(v=>typeof v==='number'&&Number.isFinite(v))||
     Math.abs(c.x)>3*HALF||Math.abs(c.z)>3*HALF||Math.abs(c.yaw)>16*Math.PI||Math.abs(c.speed)>60||
     (c.claim!==undefined&&(typeof c.claim!=='string'||c.claim.length>20)))return [400,{error:'invalid_snapshot'}];
  if(c.seq<=p.seq)return [200,this.snapshot(p,t,c.seq===p.seq&&c.claim===p.claimId&&p.lastClaim)];
  if(t-p.seen<105)return [429,{error:'sync_rate',seq:p.seq}];
  // Stop accepting movement accumulated while disconnected for a long time.
  const elapsed=clamp((t-p.accepted)/1000,.002,.72), base=baseCap(p);
  const boostSpent=c.boost===true?Math.min(elapsed,p.charge*5):0;
  p.charge=clamp(p.charge-boostSpent/5+(elapsed-boostSpent)/10,0,1);
  const budget=(base+.65)*elapsed+.70*base*boostSpent+.035;
  let dx=delta(c.x,p.x),dz=delta(c.z,p.z),length=Math.hypot(dx,dz);
  if(length>budget){const f=budget/length;dx*=f;dz*=f;}
  if(safePath(p.x,p.z,dx,dz)) {p.x=wrap(p.x+dx);p.z=wrap(p.z+dz);}
  else{
   // Lateral sliding allows recovery along a rocky shoreline.
   if(safePath(p.x,p.z,dx,0))p.x=wrap(p.x+dx);
   if(safePath(p.x,p.z,0,dz))p.z=wrap(p.z+dz);
  }
  p.yaw=angle(c.yaw);p.speed=clamp(c.speed,0,base*(boostSpent>0?1.7:1)+.65);
  p.sailOn=c.sailOn!==false;p.boost=boostSpent>0;
  p.accepted=t;p.seen=t;p.seq=c.seq;
  p.claimId=c.claim??null;
  p.lastClaim=!!(c.claim&&t-p.claimAt>=290&&this.acceptClaim(p,c.claim));
  if(p.lastClaim)p.claimAt=t;
  // Human's authenticated in-range claim is resolved before bots in this tick.
  this.advanceBots(t);
  this.revision++;
  return [200,this.snapshot(p,t,p.lastClaim)];
 }
 leave(token){
  const ok=this.sessions.delete(token);
  if(ok)this.revision++;
  return [200,{ok}];
 }
}
// Bounded request parsing; Content-Length is only a fast path, not the limit.
async function body(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))return [415,null];
 if(Number(req.headers.get('Content-Length'))>MAX_BYTES)return [413,null];
 if(!req.body)return [400,null];
 const reader=req.body.getReader(),dst=new Uint8Array(MAX_BYTES);let at=0;
 try{
  while(true){
   const {value,done}=await reader.read();if(done)break;
   if(at+value.length>MAX_BYTES){await reader.cancel();return [413,null];}
   dst.set(value,at);at+=value.length;
  }
  return [200,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(dst.subarray(0,at)))];
 }catch{return [400,null];}
}
const tokenOf=req=>/^Bearer ([A-Za-z0-9_.-]{20,160})$/.exec(req.headers.get('Authorization')||'')?.[1]||'';
const response=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...extra}});
export class SeaRoom {
 constructor(ctx,env,{state}={}){
  this.state=state??new SeaState({identityOnly:env.REQUIRE_SEA_IDENTITY==='1'});
 }
 async fetch(req){
  const u=new URL(req.url);
  if(req.method!=='POST')return response({error:'method'},405,{allow:'POST'});
  if(u.pathname===PATH+'leave'){
    const token=tokenOf(req);if(!token)return response({error:'session_missing'},401);
    const [status,result]=this.state.leave(token);return response(result,status);
  }
  if(u.pathname!==PATH+'join'&&u.pathname!==PATH+'sync')return response({error:'route'},404);
  const [parse,c]=await body(req);
  if(parse!==200)return response({error:'invalid_json'},parse);
  if(!c||typeof c!=='object'||Array.isArray(c))return response({error:'invalid_body'},400);
  // Auth identity is set only by a trusted parent Worker; the public router drops
  // inbound copies of this header. Default standalone routing accepts anonymous sessions.
  const result=u.pathname===PATH+'join'
    ?this.state.join(normName(c.name),req.headers.get('CF-Connecting-IP')||'unknown',req.headers.get('X-Sea-Verified-Uid')||'')
    :this.state.sync(tokenOf(req),c);
  return response(result[1],result[0]);
 }
}
function allowOrigin(req,env){
 const origin=req.headers.get('Origin');
 const same=new URL(req.url).origin;
 if(!origin||origin==='null')return req.headers.get('Sec-Fetch-Site')==='same-origin'?same:null;
 const list=(env.APP_ORIGINS||'').split(',').map(v=>v.trim()).filter(Boolean);
 return origin===same||list.includes(origin)?origin:null;
}
const directHeaders={'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'same-origin','x-content-type-options':'nosniff','content-security-policy':"frame-ancestors 'none'; form-action 'self'"};
function directForm(note='',status=200){
 const h=`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ortak Deniz • Doğrudan katıl</title><style>*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 75% 10%,#345c66,#0c2332 68%);min-height:100svh;display:grid;place-items:center;padding:20px;color:#f4e4c7;font:17px/1.45 system-ui}main{width:min(100%,22rem);padding:26px;border:1px solid #d1b17aaa;border-radius:4px 22px;background:#112c39db}h1{font:2.2em Georgia;margin:0 0 7px}p{margin:0 0 16px}label{display:block}input,button{display:block;width:100%;font:inherit;padding:11px;border:1px solid #c0a275;border-radius:4px;margin:7px 0 12px}input{background:#0f2431;color:white}button{background:#edd2a4;color:#102632;cursor:pointer}a{color:#efd4a3}</style></head><body><main><h1>Ortak Deniz</h1><p>İkiniz de bu sayfadan katılın.</p>${note?'<p role="status">'+note+'</p>':''}<form method="post" action="/oyna"><label for="who">Kaptan adı</label><input id="who" name="name" maxlength="28" placeholder="Kaptan" autocomplete="off"><button>Denize açıl</button></form><a href="/">Ana menü</a></main></body></html>`;
 return new Response(h,{status,headers:directHeaders});
}
async function directJoin(req,env,u){
 if(req.method==="GET")return directForm();
 if(req.method!=="POST")return directForm("Bu işlem desteklenmiyor.",405);
 const origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site');
 if(origin!==u.origin&&!((!origin||origin==="null")&&site==="same-origin"))return directForm("Oyun linkini Safari’de doğrudan açıp tekrar dene.",403);
 if(!env.SEA_ROOM||!env.ASSETS)return directForm("Oda şu anda hazır değil.",503);
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get("Content-Type")||"")||Number(req.headers.get("Content-Length"))>2048)return directForm("Kaptan adı okunamadı.",400);
 const rd=req.body?.getReader();if(!rd)return directForm("Kaptan adı okunamadı.",400);
 const chunks=[];let size=0;
 try{while(true){const x=await rd.read();if(x.done)break;size+=x.value.length;if(size>2048){await rd.cancel();return directForm("Kaptan adı çok uzun.",413);}chunks.push(x.value);}}catch{return directForm("Kaptan adı okunamadı.",400);}
 const text=new TextDecoder().decode(Uint8Array.from(chunks.flatMap(a=>Array.from(a))));
 const name=normName(new URLSearchParams(text).get("name")||"Kaptan")||"Kaptan";
 const asset=await env.ASSETS.fetch(new Request(new URL("/",u.origin)));
 if(!asset.ok)return directForm("Oyun dosyası açılmadı.",503);
 const original=await asset.text();
 if(!original.includes("kwDirectStart"))return directForm("Oyun sürümü hazırlanıyor, tekrar dene.",503);
 const room=env.SEA_ROOM.get(env.SEA_ROOM.idFromName('keelful-main-v1'));
 const hdr={'content-type':'application/json'};
 const ip=req.headers.get("CF-Connecting-IP");if(ip)hdr["CF-Connecting-IP"]=ip;
 const res=await room.fetch(new Request(new URL(PATH+"join",u.origin),{method:"POST",headers:hdr,body:JSON.stringify({name})}));
 const data=await res.json().catch(()=>null);
 if(!res.ok||!data?.token)return directForm(res.status===429?"Bir dakika bekleyip tekrar dene.":res.status===503?"Oda dolu ya da henüz hazır değil.":"Odaya katılınamadı. Sunucu kodu: "+res.status,res.status);
 const safe=JSON.stringify(data).replaceAll("<","\\u003c");
 const body=original.replace("</head>",'<script type="application/json" id="kw-direct-start">'+safe+'</script></head>');
 return new Response(body,{headers:directHeaders});
}
export default {async fetch(req,env){
 const u=new URL(req.url);
 if(u.pathname==="/oyna")return directJoin(req,env,u);
 if(![PATH+'join',PATH+'sync',PATH+'leave'].includes(u.pathname)){
  return env.ASSETS?env.ASSETS.fetch(req):response({error:'route'},404);
 }
 const origin=allowOrigin(req,env);
 if(!origin)return response({error:'origin_not_allowed'},403);
 const cors={'access-control-allow-origin':origin,'vary':'Origin','access-control-allow-methods':'POST, OPTIONS',
             'access-control-allow-headers':'Authorization, Content-Type'};
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'access-control-max-age':'600'}});
 if(req.method!=='POST')return response({error:'method'},405,{...cors,allow:'POST, OPTIONS'});
 if(!env.SEA_ROOM)return response({error:'room_unbound'},503,cors);
 const headers=new Headers(req.headers);headers.delete('X-Sea-Verified-Uid');
 // The same Room ID is used for all requests; never accept a room identifier from clients.
 const room=env.SEA_ROOM.get(env.SEA_ROOM.idFromName('keelful-main-v1'));
 const res=await room.fetch(new Request(req,{headers}));
 const outHeaders=new Headers(res.headers);for(const [key,value] of Object.entries(cors))outHeaders.set(key,value);
 return new Response(res.body,{status:res.status,headers:outHeaders});
}};
