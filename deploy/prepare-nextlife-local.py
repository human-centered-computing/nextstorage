import json,os,secrets
from pathlib import Path
os.umask(0o077)
root=Path(os.environ['NEXTSTORAGE_LOCAL_RUNTIME'])
root.mkdir(mode=0o700,parents=True,exist_ok=True)
keys=root/'keys.json'
if not keys.exists():
    keys.write_text(json.dumps({k:secrets.token_hex(24) for k in ('runtimeKey','runtimeSecret','bootstrapKey','bootstrapSecret')}))
k=json.loads(keys.read_text())
bucket='hcc-nextstorage-local'
iam=[]
for prefix,permissions in [('runtime',['Read:'+bucket,'Write:'+bucket]),('bootstrap',['Admin:'+bucket])]:
    iam.append({'name':'local-'+prefix,'account':{'id':bucket,'displayName':bucket},'credentials':[{'accessKey':k[prefix+'Key'],'secretKey':k[prefix+'Secret']}],'actions':permissions})
(root/'iam.json').write_text(json.dumps({'identities':iam}))
(root/'iam.json').chmod(0o644)
config=root/'storage.json'
old=json.loads(config.read_text()) if config.exists() else {}
config.write_text(json.dumps({'tenants':[{'id':'nextlife-local','endpoint':'http://seaweedfs:8333','bucket':bucket,'accessKeyEnv':'LOCAL_STORAGE_KEY','secretKeyEnv':'LOCAL_STORAGE_SECRET'}],'browserClients':['nextlife-web'],'sources':old.get('sources',[])}))
config.chmod(0o644)
(root/'storage.env').write_text('NEXTSTORAGE_ISSUER=http://nextlife.localhost/id/realms/nextlife\nNEXTSTORAGE_AUDIENCE=nextstorage\nNEXTSTORAGE_JWKS_URL=http://nextlife.localhost/id/realms/nextlife/protocol/openid-connect/certs\nNEXTSTORAGE_CLAMD_HOST=scanner\nNEXTSTORAGE_CLAMD_PORT=3310\nLOCAL_STORAGE_KEY='+k['runtimeKey']+'\nLOCAL_STORAGE_SECRET='+k['runtimeSecret']+'\n')
(root/'bootstrap.env').write_text('BOOT_KEY='+k['bootstrapKey']+'\nBOOT_SECRET='+k['bootstrapSecret']+'\n')
