import assert from 'node:assert/strict';
import { S3,sha256 } from '../service/s3.mjs';
import { Store } from '../service/store.mjs';
const endpoint=process.env.PILOT_S3_ENDPOINT;
if(!endpoint)throw Error('Isolated synthetic pilot configuration required');
const make=(suffix,bootstrap=false)=>new S3({endpoint,bucket:'nextstorage-'+suffix,accessKey:process.env['PILOT_'+suffix.toUpperCase()+(bootstrap?'_BOOT':'')+'_KEY'],secretKey:process.env['PILOT_'+suffix.toUpperCase()+(bootstrap?'_BOOT':'')+'_SECRET']});
for(const suffix of ['a','b']){
  const bootstrap=make(suffix,true);
  let ready=false;
  for(let i=0;i<40;i++){
    try{await bootstrap.request('PUT','');ready=true;break;}catch{await new Promise(r=>setTimeout(r,1000));}
  }
  assert(ready,'Bucket creation did not become ready');
}
const a=make('a'),b=make('b');
const store=new Store(':memory:',new Map([['a',a],['b',b]]),async()=> 'clean'); // Synthetic injected scanner; no production scanner claim.
const source={tenant:'a',module:'nextvote',clientId:'pilot-source-a'};
const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count 0 /Kids [] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
const request={resource:'pilot-form',revision:'1',purpose:'reference_material',actor:'synthetic',requestKey:'request1',mediaType:'application/pdf',size:pdf.length,sha256:sha256(pdf)};
const ref=store.create(source,request),scope={...request,version:ref.version};
assert.equal((await store.upload(source,ref.objectId,scope,pdf,'application/pdf')).state,'ready');
assert.deepEqual((await store.download(source,ref.objectId,scope)).bytes,pdf);
await assert.rejects(store.download({...source,tenant:'b'},ref.objectId,scope),{status:404});
const physical=store.get(source,ref.objectId).key;
const wrongBucket=new S3({endpoint,bucket:'nextstorage-a',accessKey:b.accessKey,secretKey:b.secretKey});
await assert.rejects(wrongBucket.get(physical,pdf.length));
assert.equal((await fetch(endpoint+'/nextstorage-a/'+physical)).status,403);
store.close();
console.log('PASS: real SeaweedFS signed upload/read, checksum, application isolation, cross-bucket and anonymous denial.');
