import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import worker,{SeaRoom} from './worker.mjs';
const room=new SeaRoom({},{}),html=await readFile(new URL('./public/index.html',import.meta.url));
const port=Number(process.env.PORT)||8787;
const env={SEA_ROOM:{idFromName:n=>n,get:()=>room},ASSETS:{fetch:req=>new URL(req.url).pathname==='/'?new Response(html,{headers:{'content-type':'text/html; charset=utf-8'}}):new Response('Not found',{status:404})}};
createServer(async (req,res)=>{
 try{
  const url=new URL(req.url,'http://'+req.headers.host);
  const init={method:req.method,headers:req.headers};
  if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half';}
  const result=await worker.fetch(new Request(url,init),env);
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch{res.writeHead(500);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
