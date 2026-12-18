const fs=require('node:fs'),assert=require('node:assert/strict');
const input=fs.readFileSync(process.argv[2]||'public/index.html','utf8');
const src=input.startsWith('<!doctype')?[...input.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)][2][1]:input;
const start=src.indexOf('(()=>{var Jv=Object.defineProperty');
const stop=src.indexOf('var Pt=s=>document.querySelector(s)',start);
assert(start>0&&stop>start);
const ns=Function('kwStill','KW_REFERENCE_SEA','KW_DAWN_PREVIEW','KW_BORA_PREVIEW','kwMapHalf','return '+src.slice(start,stop)+';return {rn,Vh,kf,q0,zf,kwMakeCrew,kwCrewUpdate,kwCrewCount,kwCrewPlan,Er,Nn};})();')(false,true,false,false,273);
const {rn,Vh,kf,q0,zf,kwMakeCrew,kwCrewUpdate,kwCrewCount,kwCrewPlan,Er,Nn}=ns;
const targets=[[1,1],[9,1],[10,2],[15,3],[20,4],[49,4],[50,5],[95,6],[145,7],[199,7],[200,8]];
for(const [r,n] of targets)assert.equal(kwCrewCount(r),n);
for(let i=1;i<=200;i++){
 const p=Vh(i),slots=kwCrewPlan(p);
 assert.equal(slots.length,kwCrewCount(i));
 for(const q of slots)assert(Number.isFinite(q.x+q.y+q.z+q.size)&&Math.abs(q.x)<=Er(p,q.z)&&Math.abs(q.z)<p.length*.5);
 if(i%8&&![1,10,20,50,95,145,200].includes(i))continue;
 const full=kf(rn,p), st=full.userData.vesselMotion.crew;
 assert(st.mesh.isInstancedMesh&&st.mesh.count===slots.length&&!st.mesh.castShadow);
 assert(st.mesh.boundingSphere.radius<24,st.mesh.boundingSphere.radius);
 const a=Array.from(st.mesh.instanceMatrix.array), v=st.mesh.instanceMatrix.version;
 zf(full,{t:.01,speed:1,wind:.2});
 assert.equal(st.mesh.instanceMatrix.version,v);
 zf(full,{t:1,speed:1,wind:.2});
 assert.notDeepEqual(Array.from(st.mesh.instanceMatrix.array),a);
 kwCrewUpdate(st,0,true,true);
 const fixed=Array.from(st.mesh.instanceMatrix.array);
 kwCrewUpdate(st,4,true,false);
 assert.deepStrictEqual(Array.from(st.mesh.instanceMatrix.array),fixed);
 let dispose=false;st.mesh.addEventListener('dispose',()=>{dispose=true;});q0(full);assert(dispose);
}
// Invoke the game's real Canvas vessel painter with instrumented drawing.
// Detect crew hat/head calls using original skin fill, once per visible person.
const S=src.indexOf(',M=(source=_)=>{let F=source.vessel'),E=src.indexOf(',N=(F,B,O,w)=>',S);
const m=Function('_,y,v,p,g,x,t,f,E,T,P,k0,Nn,Er,kwStill,kwCrewPlan,kwCrewCanvasPalette,kwCrewInk','let '+src.slice(S+1,E)+';return M;');
const cam=(x,y,z)=>[(x-z*.67)*8,(x*.37+z*.56-y)*8];
for(let i=1;i<=200;i++)for(const isHero of [false,true]){
 let heads=0;
 const fields={x:0,z:0,heave:.3,pitch:.018,roll:-.04,yaw:1,speed:2,steamOn:true,sailOn:true,vessel:Vh(i),sim:21,wind:.68};
 const t={beginPath(){},lineTo(){},moveTo(){},stroke(){}};
 const pal=new Array(8).fill('#d0ae83'),ink=new Array(8).fill('#56534f');
 const run=m(isHero?fields:{...fields},cam,8,()=>{},(_,__,a,b,color)=>{if(color==='#e9bf98')heads++;},()=>{},t,x=>x,.7,.5,{keyX:.2,keyZ:.78},(x,y,t)=>x,Nn,Er,false,kwCrewPlan,pal,ink);
 run(fields);assert.equal(heads,kwCrewCount(i),[i,isHero]);
}
console.log('PASS 200 historical/modern deck layouts, actual Three instance meshes/pose/disposal, 400 Canvas player/rival crew counts');
