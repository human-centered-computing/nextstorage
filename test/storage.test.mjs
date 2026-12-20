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

test('NextStorage can run in browser-only mode with no producer modules', async () => {
  const config={issuer:'https://issuer.test',audience:'nextstorage',jwksUrl:'https://issuer.test/jwks',sources:[],browserClients:['nextlife-web'],tenants:['tenant-a']};
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const auth=authenticator({...config,fetcher:async()=>new Response(JSON.stringify({keys:[{...publicKey.export({format:'jwk'}),kid:'local'}]}))});
  const invoke=(extra={})=>{
    const h=Buffer.from(JSON.stringify({alg:'RS256',kid:'local'})).toString('base64url');
    const p=Buffer.from(JSON.stringify({iss:config.issuer,aud:'nextstorage',azp:'nextlife-web',sub:'local-user',tenant_id:'tenant-a',exp:Date.now()/1000+60,realm_access:{roles:['nextstorage.view']},...extra})).toString('base64url');
    const sig=sign('RSA-SHA256',Buffer.from(h+'.'+p),privateKey).toString('base64url');
    return auth({headers:{authorization:'Bearer '+h+'.'+p+'.'+sig}});
  };
  assert.equal((await invoke()).actor,'local-user');
  await assert.rejects(invoke({azp:'nextvote'}),{status:403});
  await assert.rejects(invoke({tenant_id:'another'}),{status:403});
  await assert.rejects(invoke({realm_access:{roles:['nextstorage.produce','nextstorage.view']}}),{status:403});
  assert.throws(()=>authenticator({...config,browserClients:[]}),/Missing identity configuration/);
});
test('NextApprove stores immutable PDFs without access from a vote or another tenant',async t=>{
  const s=setup(t), app={tenant:'tenant-a',module:'nextapproval',clientId:'nextapproval-local'};
  const original={...input,resource:'request-1',revision:'original',purpose:'approval_original'};
  const ref=s.store.create(app,original),scope={...original,version:ref.version};
  assert.equal((await s.store.upload(app,ref.objectId,scope,bytes,original.mediaType)).state,'ready');
  assert.deepEqual((await s.store.download(app,ref.objectId,scope)).bytes,bytes);
  assert.throws(()=>s.store.status(user,ref.objectId,scope),{status:404});
  assert.throws(()=>s.store.status({...app,tenant:'tenant-b'},ref.objectId,scope),{status:404});
  assert.throws(()=>s.store.create(user,original),{status:403});
  assert.throws(()=>s.store.create(app,{...original,purpose:'personal_file'}),{status:403});
});
test('personal HTTP preview source and reversible trash enforce state, exact version, tenant and owner',async t=>{
  const s=setup(t);
  const alice={tenant:'tenant-a',module:'nextstorage',clientId:'personal:alice',actor:'alice',roles:['nextstorage.view','nextstorage.create']};
  const activeStore=new Proxy({}, {get(_target,key){return s.store[key].bind(s.store);}});
  const app=server(activeStore,async req=>{
    switch(req.headers.authorization){
      case 'Bearer read-only':return {...alice,roles:['nextstorage.view']};
      case 'Bearer other-tenant':return {...alice,tenant:'tenant-b'};
      case 'Bearer bob':return {...alice,clientId:'personal:bob',actor:'bob'};
      case 'Bearer producer':return user;
      default:return alice;
    }
  });
  await new Promise((r,reject)=>app.listen(0,'127.0.0.1',r).once('error',reject));
  t.after(()=>new Promise(r=>app.close(r)));
  const base='http://127.0.0.1:'+app.address().port+'/api/nextstorage/personal';
  const send=(url,method='GET',body,actor='alice',headers={})=>fetch(base+url,{method,body,headers:{authorization:'Bearer '+actor,'content-type':'application/json',...headers}});
  const ref=await (await send('/intents','POST',JSON.stringify({...input,name:'fixture.pdf'}))).json();
  const route='/objects/'+ref.objectId;
  const post=(action,actor,version=ref.version)=>send(route+'/'+action,'POST',JSON.stringify({version}),actor);
  assert.equal((await post('trash')).status,409);
  assert.equal((await send(route+'/content','PUT',bytes,'alice',{'content-type':input.mediaType,'x-nextstorage-version':ref.version})).status,200);
  const preview=await post('download');
  assert.equal(preview.headers.get('content-type'),'application/pdf');
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()),bytes);
  assert.equal((await post('trash','read-only')).status,403);
  assert.equal((await post('trash','bob')).status,404);
  assert.equal((await post('trash','other-tenant')).status,404);
  assert.equal((await post('trash','producer')).status,404);
  assert.equal((await post('trash','alice','wrong-version')).status,404);
  assert.equal((await (await post('trash')).json()).state,'trashed');
  assert.equal((await (await post('trash')).json()).state,'trashed');
  assert.equal((await post('download')).status,409);
  let list=await (await send('/files')).json();
  assert.equal(list.items.length,0);
  assert.equal(list.trash[0].objectId,ref.objectId);
  assert.deepEqual((await (await send('/files','GET',undefined,'bob')).json()).trash,[]);
  assert.equal(s.map.size,1);
  s.restart();
  assert.equal((await post('restore','bob')).status,404);
  assert.equal((await (await post('restore')).json()).state,'ready');
  list=await (await send('/files')).json();
  assert.equal(list.items[0].objectId,ref.objectId);
  assert.equal(list.trash.length,0);
  assert.deepEqual(Buffer.from(await (await post('download')).arrayBuffer()),bytes);
});
test('approval links an owned, scanned PDF by exact version without writing a second object',async t=>{
  const s=setup(t),svc={...user,module:'nextapproval',clientId:'approval-a'};
  const owner={...user,module:'nextstorage',actor:'my-account',clientId:'browser',roles:['nextstorage.view','nextstorage.create','nextapproval.create']};
  const create={...input,resource:'personal',revision:'1',purpose:'personal_file',actor:owner.actor,name:'doc.pdf'};
  const file=s.store.create(owner,create),scope={...create,version:file.version},link={resource:'request-a',version:file.version};
  assert.throws(()=>s.store.linkApproval(svc,owner,file.objectId,link),{status:409});
  await s.store.upload(owner,file.objectId,scope,bytes,input.mediaType);
  assert.throws(()=>s.store.linkApproval(svc,{...owner,actor:'someone-else'},file.objectId,link),{status:404});
  assert.throws(()=>s.store.linkApproval(svc,{...owner,tenant:'tenant-b'},file.objectId,link),{status:403});
  assert.throws(()=>s.store.linkApproval(user,owner,file.objectId,link),{status:403});
  assert.throws(()=>s.store.linkApproval(svc,owner,file.objectId,{...link,version:'wrong'}),{status:404});
  const ref=s.store.linkApproval(svc,owner,file.objectId,link);
  assert.equal(ref.objectId,file.objectId);assert.equal(ref.version,file.version);assert.equal(s.map.size,1);
  s.restart();
  assert.deepEqual((await s.store.downloadLinkedApproval(svc,file.objectId,link)).bytes,bytes);
  await assert.rejects(s.store.downloadLinkedApproval({...svc,clientId:'other'},file.objectId,link),{status:404});
  await assert.rejects(s.store.downloadLinkedApproval(svc,file.objectId,{...link,resource:'request-b'}),{status:404});
  s.store.changePersonalState(owner,file.objectId,scope,'trash');
  assert.throws(()=>s.store.linkApproval(svc,owner,file.objectId,{...link,resource:'request-b'}),{status:409});
  assert.deepEqual((await s.store.downloadLinkedApproval(svc,file.objectId,link)).bytes,bytes);
});
test('private approval link requires both the producer and the signed owner',async t=>{
  const s=setup(t),svc={...user,module:'nextapproval',clientId:'approval-a'};
  const owner={...user,module:'nextstorage',actor:'my-account',clientId:'browser',roles:['nextstorage.view','nextstorage.create','nextapproval.create']};
  const app=server(s.store,async ({headers})=>{
    if(headers.authorization==='Bearer producer')return svc;
    if(headers.authorization==='Bearer owner')return owner;
    if(headers.authorization==='Bearer another')return {...owner,actor:'another',clientId:'another'};
    const {Fault}=await import('../service/fault.mjs');throw new Fault(401,'authentication_required');
  });
  await new Promise((r,reject)=>app.listen(0,'127.0.0.1',r).once('error',reject));
  t.after(()=>new Promise(r=>app.close(r)));
  const create={...input,resource:'personal',revision:'1',purpose:'personal_file',actor:owner.actor,name:'doc.pdf'};
  const ref=s.store.create(owner,create),body={resource:'request-a',version:ref.version};
  await s.store.upload(owner,ref.objectId,{...create,version:ref.version},bytes,input.mediaType);
  const send=(action,identity='producer',delegation='')=>fetch('http://127.0.0.1:'+app.address().port+'/api/nextstorage/objects/'+ref.objectId+'/'+action,{
    method:'POST',headers:{authorization:'Bearer '+identity,'x-nextstorage-user-authorization':delegation,'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await send('link-approval','owner','Bearer owner')).status,404);
  assert.equal((await send('link-approval')).status,401);
  assert.equal((await send('link-approval','producer','Bearer another')).status,404);
  assert.equal((await send('linked-download')).status,404);
  assert.equal((await send('link-approval','producer','Bearer owner')).status,201);
  assert.deepEqual(Buffer.from(await (await send('linked-download')).arrayBuffer()),bytes);
  assert.equal(s.map.size,1);
});
test('personal document search folds Turkish letters and returns only ready files of the current owner',async t=>{
  const s=setup(t),owner={...user,module:'nextstorage',actor:'alice',clientId:'personal:alice',roles:['nextstorage.view']};
  const make=(u,name,key)=>s.store.create(u,{...input,resource:'personal',revision:'1',purpose:'personal_file',actor:u.actor,name,requestKey:key});
  const ready=make(owner,'İş Sözleşmesi.pdf','a'),pending=make(owner,'İş Sözleşmesi taslak.pdf','b');
  const other={...owner,actor:'bob',clientId:'personal:bob'};
  const privateRef=make(other,'İş Sözleşmesi gizli.pdf','c');
  const scope=(u,ref)=>({resource:'personal',revision:'1',purpose:'personal_file',actor:u.actor,version:ref.version});
  await s.store.upload(owner,ready.objectId,scope(owner,ready),bytes,input.mediaType);
  await s.store.upload(other,privateRef.objectId,scope(other,privateRef),bytes,input.mediaType);
  assert.deepEqual(s.store.personalSearch(owner,'IS sozles').items.map(x=>x.objectId),[ready.objectId]);
  assert.deepEqual(s.store.personalSearch(owner,'taslak').items,[]);
  assert.deepEqual(s.store.personalSearch(owner,'gizli').items,[]);
  assert.deepEqual(s.store.personalSearch(owner,'%').items,[]);
  assert.throws(()=>s.store.personalSearch(user,'is'),{status:403});
  assert.throws(()=>s.store.personalSearch(owner,'x'.repeat(151)),{status:400});
});
test('signature search filters before limiting results, while general search still includes images',async t=>{
  const s=setup(t),owner={...user,module:'nextstorage',actor:'alice',clientId:'personal:alice',roles:['nextstorage.view']};
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+pOlEAAAAASUVORK5CYII=','base64');
  const create=async (name,value,type,requestKey)=>{
    const scope={resource:'personal',revision:'1',purpose:'personal_file',actor:owner.actor,name,mediaType:type,requestKey,size:value.length,sha256:sha256(value)};
    const ref=s.store.create(owner,scope);
    await s.store.upload(owner,ref.objectId,{...scope,version:ref.version},value,type);
    return ref.objectId;
  };
  const target=await create('İş planı.pdf',bytes,'application/pdf','pdf');
  for(let i=0;i<51;i++){s.advance(1);await create('İş planı-'+i+'.png',png,'image/png','img-'+i);}
  const general=s.store.personalSearch(owner,'is plani');
  assert.equal(general.items.length,50);assert.equal(general.truncated,true);
  assert.ok(general.items.every(x=>x.mediaType==='image/png'));
  const rest=s.store.personalSearch(owner,'is plani',false,general.nextOffset);
  const allIds=[...general.items,...rest.items].map(x=>x.objectId);
  assert.equal(new Set(allIds).size,52);assert.ok(allIds.includes(target));
  assert.equal(rest.truncated,false);assert.equal(rest.nextOffset,undefined);
  assert.throws(()=>s.store.personalSearch(owner,'',false,-1),{status:400});
  assert.deepEqual(s.store.personalSearch({...owner,tenant:'elsewhere'},'',false,50).items,[]);
  const signing=s.store.personalSearch(owner,'is plani',true);
  assert.deepEqual(signing.items.map(x=>x.objectId),[target]);assert.equal(signing.truncated,false);
});
