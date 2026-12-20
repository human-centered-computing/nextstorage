#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export NEXTSTORAGE_LOCAL_RUNTIME="${XDG_DATA_HOME:-$HOME/.local/share}/nextlife-local-nextstorage"
export HCC_INGRESS_NETWORK="${HCC_INGRESS_NETWORK:?Mevcut yerel NextLife Docker ağını belirtin}"
case "$(docker context inspect --format '{{.Endpoints.docker.Host}}')" in unix:///var/run/docker.sock|unix:///Users/*/.docker/run/docker.sock) ;; *) exit 2;; esac
python3 "$here/prepare-nextlife-local.py"
dc=(docker compose -p nextlife-local-nextstorage -f "$here/nextlife-local.compose.yaml")
"${dc[@]}" build storage
"${dc[@]}" up -d seaweedfs scanner
docker run --rm --network nextlife-local-nextstorage_private --env-file "$NEXTSTORAGE_LOCAL_RUNTIME/bootstrap.env" -v "$here/bootstrap-local.mjs:/app/bootstrap-local.mjs:ro" hcc/nextstorage:nextlife-local node bootstrap-local.mjs
"${dc[@]}" up -d --no-build --wait --wait-timeout 100 storage
"${dc[@]}" exec -T storage node --input-type=module -e "const r=await fetch('http://127.0.0.1:8099/api/nextstorage/health');if(!r.ok)process.exit(1);console.log('NextStorage yerel servis yanıt veriyor')"
