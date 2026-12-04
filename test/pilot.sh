#!/usr/bin/env bash
set -euo pipefail
umask 077
work=$(mktemp -d)
network="nextstorage-pilot-${RANDOM}-$$"
container="$network-s3"
volume="$network-data"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
python3 - "$work" <<'PY'
import json, pathlib, secrets, sys
d=pathlib.Path(sys.argv[1])
identities=[]
env=[]
for suffix in ('a','b'):
    bucket='nextstorage-'+suffix
    for boot in (False,True):
        name=bucket+('-bootstrap' if boot else '')
        key='pilot'+secrets.token_hex(12)
        secret=secrets.token_hex(24)
        prefix='PILOT_'+suffix.upper()+('_BOOT' if boot else '')
        env += [prefix+'_KEY='+key,prefix+'_SECRET='+secret]
        identities.append({'name':name,'account':{'id':bucket,'displayName':bucket},
            'credentials':[{'accessKey':key,'secretKey':secret}],
            'actions':['Admin:'+bucket] if boot else ['Read:'+bucket,'Write:'+bucket]})
(d/'iam.json').write_text(json.dumps({'identities':identities}))
(d/'pilot.env').write_text('\n'.join(env)+'\n')
PY
chmod 0644 "$work/iam.json"
image=docker.io/chrislusf/seaweedfs@sha256:01e431db4f26c46be5c9a038e52931e7a067066b4d1fa3cbf08f720481f8466d
: "${NEXTSTORAGE_CORE_IMAGE:?Set the independently verified Core digest}"
test "$NEXTSTORAGE_CORE_IMAGE" = "$image"
docker network create --internal "$network" >/dev/null
docker volume create "$volume" >/dev/null
docker run -d --name "$container" --network "$network" --mount "type=volume,src=$volume,dst=/data" \
  --mount "type=bind,src=$work/iam.json,dst=/run/pilot/s3.json,readonly" \
  "$image" mini -dir=/data -s3.config=/run/pilot/s3.json -s3.iam=false -admin.allowInsecureBind=false -webdav.allowInsecureBind=false >/dev/null
docker run --rm --network "$network" --env-file "$work/pilot.env" -e "PILOT_S3_ENDPOINT=http://$container:8333" \
  -v "$PWD/test:/app/test:ro" nextstorage-ci node test/seaweedfs.integration.mjs
