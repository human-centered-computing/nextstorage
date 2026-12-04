import { createHash, createHmac } from 'node:crypto';
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const hmac=(key,data)=>createHmac('sha256',key).update(data).digest();
const enc=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export class S3 {
  constructor({endpoint,bucket,accessKey,secretKey,region='us-east-1',fetcher=fetch}) {
    this.url=new URL(endpoint);
    if(!['http:','https:'].includes(this.url.protocol)||this.url.pathname!=='/'||this.url.search||this.url.hash||this.url.username||this.url.password)throw Error('Invalid S3 endpoint');
    if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)||!accessKey||!secretKey)throw Error('Invalid S3 settings');
    Object.assign(this,{bucket,accessKey,secretKey,region,fetcher});
  }
  async request(method,key,bytes=Buffer.alloc(0),limit=10*1024*1024){
    const path='/'+this.bucket+(key?'/'+key.split('/').map(enc).join('/'):'');
    const date=new Date().toISOString().replace(/[:-]|\.\d{3}/g,'');
    const day=date.slice(0,8), digest=sha256(bytes), scope=day+'/'+this.region+'/s3/aws4_request';
    const headers={'host':this.url.host,'x-amz-content-sha256':digest,'x-amz-date':date};
    const names=Object.keys(headers).sort().join(';');
    const canonical=[method,path,'',Object.keys(headers).sort().map(k=>k+':'+headers[k]+'\n').join(''),names,digest].join('\n');
    const signature=hmac(hmac(hmac(hmac('AWS4'+this.secretKey,day),this.region),'s3'),'aws4_request');
    headers.authorization='AWS4-HMAC-SHA256 Credential='+this.accessKey+'/'+scope+', SignedHeaders='+names+', Signature='+hmac(signature,'AWS4-HMAC-SHA256\n'+date+'\n'+scope+'\n'+sha256(canonical)).toString('hex');
    const r=await this.fetcher(new URL(path,this.url),{method,headers,body:method==='PUT'?bytes:undefined,redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!r.ok){await r.body?.cancel();throw Error('Object storage request failed');}
    if(method!=='GET'){await r.body?.cancel();return;}
    const chunks=[];let size=0;
    for await(const chunk of r.body){size+=chunk.length;if(size>limit)throw Error('Stored size exceeds contract');chunks.push(Buffer.from(chunk));}
    return Buffer.concat(chunks);
  }
  put(key,bytes){return this.request('PUT',key,bytes);}
  get(key,limit){return this.request('GET',key,Buffer.alloc(0),limit);}
}
