import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { sha256 } from './s3.mjs';
import { Fault,requireThat as check } from './fault.mjs';
export const MAX=10*1024*1024;
const text=(value,max=160)=>typeof value==='string'&&value.length>0&&value.length<=max&&/^[A-Za-z0-9_.:@-]+$/.test(value);
const types=['application/pdf','image/png','image/jpeg'];
const purposes=['reference_material','response_attachment','personal_file'];
function scope(input){
  check(input&&text(input.resource)&&text(input.revision)&&purposes.includes(input.purpose)&&text(input.actor),400,'invalid_scope');
  return [input.resource,input.revision,input.purpose];
}
function detect(bytes){
  if(bytes.subarray(0,5).toString()==='%PDF-'&&bytes.subarray(-1024).includes(Buffer.from('%%EOF')))return 'application/pdf';
  if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.subarray(-12).equals(Buffer.from([0,0,0,0,73,69,78,68,174,66,96,130])))return 'image/png';
  if(bytes.length>=4&&bytes.subarray(0,3).equals(Buffer.from([255,216,255]))&&bytes.subarray(-2).equals(Buffer.from([255,217])))return 'image/jpeg';
  return null;
}
const publicRef=r=>({objectId:r.id,version:r.version,state:r.state,resource:r.resource,revision:r.revision,purpose:r.purpose,mediaType:r.media_type,size:r.size,sha256:r.checksum,expiresAt:r.expires,...(r.module==='nextstorage'?{name:r.label,createdAt:r.created}:{})});
export class Store {
  constructor(file,providers,scan,clock=()=>Date.now()){
    this.db=new DatabaseSync(file);this.providers=providers;this.scan=scan;this.clock=clock;
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS objects(id TEXT PRIMARY KEY,version TEXT NOT NULL,tenant TEXT NOT NULL,module TEXT NOT NULL,
      client TEXT NOT NULL,resource TEXT NOT NULL,revision TEXT NOT NULL,purpose TEXT NOT NULL,actor TEXT NOT NULL,
      request_key TEXT NOT NULL,media_type TEXT NOT NULL,size INTEGER NOT NULL,checksum TEXT NOT NULL,
      expires INTEGER NOT NULL,state TEXT NOT NULL,key TEXT NOT NULL,created INTEGER NOT NULL,
      UNIQUE(tenant,module,client,request_key));
      CREATE INDEX IF NOT EXISTS scope_idx ON objects(tenant,module,client,resource,revision,purpose);
      UPDATE objects SET state='failed' WHERE state='uploading';`);
    if(!this.db.prepare('PRAGMA table_info(objects)').all().some(c=>c.name==='label'))this.db.exec("ALTER TABLE objects ADD COLUMN label TEXT NOT NULL DEFAULT ''");
  }
  provider(user){const p=this.providers.get(user.tenant);check(p,503,'storage_unavailable');return p;}
  create(user,input){
    const [resource,revision,purpose]=scope(input);
    check((user.module==='nextvote'&&purpose!=='personal_file')||(user.module==='nextstorage'&&purpose==='personal_file'&&input.actor===user.actor),403,'module_not_enabled');
    const label=user.module==='nextstorage'?input.name:'';
    check(typeof label==='string'&&label.length<=160&&!/[\x00-\x1f\x7f/\\]/.test(label)&&(!user.actor||label.trim().length>0),400,'invalid_name');
    check(text(input.requestKey)&&types.includes(input.mediaType)&&Number.isSafeInteger(input.size)&&input.size>0&&input.size<=MAX&&/^[a-f0-9]{64}$/.test(input.sha256??''),400,'invalid_upload_intent');
    const old=this.db.prepare('SELECT * FROM objects WHERE tenant=? AND module=? AND client=? AND request_key=?').get(user.tenant,user.module,user.clientId,input.requestKey);
    if(old){
      check(old.resource===resource&&old.revision===revision&&old.purpose===purpose&&old.actor===input.actor&&old.media_type===input.mediaType&&old.size===input.size&&old.checksum===input.sha256&&old.label===label,409,'idempotency_conflict');
      return publicRef(old);
    }
    this.provider(user);
    const id=randomUUID(),version=randomUUID(),now=this.clock();
    this.db.prepare('INSERT INTO objects VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,version,user.tenant,user.module,user.clientId,resource,revision,purpose,input.actor,input.requestKey,input.mediaType,input.size,input.sha256,now+10*60*1000,'pending',id+'/'+version,now,label);
    return publicRef(this.get(user,id));
  }
  get(user,id){
    const row=this.db.prepare('SELECT * FROM objects WHERE id=? AND tenant=? AND module=? AND client=?').get(id,user.tenant,user.module,user.clientId);
    check(row,404,'object_not_found');return row;
  }
  scoped(user,id,input){
    const [resource,revision,purpose]=scope(input);const row=this.get(user,id);
    check(row.resource===resource&&row.revision===revision&&row.purpose===purpose&&row.version===input.version,404,'object_not_found');
    // Source backend is trusted to reauthorize this actor against the current resource;
    // response attachments' uploader is required for upload, but authorized readers may differ.
    return row;
  }
  status(user,id,input){return publicRef(this.scoped(user,id,input));}
  state(id,value){this.db.prepare('UPDATE objects SET state=? WHERE id=?').run(value,id);}
  async upload(user,id,input,bytes,mediaType){
    const row=this.scoped(user,id,input);
    check(row.actor===input.actor,404,'object_not_found');
    check(row.expires>this.clock(),410,'intent_expired');
    check(bytes.length===row.size&&sha256(bytes)===row.checksum,422,'integrity_mismatch');
    check(mediaType===row.media_type&&detect(bytes)===row.media_type,415,'file_type_mismatch');
    if(row.state==='ready')return publicRef(row);
    check(['pending','failed','quarantined'].includes(row.state),409,'upload_not_available');
    const changed=this.db.prepare("UPDATE objects SET state='uploading' WHERE id=? AND state IN ('pending','failed','quarantined')").run(id);
    check(changed.changes===1,409,'upload_in_progress');
    try {
      const provider=this.provider(user);
      await provider.put(row.key,bytes);
      const verdict=await this.scan(bytes);
      if(verdict==='infected'){this.state(id,'rejected');throw new Fault(422,'file_rejected');}
      if(verdict!=='clean'){this.state(id,'quarantined');throw new Fault(503,'scan_unavailable');}
      const readback=await provider.get(row.key,row.size);
      check(readback.length===row.size&&sha256(readback)===row.checksum,503,'storage_integrity_failure');
      this.state(id,'ready');
      return publicRef(this.get(user,id));
    }catch(e){
      // Preserve quarantine/rejection; a retry may re-upload identical bytes only until expiry.
      if(this.get(user,id).state==='uploading')this.state(id,'failed');
      if(e instanceof Fault)throw e;throw new Fault(503,'storage_unavailable');
    }
  }
  async download(user,id,input){
    const row=this.scoped(user,id,input);check(row.state==='ready',409,'object_not_ready');
    try{
      const bytes=await this.provider(user).get(row.key,row.size);
      check(bytes.length===row.size&&sha256(bytes)===row.checksum,503,'storage_integrity_failure');
      return {bytes,type:row.media_type};
    }catch(e){if(e instanceof Fault)throw e;throw new Fault(503,'storage_unavailable');}
  }
  personalList(user){
    check(user.module==='nextstorage'&&user.roles.includes('nextstorage.view'),403,'permission_denied');
    const rows=this.db.prepare('SELECT * FROM objects WHERE tenant=? AND module=? AND client=? AND actor=? ORDER BY created DESC,id LIMIT 101').all(user.tenant,user.module,user.clientId,user.actor);
    return {items:rows.slice(0,100).map(publicRef),truncated:rows.length>100};
  }
  monitor(user){
    check(user.module==='nextstorage'&&user.roles.includes('nextmonitor.view'),403,'permission_denied');
    const counts=this.db.prepare('SELECT state,count(*) AS count FROM objects WHERE tenant=? GROUP BY state').all(user.tenant);
    return {checkedAt:new Date(this.clock()).toISOString(),counts:Object.fromEntries(counts.map(r=>[r.state,r.count])),capacity:'unknown',backup:'unknown',restore:'unknown',availability:'unknown',api:'reachable'};
  }
  metrics(user){
    const counts=this.db.prepare('SELECT state,count(*) AS count FROM objects WHERE tenant=? AND module=? AND client=? GROUP BY state').all(user.tenant,user.module,user.clientId);
    return {counts:Object.fromEntries(counts.map(r=>[r.state,r.count])),capacity:'unknown',backup:'unknown',restore:'unknown',availability:'unknown'};
  }
  close(){this.db.close();}
}
