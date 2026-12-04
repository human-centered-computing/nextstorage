import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync,sign } from 'node:crypto';
import { Store } from '../service/store.mjs';
import { sha256,S3 } from '../service/s3.mjs';
import { authenticator } from '../service/auth.mjs';
import { server } from '../service/server.mjs';
const bytes=Buffer.from('%PDF-1.4\nsynthetic-only\n%%EOF\n');
const user={tenant:'tenant-a',module:'nextvote',clientId:'nextvote-a'};
const other={...user,tenant:'tenant-b'};
const input={resource:'survey-1',revision:'r1',purpose:'reference_material',actor:'synthetic-user',requestKey:'req-1',mediaType:'application/pdf',size:bytes.length,sha256:sha256(bytes)};
function setup(t,scan=async()=> 'clean'){
  const dir=mkdtempSync(join(tmpdir(),'nextstorage-test-'));
  const map=new Map();let down=false;
  const provider={put:async(k,b)=>{if(down)throw Error();map.set(k,Buffer.from(b));},get:async(k)=>{if(down)throw Error();return map.get(k);}};
  const providers=new Map([[user.tenant,provider],[other.tenant,provider]]);
  let now=1000000;
  let store=new Store(join(dir,'db.sqlite'),providers,scan,()=>now);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return {get store(){return store;},down:v=>down=v,advance:v=>now+=v,map,restart(){store.close();store=new Store(join(dir,'db.sqlite'),providers,scan,()=>now);}};
}
test('intent, idempotency, private reference, immutable version, restart and verified delivery',async t=>{
  const s=setup(t),ref=s.store.create(user,input),scope={...input,version:ref.version};
  assert.equal(s.store.create(user,input).objectId,ref.objectId);
  assert.throws(()=>s.store.create(user,{...input,resource:'other'}),{status:409});
  assert.equal(ref.key,undefined);
  assert.equal((await s.store.upload(user,ref.objectId,scope,bytes,input.mediaType)).state,'ready');
  s.restart();
  assert.deepEqual((await s.store.download(user,ref.objectId,scope)).bytes,bytes);
  assert.equal((await s.store.upload(user,ref.objectId,scope,bytes,input.mediaType)).state,'ready');
  s.map.set([...s.map.keys()][0],Buffer.from('tampered'));
  await assert.rejects(s.store.download(user,ref.objectId,scope),{status:503});
});
test('wrong institution, client, object scope, actor, version, size, type and expiry denied',async t=>{
  const s=setup(t),ref=s.store.create(user,input),scope={...input,version:ref.version};
  for(const u of [other,{...user,clientId:'untrusted'}])assert.throws(()=>s.store.status(u,ref.objectId,scope),{status:404});
  for(const bad of [{resource:'other'},{revision:'r2'},{purpose:'response_attachment'},{version:'wrong'}])assert.throws(()=>s.store.status(user,ref.objectId,{...scope,...bad}),{status:404});
  assert.throws(()=>s.store.create(user,{...input,mediaType:'application/exe'}),{status:400});
  assert.throws(()=>s.store.create(user,{...input,size:11*1024*1024}),{status:400});
  await assert.rejects(s.store.upload(user,ref.objectId,{...scope,actor:'other'},bytes,input.mediaType),{status:404});
  await assert.rejects(s.store.upload(user,ref.objectId,scope,Buffer.from('incorrect'),input.mediaType),{status:422});
  await assert.rejects(s.store.upload(user,ref.objectId,scope,bytes,'image/png'),{status:415});
  await assert.rejects(s.store.download(user,ref.objectId,scope),{status:409});
  s.advance(600001);
  await assert.rejects(s.store.upload(user,ref.objectId,scope,bytes,input.mediaType),{status:410});
});
test('scanner unavailable and infection stay unservable; identical retry succeeds when scanner returns',async t=>{
  let verdict='unavailable';const s=setup(t,async()=>verdict),ref=s.store.create(user,input),scope={...input,version:ref.version};
  await assert.rejects(s.store.upload(user,ref.objectId,scope,bytes,input.mediaType),{status:503});
  assert.equal(s.store.status(user,ref.objectId,scope).state,'quarantined');
  await assert.rejects(s.store.download(user,ref.objectId,scope),{status:409});
  verdict='clean';assert.equal((await s.store.upload(user,ref.objectId,scope,bytes,input.mediaType)).state,'ready');
  const bad=s.store.create(user,{...input,requestKey:'second'});verdict='infected';
  await assert.rejects(s.store.upload(user,bad.objectId,{...scope,version:bad.version},bytes,input.mediaType),{status:422});
  assert.equal(s.store.status(user,bad.objectId,{...scope,version:bad.version}).state,'rejected');
});
test('provider outage reports failed, permits retry, tenant-safe metrics do not claim health',async t=>{
  const s=setup(t),ref=s.store.create(user,input),scope={...input,version:ref.version};s.down(true);
  await assert.rejects(s.store.upload(user,ref.objectId,scope,bytes,input.mediaType),{status:503});
  assert.equal(s.store.status(user,ref.objectId,scope).state,'failed');
  s.down(false);await s.store.upload(user,ref.objectId,scope,bytes,input.mediaType);
  assert.equal(s.store.metrics(user).counts.ready,1);assert.deepEqual(s.store.metrics(other).counts,{});
  assert.equal(s.store.metrics(user).backup,'unknown');
});
test('real RS256 identity verification rejects browser, tenant and expiry changes',async()=>{
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const jwk={...publicKey.export({format:'jwk'}),kid:'test',use:'sig'};
  const auth=authenticator({issuer:'https://issuer.test',audience:'nextstorage',jwksUrl:'https://issuer.test/jwks',sources:[{tenant:user.tenant,module:user.module,clientId:user.clientId,subject:'service-sub'}],fetcher:async()=>new Response(JSON.stringify({keys:[jwk]}))});
  const base={iss:'https://issuer.test',aud:'nextstorage',sub:'service-sub',azp:user.clientId,tenant_id:user.tenant,exp:Date.now()/1000+60,realm_access:{roles:['nextstorage.produce']}};
  const token=(data)=>{const head=Buffer.from(JSON.stringify({alg:'RS256',kid:'test'})).toString('base64url'),body=Buffer.from(JSON.stringify(data)).toString('base64url');return head+'.'+body+'.'+sign('RSA-SHA256',Buffer.from(head+'.'+body),privateKey).toString('base64url');};
  const invoke=claims=>auth({headers:{authorization:'Bearer '+token(claims)}});
  assert.deepEqual(await invoke(base),user);
  for(const bad of [{sub:'browser-user'},{tenant_id:'tenant-b'},{realm_access:{roles:[]}}])await assert.rejects(invoke({...base,...bad}),{status:403});
  for(const bad of [{exp:1},{aud:'other'},{iss:'https://wrong.test'}])await assert.rejects(invoke({...base,...bad}),{status:401});
});
test('S3 adapter signs exact content, no credential in URL, rejects redirect',async()=>{
  let observed;
  const c=new S3({endpoint:'http://127.0.0.1:8333',bucket:'pilot-a',accessKey:'synthetic',secretKey:'synthetic-secret',fetcher:async(url,opts)=>{observed={url,opts};return new Response(null,{status:200});}});
  await c.put('uuid/version',bytes);
  assert.equal(observed.url.pathname,'/pilot-a/uuid/version');assert.equal(observed.url.username,'');
  assert.equal(observed.opts.headers['x-amz-content-sha256'],sha256(bytes));
  assert.match(observed.opts.headers.authorization,/^AWS4-HMAC-SHA256 Credential=synthetic\//);assert.equal(observed.opts.redirect,'error');
});
test('HTTP intent, upload, download and anonymous denial',async t=>{
  const s=setup(t),app=server(s.store,async req=>{if(req.headers.authorization!=='Bearer synthetic')throw Object.assign(new Error(),{status:401});return user;});
  await new Promise((r,j)=>{app.once('error',j);app.listen(0,'127.0.0.1',r);});t.after(()=>new Promise(r=>app.close(r)));
  const base='http://127.0.0.1:'+app.address().port+'/api/nextstorage';
  const headers={authorization:'Bearer synthetic','content-type':'application/json'};
  const intent=await fetch(base+'/intents',{method:'POST',headers,body:JSON.stringify(input)});
  assert.equal(intent.status,201);const ref=await intent.json();const route=base+'/objects/'+ref.objectId;
  const scope={...input,version:ref.version};
  const put=await fetch(route+'/content',{method:'PUT',headers:{...headers,'content-type':input.mediaType,'x-nextstorage-scope':Buffer.from(JSON.stringify(scope)).toString('base64url')},body:bytes});
  assert.equal(put.status,200);assert.equal((await put.json()).state,'ready');
  const get=await fetch(route+'/download',{method:'POST',headers,body:JSON.stringify(scope)});
  assert.equal(get.status,200);assert.equal(get.headers.get('content-disposition'),'attachment');assert.deepEqual(Buffer.from(await get.arrayBuffer()),bytes);
  assert.notEqual((await fetch(route+'/download',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(scope)})).status,200);
});
test('unknown JWT kids cannot amplify NextID fetches and concurrent refresh is shared',async()=>{
  let fetches=0;
  const auth=authenticator({issuer:'https://issuer.test',audience:'nextstorage',jwksUrl:'https://issuer.test/jwks',sources:[{tenant:user.tenant,module:user.module,clientId:user.clientId,subject:'service-sub'}],fetcher:async()=>{fetches++;await new Promise(r=>setTimeout(r,15));return new Response(JSON.stringify({keys:[]}));}});
  const token=i=>Buffer.from(JSON.stringify({alg:'RS256',kid:'bogus-'+i})).toString('base64url')+'.e30.invalid';
  const request=i=>auth({headers:{authorization:'Bearer '+token(i)}});
  await Promise.all(Array.from({length:12},(_,i)=>assert.rejects(request(i),{status:401})));
  for(let i=0;i<10;i++)await assert.rejects(request(i+12),{status:401});
  assert.equal(fetches,1);
});
test('slow download clients retain all four transfer slots until connections close',async t=>{
  const {createConnection}=await import('node:net');
  let started=0;
  const app=server({download:async()=>{started++;return {bytes:Buffer.alloc(10*1024*1024),type:'application/pdf'};}},async()=>user);
  await new Promise(r=>app.listen(0,'127.0.0.1',r));
  const port=app.address().port, path='/api/nextstorage/objects/00000000-0000-0000-0000-000000000000/download';
  const clients=[];
  t.after(async()=>{for(const c of clients)c.destroy();await new Promise(r=>app.close(r));});
  for(let i=0;i<4;i++){
    const c=createConnection({host:'127.0.0.1',port});clients.push(c);c.on('error',()=>{});
    await new Promise(r=>c.once('connect',r));c.write('POST '+path+' HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{}');
    c.pause();
  }
  for(let i=0;i<100&&started<4;i++)await new Promise(r=>setTimeout(r,10));
  assert.equal(started,4);
  const refused=await fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.equal(refused.status,429);
  for(const c of clients)c.destroy();
});
test('personal workspace scopes files to signed actor and tenant; monitor is aggregate only',async t=>{
  const s=setup(t);
  const p={tenant:'tenant-a',module:'nextstorage',clientId:'personal:alice',actor:'alice',roles:['nextstorage.view','nextstorage.create']};
  const e={...p,clientId:'personal:bob',actor:'bob'};
  const scope={resource:'personal',revision:'1',purpose:'personal_file',actor:'alice'};
  const ref=s.store.create(p,{...input,...scope,name:'example.pdf'});
  await s.store.upload(p,ref.objectId,{...scope,version:ref.version},bytes,input.mediaType);
  assert.equal(s.store.personalList(p).items[0].name,'example.pdf');
  assert.deepEqual(s.store.personalList(e).items,[]);
  assert.throws(()=>s.store.status(e,ref.objectId,{...scope,actor:'bob',version:ref.version}),{status:404});
  assert.throws(()=>s.store.monitor(p),{status:403});
  const summary=s.store.monitor({...p,roles:['nextmonitor.view']});
  assert.deepEqual(summary.counts,{ready:1});assert.equal(summary.capacity,'unknown');assert(!JSON.stringify(summary).includes('alice'));
  assert.throws(()=>s.store.create(user,{...input,...scope}),{status:403});
});
test('personal HTTP derives scope server-side and enforces read/create roles',async t=>{
  const s=setup(t),p={tenant:'tenant-a',module:'nextstorage',clientId:'personal:alice',actor:'alice',roles:['nextstorage.view','nextstorage.create']};
  const app=server(s.store,async req=>req.headers.authorization==='Bearer ro'?{...p,roles:['nextstorage.view']}:p);
  await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.close(r)));
  const base='http://127.0.0.1:'+app.address().port+'/api/nextstorage/personal';
  const headers={authorization:'Bearer user','content-type':'application/json'};
  const data={...input,name:'personal.pdf',actor:'evil',resource:'fake',purpose:'response_attachment'};
  assert.equal((await fetch(base+'/intents',{method:'POST',headers:{...headers,authorization:'Bearer ro'},body:JSON.stringify(data)})).status,403);
  const intent=await fetch(base+'/intents',{method:'POST',headers,body:JSON.stringify(data)});
  assert.equal(intent.status,201);const ref=await intent.json();assert.equal(ref.resource,'personal');
  const upload=await fetch(base+'/objects/'+ref.objectId+'/content',{method:'PUT',headers:{...headers,'content-type':input.mediaType,'x-nextstorage-version':ref.version},body:bytes});
  assert.equal(upload.status,200);
  const list=await (await fetch(base+'/files',{headers})).json();assert.equal(list.items.length,1);
  const download=await fetch(base+'/objects/'+ref.objectId+'/download',{method:'POST',headers,body:JSON.stringify({version:ref.version,actor:'evil'})});
  assert.equal(download.status,200);assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
});
