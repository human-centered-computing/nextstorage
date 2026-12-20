import { createPublicKey, verify } from 'node:crypto';
import { Fault } from './fault.mjs';

// Only explicitly configured confidential source service accounts are accepted.
// A browser token with the same azp is not sufficient (sub is pinned too).
export function authenticator({issuer,audience,jwksUrl,sources,browserClients=[],tenants=[],fetcher=fetch}) {
  if(!issuer || !audience || !jwksUrl || !Array.isArray(sources) ||
    !Array.isArray(browserClients) || !Array.isArray(tenants) ||
    (!sources.length && !(browserClients.length && tenants.length))) throw Error('Missing identity configuration');
  let keys=[], expires=0,nextRefreshAt=0,refreshing;
  async function refresh(){
    if(refreshing) return refreshing;
    if(Date.now()<nextRefreshAt)return;
    nextRefreshAt=Date.now()+10000;
    refreshing=(async()=>{
      const r=await fetcher(jwksUrl,{signal:AbortSignal.timeout(5000),redirect:'error'});
      if(!r.ok) throw Error();
      const data=await r.json(); if(!Array.isArray(data.keys)) throw Error();
      keys=data.keys; expires=Date.now()+60000;
    })();
    try{await refreshing;}finally{refreshing=undefined;}
  }
  return async req=>{
    const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization??'')?.[1];
    if(!token || token.length>16000) throw new Fault(401,'authentication_required');
    let claims;
    try {
      const parts=token.split('.'); if(parts.length!==3) throw Error();
      const h=JSON.parse(Buffer.from(parts[0],'base64url'));
      claims=JSON.parse(Buffer.from(parts[1],'base64url'));
      if(h.alg!=='RS256'||typeof h.kid!=='string') throw Error();
      if(Date.now()>expires || !keys.some(k=>k.kid===h.kid))await refresh();
      if(Date.now()>expires)throw Error();
      const key=keys.find(k=>k.kid===h.kid && k.kty==='RSA' && (!k.use||k.use==='sig') && (!k.alg||k.alg==='RS256'));
      if(!key || !verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),createPublicKey({key,format:'jwk'}),Buffer.from(parts[2],'base64url'))) throw Error();
      const now=Date.now()/1000;
      const failure=claims.iss!==issuer?'issuer':
        !(Array.isArray(claims.aud)?claims.aud:[claims.aud]).includes(audience)?'audience':
        !Number.isFinite(claims.exp)||claims.exp<=now?'expiry':
        claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)?'start_time':
        typeof claims.sub!=='string'||!claims.sub?'subject':
        typeof claims.tenant_id!=='string'||!claims.tenant_id?'tenant':null;
      if(failure){
        if(process.env.NEXTSTORAGE_LOCAL_DIAGNOSTICS==='1') console.warn('NEXTSTORAGE identity check: '+failure);
        throw Error();
      }
    }catch{throw new Fault(401,'invalid_token');}
    const source=sources.find(s=>s.clientId===claims.azp&&s.subject===claims.sub&&s.tenant===claims.tenant_id);
    const roles=claims.realm_access?.roles;
    if(!Array.isArray(roles))throw new Fault(403,'source_denied');
    if(source&&roles.includes('nextstorage.produce'))return {tenant:source.tenant,module:source.module,clientId:source.clientId};
    if(browserClients.includes(claims.azp)&&tenants.includes(claims.tenant_id)&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(claims.sub)&&
       !roles.includes('nextstorage.produce')&&(roles.includes('nextstorage.view')||roles.includes('nextmonitor.view'))){
      return {tenant:claims.tenant_id,module:'nextstorage',clientId:'personal:'+claims.sub,actor:claims.sub,roles};
    }
    throw new Fault(403,'source_denied');
  };
}
