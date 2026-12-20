import { createServer } from 'node:http';
import { readFileSync,mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Fault,requireThat as check } from './fault.mjs';
import { Store,MAX } from './store.mjs';
import { authenticator } from './auth.mjs';
import { S3 } from './s3.mjs';
import { clamScanner } from './scanner.mjs';
const prefix='/api/nextstorage';
async function read(req,limit){
  const stated=req.headers['content-length'];
  if(stated!==undefined)check(/^\d+$/.test(stated)&&Number(stated)<=limit,413,'request_too_large');
  const chunks=[];let n=0;
  for await(const chunk of req){n+=chunk.length;check(n<=limit,413,'request_too_large');chunks.push(chunk);}
  return Buffer.concat(chunks,n);
}
async function json(req){
  check(req.headers['content-type']?.split(';')[0]==='application/json',415,'json_required');
  const raw=await read(req,16384);
  try{const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;}catch{throw new Fault(400,'invalid_json');}
}
function uploadScope(req){
  try{
    const encoded=req.headers['x-nextstorage-scope'];
    if(typeof encoded!=='string'||encoded.length>2048||!/^[A-Za-z0-9_-]+$/.test(encoded))throw Error();
    return JSON.parse(Buffer.from(encoded,'base64url'));
  }catch{throw new Fault(400,'invalid_scope');}
}
export function server(store,authenticate){
  let inFlight=0;
  const app=createServer(async(req,res)=>{
    const common={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
    const send=(status,data)=>{res.writeHead(status,{...common,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
    try{
      const url=new URL(req.url,'http://localhost'),path=url.pathname;
      if(req.method==='GET'&&path===prefix+'/health')return send(200,{service:'nextstorage',status:'alive'});
      const user=await authenticate(req);
      const personal=user.module==='nextstorage';
      if(personal&&req.method==='GET'&&path===prefix+'/personal/search'){
        const scope=url.searchParams.get('scope'),offset=url.searchParams.get('offset')??'0';
        check([...url.searchParams.keys()].every(k=>k==='q'||k==='scope'||k==='offset')&&url.searchParams.getAll('q').length<=1
          &&url.searchParams.getAll('scope').length<=1&&url.searchParams.getAll('offset').length<=1
          &&/^(0|[1-9]\d{0,6})$/.test(offset)&&(scope===null||scope==='signature'),400,'invalid_query');
        return send(200,store.personalSearch(user,url.searchParams.get('q')??'',scope==='signature',Number(offset)));
      }
      check(!url.search,400,'query_not_supported');
      if(personal&&req.method==='GET'&&path===prefix+'/monitor')return send(200,store.monitor(user));
      if(personal&&req.method==='GET'&&path===prefix+'/personal/files')return send(200,store.personalList(user));
      const personalScope=(version)=>({resource:'personal',revision:'1',purpose:'personal_file',actor:user.actor,version});
      if(personal&&req.method==='POST'&&path===prefix+'/personal/intents'){
        check(user.roles.includes('nextstorage.view')&&user.roles.includes('nextstorage.create'),403,'permission_denied');
        return send(201,store.create(user,{...await json(req),...personalScope(undefined)}));
      }
      if(!personal&&req.method==='POST'&&path===prefix+'/intents')return send(201,store.create(user,await json(req)));
      if(!personal&&req.method==='GET'&&path===prefix+'/metrics')return send(200,store.metrics(user));
      const match=new RegExp('^'+prefix+(personal?'/personal':'')+'/objects/([a-f0-9-]{36})/(content|status|download|trash|restore|link-approval|linked-download)$').exec(path);
      check(match,404,'endpoint_not_found');
      const [,id,action]=match;
      if(personal)check(user.roles.includes('nextstorage.view'),403,'permission_denied');
      if(req.method==='PUT'&&action==='content'){
        check(inFlight<4,429,'busy');inFlight++;
        try{
          if(personal)check(user.roles.includes('nextstorage.create'),403,'permission_denied');
          const input=personal?personalScope(req.headers['x-nextstorage-version']):uploadScope(req);
          const row=store.scoped(user,id,input);
          check(row.actor===input.actor,404,'object_not_found');
          return send(200,await store.upload(user,id,input,await read(req,Math.min(MAX,row.size)),req.headers['content-type']));
        }finally{inFlight--;}
      }
      if(personal&&req.method==='POST'&&(action==='trash'||action==='restore')){
        check(user.roles.includes('nextstorage.create'),403,'permission_denied');
        return send(200,store.changePersonalState(user,id,personalScope((await json(req)).version),action));
      }
      if(!personal&&user.module==='nextapproval'&&req.method==='POST'&&action==='link-approval'){
        const source=await authenticate({headers:{authorization:req.headers['x-nextstorage-user-authorization']}});
        return send(201,store.linkApproval(user,source,id,await json(req)));
      }
      if(req.method==='POST'&&action==='status')return send(200,store.status(user,id,personal?personalScope((await json(req)).version):await json(req)));
      if(req.method==='POST'&&(action==='download'||(!personal&&user.module==='nextapproval'&&action==='linked-download'))){
        check(inFlight<4,429,'busy');inFlight++;
        try{
          const input=await json(req);
          const {bytes,type}=action==='linked-download'?await store.downloadLinkedApproval(user,id,input):await store.download(user,id,personal?personalScope(input.version):input);
          if(res.destroyed)return;
          res.writeHead(200,{...common,'Content-Type':type,'Content-Disposition':'attachment','Content-Length':bytes.length,'Content-Security-Policy':"default-src 'none'; sandbox"});
          // Keep the transfer slot held until the queued bytes finish or the peer closes.
          await new Promise(resolve=>{
            const finish=()=>{res.removeListener('finish',finish);res.removeListener('close',finish);resolve();};
            res.once('finish',finish);res.once('close',finish);res.end(bytes);
          });
          return;
        }finally{inFlight--;}
      }
      throw new Fault(404,'endpoint_not_found');
    }catch(e){if(!res.headersSent)send(e instanceof Fault?e.status:503,{code:e instanceof Fault?e.code:'service_unavailable'});else res.destroy();}
  });
  app.requestTimeout=30000;app.headersTimeout=10000;return app;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077);
  const config=JSON.parse(readFileSync(process.env.NEXTSTORAGE_CONFIG_FILE??'/config/storage.json','utf8'));
  const providers=new Map(),buckets=new Set();
  for(const tenant of config.tenants){
    if(typeof tenant.id!=='string'||!tenant.id||providers.has(tenant.id)||buckets.has(tenant.bucket))throw Error('Duplicate or invalid institution mapping');
    buckets.add(tenant.bucket);
    providers.set(tenant.id,new S3({...tenant,accessKey:process.env[tenant.accessKeyEnv],secretKey:process.env[tenant.secretKeyEnv]}));
  }
  for(const source of config.sources){
    if(!source.subject||!source.clientId||!['nextvote','nextapproval'].includes(source.module)||!providers.has(source.tenant))throw Error('Invalid source binding');
  }
  if(new Set(config.sources.map(s=>JSON.stringify([s.tenant,s.subject,s.clientId]))).size!==config.sources.length)throw Error('Duplicate source binding');
  const file=process.env.NEXTSTORAGE_DATABASE??'/data/storage.sqlite';
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  const auth=authenticator({issuer:process.env.NEXTSTORAGE_ISSUER,audience:process.env.NEXTSTORAGE_AUDIENCE,jwksUrl:process.env.NEXTSTORAGE_JWKS_URL,sources:config.sources,browserClients:config.browserClients??[],tenants:[...providers.keys()]});
  const store=new Store(file,providers,clamScanner({host:process.env.NEXTSTORAGE_CLAMD_HOST,port:Number(process.env.NEXTSTORAGE_CLAMD_PORT??3310)}));
  server(store,auth).listen(Number(process.env.PORT??8099),'0.0.0.0');
}
